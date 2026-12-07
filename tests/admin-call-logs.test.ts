import { afterEach, describe, expect, it, vi } from 'vitest';

const {
  requireSuperAdminMock,
  orgFindManyMock,
  callFindManyMock,
  webhookEventFindManyMock,
} = vi.hoisted(() => ({
  requireSuperAdminMock: vi.fn(),
  orgFindManyMock: vi.fn(),
  callFindManyMock: vi.fn(),
  webhookEventFindManyMock: vi.fn(),
}));

vi.mock('../src/lib/authorization', () => ({
  requireSuperAdmin: requireSuperAdminMock,
  withAuth: (handler: (req: Request) => Promise<Response>) => handler,
}));

vi.mock('../src/lib/db', () => ({
  prisma: {
    organization: { findMany: orgFindManyMock },
    call: { findMany: callFindManyMock },
    webhookEvent: { findMany: webhookEventFindManyMock },
  },
}));

import { GET } from '../src/app/api/admin/call-logs/route';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('GET /api/admin/call-logs', () => {
  it('filters calls by organizationId, status, and returns live gateway logs', async () => {
    requireSuperAdminMock.mockResolvedValue({ id: 'sa-1', role: 'SUPER_ADMIN' });
    orgFindManyMock.mockResolvedValue([{ id: 'org-ch', name: 'CHANGUNARAYAN MUNICIPALITY' }]);
    callFindManyMock.mockResolvedValue([
      {
        id: 'call-1',
        organizationId: 'org-ch',
        status: 'FAILED',
        failureReason: 'TTS_ERROR: Google Cloud TTS disabled',
        providerMetadata: { rtpPacketsIn: 0, rtpPacketsOut: 0, events: [] },
      },
    ]);
    webhookEventFindManyMock.mockResolvedValue([]);

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/health')) {
        return Promise.resolve(new Response(JSON.stringify({ ok: true, advertisedIp: '103.118.182.114', sipPort: 5060 })));
      }
      if (url.includes('/logs')) {
        return Promise.resolve(new Response(JSON.stringify({ ok: true, logs: [{ stage: 'TTS_ERROR', level: 'error', message: 'failed' }] })));
      }
      return Promise.resolve(new Response(JSON.stringify({ ok: true, calls: [] })));
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await GET(
      new Request('http://localhost/api/admin/call-logs?organizationId=org-ch&status=FAILED&search=TTS')
    );
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(requireSuperAdminMock).toHaveBeenCalled();
    expect(callFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: 'org-ch',
          status: 'FAILED',
          OR: expect.any(Array),
        }),
      })
    );
    expect(body.organizations).toHaveLength(1);
    expect(body.calls).toHaveLength(1);
    expect(body.liveGateway.online).toBe(true);
    expect(body.liveGateway.liveLogs).toHaveLength(1);
  });
});
