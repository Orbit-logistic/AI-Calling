import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  getCurrentUserMock,
  idempotencyCreateMock,
  idempotencyDeleteMock,
  routeCallToDepartmentMock,
} = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
  idempotencyCreateMock: vi.fn(),
  idempotencyDeleteMock: vi.fn(),
  routeCallToDepartmentMock: vi.fn(),
}));

vi.mock('../src/lib/authorization', () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock('../src/lib/db', () => ({
  prisma: {
    idempotencyKey: {
      create: idempotencyCreateMock,
      delete: idempotencyDeleteMock,
    },
  },
}));

vi.mock('../src/lib/crm/routingService', () => ({
  routeCallToDepartment: routeCallToDepartmentMock,
}));

import { POST } from '../src/app/api/crm/route-call/route';

const require = createRequire(import.meta.url);
const { sendCallWebhook } = require('../sip-gateway.js') as {
  sendCallWebhook: (
    payload: Record<string, unknown>,
    opts?: Record<string, unknown>
  ) => Promise<Response>;
};

const SECRET = 'test-sip-webhook-secret-32-chars!!';

function signBody(rawBody: string, timestamp: string, secret = SECRET) {
  return `sha256=${crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')}`;
}

describe('HMAC-SHA256 Signed Call Webhook & Idempotency', () => {
  beforeEach(() => {
    vi.stubEnv('SIP_WEBHOOK_SECRET', SECRET);
    vi.stubEnv('SIP_WEBHOOK_MAX_AGE_SECONDS', '300');
    idempotencyCreateMock.mockResolvedValue({ key: 'route-call:call-100' });
    idempotencyDeleteMock.mockResolvedValue({});
    routeCallToDepartmentMock.mockResolvedValue({ id: 'crm-rec-1', assignedDept: 'राजस्व शाखा' });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('accepts valid HMAC-SHA256 signed webhook and creates one CRM record', async () => {
    const payload = {
      callId: 'call-100',
      organizationId: 'org-changu',
      phone: '9851049147',
      transcript: 'नमस्ते, राजस्व कर तिर्नु पर्ने थियो।',
    };
    const rawBody = JSON.stringify(payload);
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = signBody(rawBody, ts);

    const res = await POST(
      new Request('http://localhost/api/crm/route-call', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': ts,
          'x-webhook-signature': sig,
          'x-idempotency-key': 'call-100',
        },
        body: rawBody,
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toMatchObject({ ok: true, recordId: 'crm-rec-1', deduplicated: false });
    expect(idempotencyCreateMock).toHaveBeenCalledWith({ data: { key: 'route-call:call-100' } });
    expect(routeCallToDepartmentMock).toHaveBeenCalledTimes(1);
  });

  it('rejects tampered payload with 401', async () => {
    const originalBody = JSON.stringify({
      callId: 'call-101',
      organizationId: 'org-changu',
      transcript: 'hello',
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = signBody(originalBody, ts);

    const tamperedBody = JSON.stringify({
      callId: 'call-101',
      organizationId: 'org-other',
      transcript: 'hello',
    });

    const res = await POST(
      new Request('http://localhost/api/crm/route-call', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': ts,
          'x-webhook-signature': sig,
        },
        body: tamperedBody,
      })
    );

    expect(res.status).toBe(401);
    expect(routeCallToDepartmentMock).not.toHaveBeenCalled();
  });

  it('rejects expired timestamp (>300s) with 401', async () => {
    const rawBody = JSON.stringify({
      callId: 'call-102',
      organizationId: 'org-changu',
      transcript: 'expired call',
    });
    const expiredTs = String(Math.floor(Date.now() / 1000) - 600);
    const sig = signBody(rawBody, expiredTs);

    const res = await POST(
      new Request('http://localhost/api/crm/route-call', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': expiredTs,
          'x-webhook-signature': sig,
        },
        body: rawBody,
      })
    );

    expect(res.status).toBe(401);
    expect(routeCallToDepartmentMock).not.toHaveBeenCalled();
  });

  it('deduplicates repeated callId (P2002) and returns 200 without duplicating tickets/emails', async () => {
    const payload = {
      callId: 'call-dup-1',
      organizationId: 'org-changu',
      transcript: 'duplicate delivery',
    };
    const rawBody = JSON.stringify(payload);
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = signBody(rawBody, ts);

    idempotencyCreateMock.mockRejectedValueOnce({ code: 'P2002' });

    const res = await POST(
      new Request('http://localhost/api/crm/route-call', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': ts,
          'x-webhook-signature': sig,
          'x-idempotency-key': 'call-dup-1',
        },
        body: rawBody,
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({ ok: true, recordId: null, deduplicated: true });
    expect(routeCallToDepartmentMock).not.toHaveBeenCalled();
  });

  it('sendCallWebhook signs payload and retries transient 503 with exponential backoff', async () => {
    const delays: number[] = [];
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response('unavailable', { status: 503 }))
      .mockResolvedValueOnce(new Response('bad gateway', { status: 502 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, recordId: 'r-9' }), { status: 200 }));

    const res = await sendCallWebhook(
      { callId: 'call-retry-1', organizationId: 'org-1', transcript: 'test retry' },
      {
        secret: SECRET,
        nowSec: 1700000000,
        baseDelayMs: 100,
        sleepImpl: async (ms: number) => {
          delays.push(ms);
        },
        fetchImpl,
      }
    );

    expect(res.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(delays).toEqual([100, 300]);

    const sentHeaders = fetchImpl.mock.calls[0][1].headers as Record<string, string>;
    const sentBody = fetchImpl.mock.calls[0][1].body as string;
    expect(sentHeaders['x-webhook-timestamp']).toBe('1700000000');
    expect(sentHeaders['x-idempotency-key']).toBe('call-retry-1');
    expect(sentHeaders['x-webhook-signature']).toBe(signBody(sentBody, '1700000000', SECRET));
  });
});
