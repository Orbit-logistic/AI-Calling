import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');

  if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

  try {
    const pending = await prisma.pendingRegistration.findUnique({
      where: { id },
      select: {
        firstName: true,
        lastName: true,
        email: true,
        companyName: true,
        jobTitle: true,
        department: true,
        assignedRole: true,
        organizationId: true,
        status: true,
      },
    });

    if (!pending || pending.status !== 'APPROVED') {
      return NextResponse.json({ error: 'Invalid or unapproved link' }, { status: 400 });
    }

    return NextResponse.json({
      pending: {
        firstName: pending.firstName,
        lastName: pending.lastName,
        email: pending.email,
        companyName: pending.companyName,
        jobTitle: pending.jobTitle,
        department: pending.department,
        assignedRole: pending.assignedRole,
        isColleagueInvite: Boolean(pending.organizationId),
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not load activation details.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
