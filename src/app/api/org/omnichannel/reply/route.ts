import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { decryptSecret } from '@/lib/encryption';

async function sendWhatsAppReply(organizationId: string, toPhone: string, text: string) {
  try {
    const integration = await prisma.omnichannelIntegration.findUnique({
      where: {
        organizationId_provider: {
          organizationId,
          provider: 'WHATSAPP',
        },
      },
      select: { isActive: true, status: true, credentials: true },
    });
    if (!integration?.isActive || integration.status !== 'ACTIVE') return;

    const credWrapper = integration.credentials as { encrypted?: string } | null;
    if (!credWrapper?.encrypted) return;

    const creds = JSON.parse(decryptSecret(credWrapper.encrypted)) as {
      phone_number_id?: string;
      access_token?: string;
    };
    if (!creds.phone_number_id || !creds.access_token) return;

    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(creds.phone_number_id)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: toPhone,
          type: 'text',
          text: { body: text },
        }),
      }
    );
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.warn('[WhatsApp Outbound Warning]', res.status, detail);
    }
  } catch (err) {
    console.warn('[WhatsApp Outbound Error]', err);
  }
}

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

    if (conversation.platform === 'WHATSAPP') {
      await sendWhatsAppReply(organizationId, conversation.contactId, trimmedText);
    }

    return NextResponse.json({ success: true, message: newMessage });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Send Reply Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
