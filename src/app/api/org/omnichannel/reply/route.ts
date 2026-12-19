import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { sendOmnichannelOutbound } from '@/lib/ai/omnichannel-ai-reply';

export async function POST(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const { conversationId, text, takeover } = await req.json();

    if (!conversationId || typeof conversationId !== 'string') {
      return NextResponse.json({ error: 'conversationId is required' }, { status: 400 });
    }

    const conversation = await prisma.omnichannelConversation.findFirst({
      where: { id: conversationId, organizationId },
    });

    if (!conversation) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    if (typeof takeover === 'boolean') {
      await prisma.omnichannelConversation.update({
        where: { id: conversationId },
        data: { aiStatus: takeover ? 'HUMAN_TAKEOVER' : 'AI_ACTIVE' },
      });
    }

    const trimmedText = typeof text === 'string' ? text.trim() : '';
    if (!trimmedText) {
      return NextResponse.json({ success: true });
    }

    const newMessage = await prisma.omnichannelMessage.create({
      data: {
        conversationId,
        senderType: 'HUMAN_AGENT',
        content: trimmedText,
        status: 'SENT',
      },
    });

    await prisma.omnichannelConversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: new Date() },
    });

    await sendOmnichannelOutbound({
      organizationId,
      platform: conversation.platform,
      contactId: conversation.contactId,
      text: trimmedText,
    });

    return NextResponse.json({ success: true, message: newMessage });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Send Reply Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
