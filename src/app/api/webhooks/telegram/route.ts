import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import {
  extractOmnichannelCreds,
  handleOmnichannelInboundMessage,
} from '@/lib/ai/omnichannel-ai-reply';

async function resolveTelegramOrg(secretHeader: string | null, orgIdParam: string | null): Promise<string | null> {
  if (orgIdParam) {
    const row = await prisma.omnichannelIntegration.findUnique({
      where: { organizationId_provider: { organizationId: orgIdParam, provider: 'TELEGRAM' } },
      select: { organizationId: true, isActive: true, credentials: true },
    });
    if (row?.isActive) {
      const creds = extractOmnichannelCreds(row.credentials);
      if (!creds?.webhook_secret || !secretHeader || creds.webhook_secret === secretHeader) {
        return row.organizationId;
      }
    }
  }

  if (secretHeader) {
    const rows = await prisma.omnichannelIntegration.findMany({
      where: { provider: 'TELEGRAM', status: { in: ['ACTIVE', 'APPROVED'] }, isActive: true },
      select: { organizationId: true, credentials: true },
    });
    for (const row of rows) {
      const creds = extractOmnichannelCreds(row.credentials);
      if (creds?.webhook_secret === secretHeader) {
        return row.organizationId;
      }
    }
  }

  return null;
}

export async function GET() {
  return NextResponse.json({ ok: true, channel: 'TELEGRAM' });
}

export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const orgIdParam = url.searchParams.get('orgId');
    const secretHeader = req.headers.get('x-telegram-bot-api-secret-token');

    const organizationId = await resolveTelegramOrg(secretHeader, orgIdParam);
    if (!organizationId) {
      return NextResponse.json({ error: 'Unauthorized Telegram webhook' }, { status: 401 });
    }

    const update = await req.json();
    const message = update?.message || update?.edited_message;
    const chatId = message?.chat?.id ? String(message.chat.id) : '';
    const text = typeof message?.text === 'string' ? message.text.trim() : '';

    if (!chatId || !text) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const senderName =
      [message?.from?.first_name, message?.from?.last_name].filter(Boolean).join(' ') ||
      message?.from?.username ||
      chatId;

    await handleOmnichannelInboundMessage({
      organizationId,
      platform: 'TELEGRAM',
      contactId: chatId,
      contactName: senderName,
      text,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Telegram Webhook Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
