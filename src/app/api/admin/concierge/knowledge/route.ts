import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/authorization';
import { conciergeDatabaseErrorMessage } from '@/lib/ai/concierge-db-error';

export async function GET() {
  await requireSuperAdmin();
  try {
    const entries = await prisma.conciergeKnowledgeEntry.findMany({
      orderBy: [{ updatedAt: 'desc' }],
    });
    return NextResponse.json(entries);
  } catch (error) {
    console.error('[Admin Concierge] Could not load knowledge:', error);
    return NextResponse.json(
      { error: conciergeDatabaseErrorMessage(error, 'Could not load concierge knowledge.') },
      { status: 503 }
    );
  }
}

export async function POST(request: Request) {
  await requireSuperAdmin();
  const body = (await request.json()) as {
    title?: unknown;
    content?: unknown;
  };
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const content = typeof body.content === 'string' ? body.content.trim() : '';

  if (!title || title.length > 160) {
    return NextResponse.json({ error: 'Enter a title up to 160 characters.' }, { status: 400 });
  }
  if (!content || content.length > 50000) {
    return NextResponse.json({ error: 'Knowledge content must be between 1 and 50,000 characters.' }, { status: 400 });
  }

  try {
    const entry = await prisma.conciergeKnowledgeEntry.create({
      data: { title, content },
    });
    return NextResponse.json(entry, { status: 201 });
  } catch (error) {
    console.error('[Admin Concierge] Could not create knowledge entry:', error);
    return NextResponse.json(
      { error: conciergeDatabaseErrorMessage(error, 'Could not save concierge knowledge.') },
      { status: 503 }
    );
  }
}
