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
    const contactId = searchParams.get('contactId');

    const notes = await prisma.crmNote.findMany({
      where: {
        organizationId: user.organizationId,
        ...(contactId ? { contactId } : {}),
      },
      include: {
        author: { select: { name: true, email: true } },
        contact: { select: { id: true, name: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json({ notes });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load notes';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { content, contactId } = await req.json();
    if (!content || !String(content).trim()) {
      return NextResponse.json({ error: 'Content required' }, { status: 400 });
    }
    const note = await prisma.crmNote.create({
      data: {
        organizationId: user.organizationId,
        authorId: user.id,
        content: String(content).trim(),
        contactId: contactId || null,
      },
      include: {
        author: { select: { name: true, email: true } },
        contact: { select: { id: true, name: true, phone: true } },
      },
    });
    return NextResponse.json({ note });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to save note';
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

    await prisma.crmNote.deleteMany({
      where: { id, organizationId: user.organizationId },
    });
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete note';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
