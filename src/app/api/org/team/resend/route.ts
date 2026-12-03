import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { AuthorizationError, getCurrentUser } from '@/lib/authorization';
import { createActivationCode } from '@/lib/auth/activation-code';
import { prisma } from '@/lib/db';
import { createActivationUrl, sendColleagueInviteEmail } from '@/lib/email';

export async function POST(req: Request) {
  try {
    const adminUser = await getCurrentUser();
    if (!adminUser || adminUser.role !== Role.ORGANIZATION_ADMIN || !adminUser.organizationId) {
      throw new AuthorizationError('Organization Admin access required.');
    }

    const body = await req.json();
    const id = typeof body.id === 'string' ? body.id : '';
    if (!id) {
      return NextResponse.json({ success: false, error: 'Invitation ID is required.' }, { status: 400 });
    }

    const pending = await prisma.pendingRegistration.findFirst({
      where: { id, organizationId: adminUser.organizationId, status: 'APPROVED' },
      select: {
        id: true,
        firstName: true,
        email: true,
        companyName: true,
        jobTitle: true,
        assignedRole: true,
      },
    });
    if (!pending) {
      return NextResponse.json({ success: false, error: 'Invitation not found or already activated.' }, { status: 404 });
    }

    const activation = createActivationCode(pending.id);
    const updated = await prisma.pendingRegistration.updateMany({
      where: { id: pending.id, organizationId: adminUser.organizationId, status: 'APPROVED' },
      data: {
        activationCodeHash: activation.hash,
        activationCodeExpiresAt: activation.expiresAt,
        activationCodeAttempts: 0,
        activationCodeVerifiedAt: null,
      },
    });
    if (updated.count !== 1) {
      return NextResponse.json({ success: false, error: 'Invitation is no longer active.' }, { status: 409 });
    }

    await sendColleagueInviteEmail({
      to: pending.email,
      firstName: pending.firstName,
      organizationName: pending.companyName,
      jobTitle: pending.jobTitle,
      role: pending.assignedRole,
      code: activation.code,
      activationUrl: createActivationUrl(pending.id),
    });

    return NextResponse.json({
      success: true,
      message: `A new 6-digit OTP was sent to ${pending.email}.`,
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 403 });
    }
    console.error('[POST /api/org/team/resend] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Could not send the OTP email. Check SMTP settings and try again.' },
      { status: 503 },
    );
  }
}
