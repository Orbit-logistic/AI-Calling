import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/authorization';
import { conciergeDatabaseErrorMessage } from '@/lib/ai/concierge-db-error';

export async function GET(request: Request) {
  await requireSuperAdmin();

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status')?.trim().toUpperCase() || '';
    const channel = searchParams.get('channel')?.trim().toUpperCase() || '';
    const query = searchParams.get('q')?.trim() || '';

    const where: Record<string, unknown> = {};
    if (status && status !== 'ALL') where.status = status;
    if (channel && channel !== 'ALL') where.channel = channel;
    if (query) {
      where.OR = [
        { question: { contains: query, mode: 'insensitive' } },
        { answer: { contains: query, mode: 'insensitive' } },
        { visitorName: { contains: query, mode: 'insensitive' } },
        { visitorContact: { contains: query, mode: 'insensitive' } },
      ];
    }

    const [enquiries, total, newCount, voiceCount, chatCount] = await Promise.all([
      prisma.conciergeEnquiry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 150,
      }),
      prisma.conciergeEnquiry.count(),
      prisma.conciergeEnquiry.count({ where: { status: 'NEW' } }),
      prisma.conciergeEnquiry.count({ where: { channel: 'VOICE' } }),
      prisma.conciergeEnquiry.count({ where: { channel: 'CHAT' } }),
    ]);

    return NextResponse.json({
      enquiries,
      counts: { total, newCount, voiceCount, chatCount },
    });
  } catch (error) {
    console.error('[Admin Concierge Enquiries] Load error:', error);
    return NextResponse.json(
      { error: conciergeDatabaseErrorMessage(error, 'Could not load client enquiries.') },
      { status: 503 }
    );
  }
}
