import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import {
  extractOmnichannelCreds,
  handleOmnichannelInboundMessage,
} from '@/lib/ai/omnichannel-ai-reply';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const challenge = url.searchParams.get('challenge') || url.searchParams.get('hub.challenge');
  if (challenge) {
    return new NextResponse(challenge, { status: 200, headers: { 'Content-Type': 'text/plain' } });
  }
  return NextResponse.json({ ok: true, channel: 'TIKTOK' });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (body?.challenge) {
      return NextResponse.json({ challenge: body.challenge });
    }

    const url = new URL(req.url);
    const orgIdParam = url.searchParams.get('orgId');
    const businessId = String(body?.business_id || body?.shop_id || body?.recipient_id || '');
    const secretHeader = req.headers.get('x-webhook-secret') || url.searchParams.get('secret') || '';

    let organizationId: string | null = null;
    const rows = await prisma.omnichannelIntegration.findMany({
      where: {
        provider: 'TIKTOK',
        status: { in: ['ACTIVE', 'APPROVED'] },
        isActive: true,
        ...(orgIdParam ? { organizationId: orgIdParam } : {}),
      },
      select: { organizationId: true, credentials: true },
    });

    for (const row of rows) {
      const creds = extractOmnichannelCreds(row.credentials);
      if (businessId && creds?.phone_number_id === businessId) {
        organizationId = row.organizationId;
        break;
      }
      if (secretHeader && creds?.webhook_secret === secretHeader) {
        organizationId = row.organizationId;
        break;
      }
      if (orgIdParam && row.organizationId === orgIdParam && !secretHeader && !businessId) {
        organizationId = row.organizationId;
        break;
      }
    }

    if (!organizationId) {
      return NextResponse.json({ error: 'TikTok channel not matched' }, { status: 401 });
    }

    const senderId = String(body?.sender_id || body?.from_user_id || body?.user_id || '');
    const senderName = String(body?.sender_name || body?.username || senderId || 'TikTok User');
    const text = String(body?.text || body?.content?.text || body?.message?.text || '').trim();

    if (!senderId || !text) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const result = await handleOmnichannelInboundMessage({
      organizationId,
      platform: 'TIKTOK',
      contactId: senderId,
      contactName: senderName,
      text,
    });

    return NextResponse.json({ ok: true, reply: result.replyText || null });
  } catch (error) {
    console.error('TikTok Webhook Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
