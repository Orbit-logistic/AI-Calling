import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import {
  extractOmnichannelCreds,
  handleOmnichannelInboundMessage,
} from '@/lib/ai/omnichannel-ai-reply';

export async function GET() {
  return NextResponse.json({ ok: true, channel: 'CUSTOM_WEBHOOK' });
}

export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const orgIdParam = url.searchParams.get('orgId');
    const secret =
      req.headers.get('x-webhook-secret') ||
      req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ||
      url.searchParams.get('secret') ||
      '';

    const rows = await prisma.omnichannelIntegration.findMany({
      where: {
        provider: 'CUSTOM_WEBHOOK',
        status: { in: ['ACTIVE', 'APPROVED'] },
        isActive: true,
        ...(orgIdParam ? { organizationId: orgIdParam } : {}),
      },
      select: { organizationId: true, credentials: true },
    });

    let matchedOrgId: string | null = null;
    for (const row of rows) {
      const creds = extractOmnichannelCreds(row.credentials);
      if (secret && (creds?.webhook_secret === secret || creds?.access_token === secret)) {
        matchedOrgId = row.organizationId;
        break;
      }
    }

    if (!matchedOrgId) {
      return NextResponse.json({ error: 'Invalid webhook secret or channel not active' }, { status: 401 });
    }

    const body = await req.json();
    const contactId = String(body?.contactId || body?.senderId || body?.userId || body?.phone || '').trim();
    const contactName = String(body?.contactName || body?.name || contactId || 'Visitor');
    const text = String(body?.text || body?.message || body?.content || '').trim();

    if (!contactId || !text) {
      return NextResponse.json({ error: 'contactId and text are required' }, { status: 400 });
    }

    const result = await handleOmnichannelInboundMessage({
      organizationId: matchedOrgId,
      platform: 'CUSTOM_WEBHOOK',
      contactId,
      contactName,
      text,
    });

    return NextResponse.json({
      ok: true,
      conversationId: result.conversationId,
      reply: result.replyText || null,
      delivered: result.delivered ?? false,
    });
  } catch (error) {
    console.error('Custom Webhook Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
