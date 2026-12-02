import { NextResponse } from 'next/server';
import { AuthorizationError, requireSuperAdmin } from '@/lib/authorization';
import { createActivationCode } from '@/lib/auth/activation-code';
import { createActivationUrl, sendActivationCodeEmail } from '@/lib/email';
import { prisma } from '@/lib/db';

export async function POST(req: Request) {
  try {
    await requireSuperAdmin();
    const body = await req.json();
    const id = typeof body.id === 'string' ? body.id : '';
    if (!id) {
      return NextResponse.json({ success: false, error: 'Registration ID is required.' }, { status: 400 });
    }

    const pending = await prisma.pendingRegistration.findUnique({
      where: { id },
      select: { id: true, firstName: true, email: true, status: true },
    });
    if (!pending || pending.status !== 'APPROVED') {
      return NextResponse.json(
        { success: false, error: 'Only approved, not-yet-activated registrations can receive a new code.' },
        { status: 404 },
      );
    }

    const activation = createActivationCode(pending.id);
    const updated = await prisma.pendingRegistration.updateMany({
      where: { id, status: 'APPROVED' },
      data: {
        activationCodeHash: activation.hash,
        activationCodeExpiresAt: activation.expiresAt,
        activationCodeAttempts: 0,
        activationCodeVerifiedAt: null,
      },
    });
    if (updated.count !== 1) {
      return NextResponse.json(
        { success: false, error: 'This registration is no longer awaiting activation.' },
        { status: 409 },
      );
    }

    await sendActivationCodeEmail({
      to: pending.email,
      firstName: pending.firstName,
      code: activation.code,
      activationUrl: createActivationUrl(pending.id),
    });

    return NextResponse.json({ success: true, message: 'A new activation code was sent.' });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 403 });
    }
    console.error('Failed to resend activation code:', error);
    return NextResponse.json(
      { success: false, error: 'Could not send the activation code. Check SMTP settings and try again.' },
      { status: 503 },
    );
  }
}
