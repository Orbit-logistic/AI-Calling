import { NextResponse } from 'next/server';
import { AuthorizationError, requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import {
  ensureNexusOfficialOrg,
  NEXUS_OFFICIAL_ORG_ID,
} from '@/lib/ai/omnichannel-ai-reply';

export async function GET() {
  try {
    await requireSuperAdmin();
    await ensureNexusOfficialOrg();

    const conversations = await prisma.omnichannelConversation.findMany({
      where: { organizationId: NEXUS_OFFICIAL_ORG_ID },
      orderBy: { lastMessageAt: 'desc' },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          take: 50,
        },
      },
    });

    return NextResponse.json({ conversations });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Nexus Omnichannel Inbox Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
