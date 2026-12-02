import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/authorization';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  await requireSuperAdmin();
  const { id } = await params;
  const body = (await request.json()) as {
    title?: unknown;
    content?: unknown;
    isActive?: unknown;
  };

  const data: {
    title?: string;
    content?: string;
    isActive?: boolean;
  } = {};
  if (body.title !== undefined) {
    if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 160) {
      return NextResponse.json({ error: 'Enter a title up to 160 characters.' }, { status: 400 });
    }
    data.title = body.title.trim();
  }
  if (body.content !== undefined) {
    if (typeof body.content !== 'string' || !body.content.trim() || body.content.trim().length > 50000) {
      return NextResponse.json({ error: 'Knowledge content must be between 1 and 50,000 characters.' }, { status: 400 });
    }
    data.content = body.content.trim();
  }
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== 'boolean') {
      return NextResponse.json({ error: 'isActive must be a boolean.' }, { status: 400 });
    }
    data.isActive = body.isActive;
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'Provide at least one field to update.' }, { status: 400 });
  }

  const existing = await prisma.conciergeKnowledgeEntry.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'Knowledge entry not found.' }, { status: 404 });
  }
  const entry = await prisma.conciergeKnowledgeEntry.update({ where: { id }, data });
  return NextResponse.json(entry);
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  await requireSuperAdmin();
  const { id } = await params;
  const existing = await prisma.conciergeKnowledgeEntry.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'Knowledge entry not found.' }, { status: 404 });
  }
  await prisma.conciergeKnowledgeEntry.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
