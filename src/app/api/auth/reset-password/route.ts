import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { ACTIVATION_CODE_MAX_ATTEMPTS, isActivationCodeValid } from '@/lib/auth/activation-code';
import { prisma } from '@/lib/db';

export async function POST(req: Request) {
  try {
    const body: unknown = await req.json();
    const resetId =
      typeof body === 'object' && body !== null && 'resetId' in body && typeof body.resetId === 'string'
        ? body.resetId.trim()
        : '';
    const email =
      typeof body === 'object' && body !== null && 'email' in body && typeof body.email === 'string'
        ? body.email.trim()
        : '';
    const code =
      typeof body === 'object' && body !== null && 'code' in body && typeof body.code === 'string'
        ? body.code.trim()
        : '';
    const password =
      typeof body === 'object' && body !== null && 'password' in body && typeof body.password === 'string'
        ? body.password
        : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
    }
    if (!/^[0-9]{6}$/.test(code)) {
      return NextResponse.json({ error: 'Enter the 6-digit OTP sent to your email.' }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters long.' }, { status: 400 });
    }

    const record = resetId
      ? await prisma.passwordResetOtp.findFirst({
          where: {
            id: resetId,
            email: { equals: email, mode: 'insensitive' },
            usedAt: null,
          },
        })
      : await prisma.passwordResetOtp.findFirst({
          where: {
            email: { equals: email, mode: 'insensitive' },
            usedAt: null,
          },
          orderBy: { createdAt: 'desc' },
        });

    const now = new Date();
    if (!record || record.expiresAt <= now) {
      return NextResponse.json({ error: 'Invalid or expired OTP code. Please request a new one.' }, { status: 400 });
    }

    if (record.attempts >= ACTIVATION_CODE_MAX_ATTEMPTS) {
      return NextResponse.json(
        { error: 'Too many invalid OTP attempts. Please request a new reset code.' },
        { status: 429 },
      );
    }

    const activeWhere = {
      id: record.id,
      usedAt: null,
      codeHash: record.codeHash,
      expiresAt: { gt: now },
      attempts: { lt: ACTIVATION_CODE_MAX_ATTEMPTS },
    };

    if (!isActivationCodeValid(record.id, code, record.codeHash)) {
      await prisma.passwordResetOtp.updateMany({
        where: activeWhere,
        data: { attempts: { increment: 1 } },
      });
      return NextResponse.json({ error: 'Invalid or expired OTP code.' }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: 'Authentication service is not configured.' }, { status: 500 });
    }

    const consumed = await prisma.passwordResetOtp.updateMany({
      where: activeWhere,
      data: {
        verifiedAt: now,
        usedAt: now,
      },
    });
    if (consumed.count !== 1) {
      return NextResponse.json({ error: 'This OTP code has already been used or expired.' }, { status: 400 });
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    let targetAuthUserId = record.userId;
    let updateResult = await supabaseAdmin.auth.admin.updateUserById(targetAuthUserId, {
      password,
      email_confirm: true,
    });

    if (updateResult.error) {
      // Fallback: locate user ID from Supabase auth.users by email in case Prisma User.id drifted
      const rows = await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id::text AS id FROM auth.users WHERE LOWER(email) = LOWER(${record.email}) LIMIT 1
      `.catch(() => [] as Array<{ id: string }>);

      if (rows[0]?.id && rows[0].id !== targetAuthUserId) {
        targetAuthUserId = rows[0].id;
        updateResult = await supabaseAdmin.auth.admin.updateUserById(targetAuthUserId, {
          password,
          email_confirm: true,
        });
      }
    }

    if (updateResult.error) {
      console.error('Supabase password update failed:', updateResult.error.message);
      return NextResponse.json(
        { error: 'Failed to update your password. Please try requesting a new OTP.' },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Your password has been changed successfully. You can now sign in.',
    });
  } catch (error: unknown) {
    console.error('Password reset failed:', error);
    return NextResponse.json({ error: 'Could not reset password.' }, { status: 500 });
  }
}
