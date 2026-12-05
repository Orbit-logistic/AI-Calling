import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { isOmnichannelProvider } from '@/lib/omnichannel-credentials';

export async function GET(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const url = new URL(req.url);
    const platformParam = url.searchParams.get('platform');

    const where: { organizationId: string; platform?: string } = { organizationId };
    if (platformParam && isOmnichannelProvider(platformParam)) {
      where.platform = platformParam;
    }

    const conversations = await prisma.omnichannelConversation.findMany({
      where,
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
      orderBy: { lastMessageAt: 'desc' },
    });

    return NextResponse.json({ conversations });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Fetch Inbox Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
