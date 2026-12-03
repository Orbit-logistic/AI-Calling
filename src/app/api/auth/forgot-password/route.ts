import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createActivationCode } from '@/lib/auth/activation-code';
import { prisma } from '@/lib/db';
import { createPasswordResetUrl, sendPasswordResetEmail } from '@/lib/email';

export async function POST(req: Request) {
  try {
    const body: unknown = await req.json();
    const email =
      typeof body === 'object' && body !== null && 'email' in body && typeof body.email === 'string'
        ? body.email.trim()
        : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
    }

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true, email: true },
    });
    if (!user) {
      return NextResponse.json({ error: 'This email address is not registered.' }, { status: 404 });
    }

    const resetId = randomUUID();
    const otp = createActivationCode(resetId);
    const now = new Date();

    await prisma.passwordResetOtp.updateMany({
      where: { email: user.email, usedAt: null },
      data: { usedAt: now },
    });

    await prisma.passwordResetOtp.create({
      data: {
        id: resetId,
        email: user.email,
        userId: user.id,
        codeHash: otp.hash,
        expiresAt: otp.expiresAt,
      },
    });

    const actionUrl = createPasswordResetUrl({ id: resetId, email: user.email });
    await sendPasswordResetEmail({
      to: user.email,
      actionUrl,
      code: otp.code,
    });

    return NextResponse.json({
      success: true,
      resetId,
      email: user.email,
      message: 'A 6-digit password reset OTP and link have been sent to your email.',
    });
  } catch (error: unknown) {
    console.error('Password reset email failed:', error);
    const code =
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof error.code === 'string' &&
      /^[A-Z0-9_]+$/.test(error.code)
        ? error.code
        : undefined;
    const message =
      code === 'EAUTH'
        ? 'Gmail rejected the SMTP login. Update the server SMTP_PASS with a valid Google App Password for nexusaicall@gmail.com.'
        : 'Could not send the password reset email. Check the Gmail configuration.';
    return NextResponse.json({ error: message, ...(code ? { code } : {}) }, { status: 503 });
  }
}
