import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/authorization';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || !user.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const tickets = await prisma.crmTicket.findMany({
      where: { organizationId: user.organizationId },
      include: { contact: { select: { id: true, name: true, phone: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json({ tickets });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load tickets';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { title, description, contactId, status, priority } = await req.json();
    if (!title || !String(title).trim()) {
      return NextResponse.json({ error: 'Title required' }, { status: 400 });
    }
    const ticket = await prisma.crmTicket.create({
      data: {
        organizationId: user.organizationId,
        title: String(title).trim(),
        description: description ? String(description).trim() : null,
        contactId: contactId || null,
        status: status || 'OPEN',
        priority: priority || 'MEDIUM',
      },
    });
    return NextResponse.json({ ticket });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create ticket';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id, status, priority } = await req.json();
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

    const data: Record<string, string> = {};
    if (status) data.status = String(status);
    if (priority) data.priority = String(priority);

    const updated = await prisma.crmTicket.updateMany({
      where: { id, organizationId: user.organizationId },
      data,
    });
    return NextResponse.json({ success: true, count: updated.count });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update ticket';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

    await prisma.crmTicket.deleteMany({
      where: { id, organizationId: user.organizationId },
    });
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete ticket';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
