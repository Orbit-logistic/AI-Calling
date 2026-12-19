import { NextResponse } from 'next/server';
import { AuthorizationError, requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import {
  NEXUS_OFFICIAL_ORG_ID,
  sendOmnichannelOutbound,
} from '@/lib/ai/omnichannel-ai-reply';

export async function POST(req: Request) {
  try {
    await requireSuperAdmin();
    const { conversationId, text, takeover } = await req.json();

    if (!conversationId || typeof conversationId !== 'string') {
      return NextResponse.json({ error: 'conversationId is required' }, { status: 400 });
    }

    const conversation = await prisma.omnichannelConversation.findFirst({
      where: { id: conversationId, organizationId: NEXUS_OFFICIAL_ORG_ID },
    });

    if (!conversation) {
      return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    }

    if (typeof takeover === 'boolean') {
      await prisma.omnichannelConversation.update({
        where: { id: conversationId },
        data: { aiStatus: takeover ? 'HUMAN_TAKEOVER' : 'AI_ACTIVE' },
      });
    }

    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (!trimmed) {
      return NextResponse.json({ success: true });
    }

    const delivery = await sendOmnichannelOutbound({
      organizationId: NEXUS_OFFICIAL_ORG_ID,
      platform: conversation.platform,
      contactId: conversation.contactId,
      text: trimmed,
    });

    const newMessage = await prisma.omnichannelMessage.create({
      data: {
        conversationId,
        senderType: 'HUMAN_AGENT',
        content: trimmed,
        status: delivery.ok ? 'SENT' : 'FAILED',
      },
    });

    await prisma.omnichannelConversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: new Date() },
    });

    return NextResponse.json({ success: true, message: newMessage, delivered: delivery.ok });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Nexus Omnichannel Reply Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
