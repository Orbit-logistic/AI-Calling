import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';

const ALLOWED_PLATFORM_VERIFY_TOKENS = new Set(
  [
    process.env.META_VERIFY_TOKEN,
    'orbit_meta_webhook_2026',
    'nexus_wa_verify_2026',
  ]
    .map((t) => String(t || '').trim())
    .filter(Boolean)
);

function extractCreds(credentials: unknown): Record<string, string> | null {
  try {
    const wrapper = credentials as { encrypted?: string } | null;
    if (wrapper?.encrypted) {
      return JSON.parse(decryptSecret(wrapper.encrypted)) as Record<string, string>;
    }
  } catch {
    // Ignore malformed or undecryptable records
  }
  return null;
}

async function resolveOrgByChannelId(
  provider: 'WHATSAPP' | 'MESSENGER' | 'INSTAGRAM',
  channelId?: string
): Promise<string | null> {
  if (!channelId) return null;
  const rows = await prisma.omnichannelIntegration.findMany({
    where: {
      provider,
      status: { in: ['ACTIVE', 'APPROVED'] },
    },
    select: { organizationId: true, credentials: true },
  });

  for (const row of rows) {
    const creds = extractCreds(row.credentials);
    if (creds?.phone_number_id && creds.phone_number_id === channelId) {
      return row.organizationId;
    }
  }
  return null;
}

async function recordInboundMessage(params: {
  organizationId: string;
  platform: 'WHATSAPP' | 'MESSENGER' | 'INSTAGRAM';
  contactId: string;
  contactName: string;
  text: string;
}) {
  const { organizationId, platform, contactId, contactName, text } = params;

  let conversation = await prisma.omnichannelConversation.findUnique({
    where: {
      organizationId_platform_contactId: {
        organizationId,
        platform,
        contactId,
      },
    },
  });

  if (!conversation) {
    conversation = await prisma.omnichannelConversation.create({
      data: {
        organizationId,
        platform,
        contactId,
        contactName,
        aiStatus: 'AI_ACTIVE',
      },
    });
  } else {
    conversation = await prisma.omnichannelConversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: new Date(), ...(contactName && contactName !== 'Unknown' ? { contactName } : {}) },
    });
  }

  await prisma.omnichannelMessage.create({
    data: {
      conversationId: conversation.id,
      senderType: 'CUSTOMER',
      content: text,
      status: 'DELIVERED',
    },
  });
}

// Verify Webhook Challenge from Meta
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');

  if (mode !== 'subscribe' || !token) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (ALLOWED_PLATFORM_VERIFY_TOKENS.has(token)) {
    return new NextResponse(challenge || '', {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    });
  }

  const integrations = await prisma.omnichannelIntegration.findMany({
    where: {
      provider: { in: ['WHATSAPP', 'MESSENGER', 'INSTAGRAM'] },
      status: { in: ['ACTIVE', 'APPROVED'] },
    },
    select: { credentials: true },
  });

  for (const row of integrations) {
    const creds = extractCreds(row.credentials);
    if (creds?.webhook_secret && creds.webhook_secret === token) {
      return new NextResponse(challenge || '', {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      });
    }
  }

  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}

// Handle Incoming Messages (WhatsApp, Messenger, Instagram)
export async function POST(req: Request) {
  try {
    const body = await req.json();

    if (body.object === 'whatsapp_business_account') {
      for (const entry of body.entry || []) {
        for (const change of entry.changes || []) {
          const messages = change?.value?.messages;
          if (!Array.isArray(messages) || messages.length === 0) continue;

          const phoneNumberId = change?.value?.metadata?.phone_number_id
            ? String(change.value.metadata.phone_number_id)
            : undefined;
          const orgId = await resolveOrgByChannelId('WHATSAPP', phoneNumberId);
          if (!orgId) continue;

          const contacts = Array.isArray(change?.value?.contacts) ? change.value.contacts : [];
          for (const message of messages) {
            const phone = String(message.from || '');
            if (!phone) continue;
            const text = String(message.text?.body || 'Media/Unsupported message');
            const contactName = String(contacts[0]?.profile?.name || phone);
            await recordInboundMessage({
              organizationId: orgId,
              platform: 'WHATSAPP',
              contactId: phone,
              contactName,
              text,
            });
          }
        }
      }
      return NextResponse.json({ success: true }, { status: 200 });
    }

    if (body.object === 'page' || body.object === 'instagram') {
      const platform = body.object === 'instagram' ? 'INSTAGRAM' : 'MESSENGER';
      for (const entry of body.entry || []) {
        const pageId = entry?.id ? String(entry.id) : undefined;
        const orgId = await resolveOrgByChannelId(platform, pageId);
        if (!orgId) continue;

        for (const messaging of entry.messaging || []) {
          const senderId = messaging?.sender?.id ? String(messaging.sender.id) : '';
          const text = messaging?.message?.text ? String(messaging.message.text) : '';
          if (!senderId || !text || messaging?.message?.is_echo) continue;

          await recordInboundMessage({
            organizationId: orgId,
            platform,
            contactId: senderId,
            contactName: senderId,
            text,
          });
        }
      }
      return NextResponse.json({ success: true }, { status: 200 });
    }

    return NextResponse.json({ error: 'Not Supported' }, { status: 404 });
  } catch (error) {
    console.error('Webhook Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
