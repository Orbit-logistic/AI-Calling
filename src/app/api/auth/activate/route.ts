import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { ACTIVATION_CODE_TTL_MS } from '@/lib/auth/activation-code';
import { prisma } from '@/lib/db';

export async function POST(req: Request) {
  try {
    const { pendingId, userId, email } = await req.json();
    if (
      typeof pendingId !== 'string' ||
      typeof userId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId) ||
      typeof email !== 'string'
    ) {
      return NextResponse.json({ error: 'Invalid activation request.' }, { status: 400 });
    }

    const pending = await prisma.pendingRegistration.findUnique({
      where: { id: pendingId },
    });

    if (
      !pending ||
      pending.status !== 'APPROVED' ||
      pending.email.toLowerCase() !== email.toLowerCase() ||
      !pending.activationCodeVerifiedAt ||
      pending.activationCodeVerifiedAt.getTime() < Date.now() - ACTIVATION_CODE_TTL_MS
    ) {
      return NextResponse.json(
        { error: 'Verify the activation code before setting your password.' },
        { status: 400 },
      );
    }

    // Colleague invite links directly to organizationId; org signup looks up org by companyName
    const org = pending.organizationId
      ? await prisma.organization.findUnique({ where: { id: pending.organizationId } })
      : await prisma.organization.findFirst({ where: { name: pending.companyName } });

    if (!org) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 400 });
    }

    const targetRole = pending.organizationId ? pending.assignedRole : Role.ORGANIZATION_ADMIN;
    const cleanPhone = pending.phone?.trim() || '';
    let safePhone: string | undefined;
    if (cleanPhone) {
      const phoneOwner = await prisma.user.findUnique({
        where: { phone: cleanPhone },
        select: { email: true },
      });
      if (!phoneOwner || phoneOwner.email.toLowerCase() === pending.email.toLowerCase()) {
        safePhone = cleanPhone;
      }
    }

    const userFields = {
      name: `${pending.firstName} ${pending.lastName}`,
      role: targetRole,
      organizationId: org.id,
      jobTitle: pending.jobTitle || null,
      department: pending.department || null,
      allowedModules: pending.organizationId ? pending.allowedModules : [],
      restrictModules: pending.organizationId ? pending.restrictModules : false,
      ...(safePhone ? { phone: safePhone } : {}),
    };

    await prisma.user.upsert({
      where: { email: pending.email },
      update: {
        id: userId,
        ...userFields,
      },
      create: {
        id: userId,
        email: pending.email,
        ...userFields,
      },
    });

    // Auto-confirm the user in Supabase auth table to bypass free-tier email limits
    try {
      await prisma.$executeRaw`UPDATE auth.users SET email_confirmed_at = NOW() WHERE id = CAST(${userId} AS uuid)`;
    } catch (dbErr) {
      console.error('Failed to auto-confirm email:', dbErr);
    }

    // Mark pending registration as completed so it can't be used again
    await prisma.pendingRegistration.update({
      where: { id: pendingId },
      data: {
        status: 'COMPLETED',
        activationCodeHash: null,
        activationCodeExpiresAt: null,
        activationCodeAttempts: 0,
        activationCodeVerifiedAt: null,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Account activation failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
