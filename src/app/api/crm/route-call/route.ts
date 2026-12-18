import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { GATEWAY_TOKEN_HEADER, isTrustedGatewayRequest } from '@/lib/internal-gateway-auth';
import { routeCallToDepartment } from '@/lib/crm/routingService';

const RouteCallPayloadSchema = z.object({
  callId: z.string().trim().min(1).optional(),
  organizationId: z.string().trim().min(1).optional(),
  phone: z.string().trim().optional().nullable(),
  transcript: z.string().trim().min(1, 'transcript is required'),
  title: z.string().trim().optional(),
  aiSuggestedDept: z.string().trim().optional(),
  aiPriority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

function verifyHmacSignature(
  rawBody: string,
  timestampHeader: string | null,
  signatureHeader: string | null,
  secret: string,
  maxAgeSeconds: number
): { ok: true } | { ok: false; error: string } {
  if (!secret) {
    return { ok: false, error: 'Webhook secret not configured' };
  }
  if (!timestampHeader || !signatureHeader) {
    return { ok: false, error: 'Missing webhook signature headers' };
  }

  const tsSec = Number(timestampHeader.trim());
  if (!Number.isInteger(tsSec) || tsSec <= 0) {
    return { ok: false, error: 'Invalid webhook timestamp' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsSec) > maxAgeSeconds) {
    return { ok: false, error: 'Webhook timestamp expired or out of replay window' };
  }

  const providedHex = signatureHeader.trim().replace(/^sha256=/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHex)) {
    return { ok: false, error: 'Malformed webhook signature' };
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${timestampHeader.trim()}.${rawBody}`)
    .digest('hex');

  const providedBuf = Buffer.from(providedHex, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { ok: false, error: 'Invalid webhook signature' };
  }

  return { ok: true };
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const tsHeader = req.headers.get('x-webhook-timestamp');
    const sigHeader = req.headers.get('x-webhook-signature');
    const gatewayHeader = req.headers.get(GATEWAY_TOKEN_HEADER);
    const idempotencyHeader = req.headers.get('x-idempotency-key');

    const secret = String(process.env.SIP_WEBHOOK_SECRET || process.env.ENCRYPTION_KEY || '').trim();
    const maxAgeSec = Math.max(30, Number(process.env.SIP_WEBHOOK_MAX_AGE_SECONDS || 300) || 300);

    let isMachineAuth = false;
    const hasMachineHeaders = sigHeader !== null || tsHeader !== null || gatewayHeader !== null;

    if (sigHeader !== null || tsHeader !== null) {
      const check = verifyHmacSignature(rawBody, tsHeader, sigHeader, secret, maxAgeSec);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 401 });
      }
      isMachineAuth = true;
    } else if (gatewayHeader !== null) {
      const trusted = await isTrustedGatewayRequest('/api/crm/route-call', gatewayHeader);
      if (!trusted) {
        return NextResponse.json({ error: 'Invalid gateway token' }, { status: 401 });
      }
      isMachineAuth = true;
    }

    let sessionOrgId: string | null = null;
    if (!isMachineAuth && !hasMachineHeaders) {
      const user = await getCurrentUser();
      if (!user || !user.organizationId) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      sessionOrgId = user.organizationId;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawBody || '{}');
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const validation = RouteCallPayloadSchema.safeParse(parsedJson);
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.flatten() },
        { status: 400 }
      );
    }

    const payload = validation.data;
    const organizationId = isMachineAuth ? payload.organizationId || '' : sessionOrgId || '';
    if (!organizationId) {
      return NextResponse.json({ error: 'organizationId is required' }, { status: 400 });
    }

    const callId = payload.callId || idempotencyHeader?.trim() || '';
    if (isMachineAuth && !callId) {
      return NextResponse.json({ error: 'callId is required for webhook delivery' }, { status: 400 });
    }

    const idempotencyKey = callId ? `route-call:${callId}` : null;
    if (idempotencyKey) {
      try {
        await prisma.idempotencyKey.create({ data: { key: idempotencyKey } });
      } catch (err: unknown) {
        if (
          err !== null &&
          typeof err === 'object' &&
          'code' in err &&
          (err as { code?: string }).code === 'P2002'
        ) {
          return NextResponse.json({
            ok: true,
            recordId: null,
            deduplicated: true,
          });
        }
        throw err;
      }
    }

    try {
      const record = await routeCallToDepartment({
        organizationId,
        transcript: payload.transcript,
        phone: payload.phone ?? undefined,
        title: payload.title,
        aiSuggestedDept: payload.aiSuggestedDept,
        aiPriority: payload.aiPriority,
        metadata: {
          ...(payload.metadata || {}),
          ...(callId ? { callId } : {}),
        },
      });

      return NextResponse.json({
        ok: true,
        recordId: record.id,
        deduplicated: false,
        record,
      });
    } catch (routingError) {
      if (idempotencyKey) {
        await prisma.idempotencyKey.delete({ where: { key: idempotencyKey } }).catch(() => {});
      }
      throw routingError;
    }
  } catch (error) {
    console.error('[POST /api/crm/route-call]', error);
    return NextResponse.json({ error: 'Failed to route call to department' }, { status: 500 });
  }
}
