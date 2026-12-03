import { NextResponse } from 'next/server';
import { AuthorizationError, requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';

export async function GET() {
  try {
    await requireSuperAdmin();
    const select = {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      companyName: true,
      website: true,
      jobTitle: true,
      country: true,
      pbxProfile: true,
      createdAt: true,
    } as const;
    const [users, approvedUsers] = await Promise.all([
      prisma.pendingRegistration.findMany({
        where: { status: 'PENDING', organizationId: null },
        orderBy: { createdAt: 'desc' },
        select,
      }),
      prisma.pendingRegistration.findMany({
        where: { status: 'APPROVED', organizationId: null },
        orderBy: { updatedAt: 'desc' },
        select,
      }),
    ]);
    return NextResponse.json({ success: true, users, approvedUsers });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to load registrations.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
