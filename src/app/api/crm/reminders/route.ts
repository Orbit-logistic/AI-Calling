import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/authorization';

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type') || 'REMINDER';

    const reminders = await prisma.crmReminder.findMany({
      where: {
        organizationId: user.organizationId,
        type,
      },
      include: {
        contact: { select: { id: true, name: true, phone: true } },
      },
      orderBy: { dueDate: 'asc' },
    });

    return NextResponse.json({ reminders });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load reminders';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { type, title, description, dueDate, status, contactId } = await req.json();

    if (!title || !dueDate || !type) {
      return NextResponse.json({ error: 'Title, type, and dueDate are required' }, { status: 400 });
    }

    const reminder = await prisma.crmReminder.create({
      data: {
        organizationId: user.organizationId,
        type,
        title: String(title).trim(),
        description: description ? String(description).trim() : null,
        dueDate: new Date(dueDate),
        status: status || 'PENDING',
        contactId: contactId || null,
      },
    });

    return NextResponse.json({ reminder });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create reminder';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id, status } = await req.json();

    if (!id || !status) {
      return NextResponse.json({ error: 'id and status are required' }, { status: 400 });
    }

    const reminder = await prisma.crmReminder.updateMany({
      where: {
        id,
        organizationId: user.organizationId,
      },
      data: { status },
    });

    return NextResponse.json({ success: true, count: reminder.count });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update reminder';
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

    await prisma.crmReminder.deleteMany({
      where: { id, organizationId: user.organizationId },
    });
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete reminder';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
