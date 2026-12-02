import { NextResponse } from 'next/server';
import { ACTIVATION_CODE_MAX_ATTEMPTS, isActivationCodeValid } from '@/lib/auth/activation-code';
import { prisma } from '@/lib/db';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const pendingId = typeof body.pendingId === 'string' ? body.pendingId : '';
    const code = typeof body.code === 'string' ? body.code : '';

    if (!pendingId || !/^[0-9]{6}$/.test(code)) {
      return NextResponse.json({ error: 'Enter the 6-digit code from your email.' }, { status: 400 });
    }

    const pending = await prisma.pendingRegistration.findUnique({
      where: { id: pendingId },
      select: {
        status: true,
        activationCodeHash: true,
        activationCodeExpiresAt: true,
        activationCodeAttempts: true,
      },
    });

    const now = new Date();
    if (
      !pending ||
      pending.status !== 'APPROVED' ||
      !pending.activationCodeHash ||
      !pending.activationCodeExpiresAt ||
      pending.activationCodeExpiresAt <= now
    ) {
      return NextResponse.json({ error: 'Invalid or expired activation code.' }, { status: 400 });
    }
    if (pending.activationCodeAttempts >= ACTIVATION_CODE_MAX_ATTEMPTS) {
      return NextResponse.json(
        { error: 'Too many code attempts. Ask the administrator to send a new code.' },
        { status: 429 },
      );
    }

    const where = {
      id: pendingId,
      status: 'APPROVED',
      activationCodeHash: pending.activationCodeHash,
      activationCodeExpiresAt: { gt: now },
      activationCodeAttempts: { lt: ACTIVATION_CODE_MAX_ATTEMPTS },
    };

    if (!isActivationCodeValid(pendingId, code, pending.activationCodeHash)) {
      await prisma.pendingRegistration.updateMany({
        where,
        data: { activationCodeAttempts: { increment: 1 } },
      });
      return NextResponse.json({ error: 'Invalid or expired activation code.' }, { status: 400 });
    }

    const result = await prisma.pendingRegistration.updateMany({
      where,
      data: {
        activationCodeHash: null,
        activationCodeExpiresAt: null,
        activationCodeAttempts: 0,
        activationCodeVerifiedAt: now,
      },
    });
    if (result.count !== 1) {
      return NextResponse.json(
        { error: 'This code has expired or reached its attempt limit. Ask the administrator to send a new code.' },
        { status: 400 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error('Activation code verification failed:', error);
    return NextResponse.json({ error: 'Could not verify the activation code.' }, { status: 500 });
  }
}
