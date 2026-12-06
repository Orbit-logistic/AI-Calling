import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/authorization';

const ALLOWED_STATUSES = new Set(['NEW', 'REVIEWED', 'CONTACTED', 'RESOLVED']);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await requireSuperAdmin();
  const { id } = await context.params;

  const body = (await request.json()) as {
    status?: unknown;
    adminNotes?: unknown;
  };

  const data: { status?: string; adminNotes?: string | null } = {};
  if (body.status !== undefined) {
    const normalized = typeof body.status === 'string' ? body.status.trim().toUpperCase() : '';
    if (!ALLOWED_STATUSES.has(normalized)) {
      return NextResponse.json({ error: 'Invalid status value.' }, { status: 400 });
    }
    data.status = normalized;
  }
  if (body.adminNotes !== undefined) {
    data.adminNotes =
      typeof body.adminNotes === 'string' && body.adminNotes.trim()
        ? body.adminNotes.trim().slice(0, 2000)
        : null;
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'Provide status or adminNotes to update.' }, { status: 400 });
  }

  const existing = await prisma.conciergeEnquiry.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'Enquiry not found.' }, { status: 404 });
  }

  const updated = await prisma.conciergeEnquiry.update({
    where: { id },
    data,
  });
  return NextResponse.json(updated);
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await requireSuperAdmin();
  const { id } = await context.params;
  const existing = await prisma.conciergeEnquiry.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'Enquiry not found.' }, { status: 404 });
  }
  await prisma.conciergeEnquiry.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
