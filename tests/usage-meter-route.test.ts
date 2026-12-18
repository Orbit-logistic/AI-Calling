import { afterEach, describe, expect, it, vi } from 'vitest';

const {
  requireSuperAdminMock,
  orgFindManyMock,
  balanceFindManyMock,
  billingConfigFindFirstMock,
  callFindManyMock,
  usageRecordFindManyMock,
} = vi.hoisted(() => ({
  requireSuperAdminMock: vi.fn(),
  orgFindManyMock: vi.fn(),
  balanceFindManyMock: vi.fn(),
  billingConfigFindFirstMock: vi.fn(),
  callFindManyMock: vi.fn(),
  usageRecordFindManyMock: vi.fn(),
}));

vi.mock('../src/lib/authorization', () => ({
  requireSuperAdmin: requireSuperAdminMock,
}));

vi.mock('../src/lib/db', () => ({
  prisma: {
    organization: { findMany: orgFindManyMock },
    organizationBalance: { findMany: balanceFindManyMock },
    billingConfig: { findFirst: billingConfigFindFirstMock },
    call: { findMany: callFindManyMock },
    usageRecord: { findMany: usageRecordFindManyMock },
  },
}));

import { GET } from '../src/app/api/admin/usage-meter/route';

describe('GET /api/admin/usage-meter', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('aggregates today/month call minutes, tokens, and NPR API cost per organization', async () => {
    requireSuperAdminMock.mockResolvedValue({ id: 'admin-1', role: 'SUPERADMIN' });
    orgFindManyMock.mockResolvedValue([
      { id: 'org-changu', name: 'Changunarayan Municipality', isActive: true },
    ]);
    balanceFindManyMock.mockResolvedValue([
      { organizationId: 'org-changu', remainingMinutes: 420 },
    ]);
    billingConfigFindFirstMock.mockResolvedValue({
      id: 'bc-1',
      customerPricePerMinute: 8,
      providerCostPerMinute: 0,
      currency: 'NPR',
    });
    const now = new Date();
    callFindManyMock.mockResolvedValue([
      {
        id: 'call-1',
        organizationId: 'org-changu',
        fromNumber: '9851049147',
        toNumber: '175',
        durationSeconds: 75,
        billableMinutes: 2,
        costNPR: 16,
        createdAt: now,
        status: 'COMPLETED',
        providerMetadata: {
          voiceEngine: 'rapidx',
          apiUsage: {
            engine: 'rapidx',
            model: 'gemini-4-live',
            totalTokens: 5200,
            silenceFramesSaved: 1500,
          },
          estimatedApiCost: { usd: 0.025, npr: 3.4 },
        },
      },
      {
        id: 'chat-1',
        organizationId: 'org-changu',
        fromNumber: 'web-257xr6kq',
        toNumber: 'Website Widget',
        durationSeconds: 5,
        billableMinutes: 0,
        costNPR: 0,
        createdAt: now,
        status: 'COMPLETED',
        providerMetadata: null,
      },
    ]);
    usageRecordFindManyMock.mockResolvedValue([
      {
        callId: 'call-1',
        organizationId: 'org-changu',
        billableMinutes: 2,
        providerCost: 3.4,
        customerPrice: 16,
        createdAt: now,
      },
    ]);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            ok: true,
            calls: [
              {
                callId: 'live-1',
                dbCallId: 'c-live',
                organizationId: 'org-changu',
                organizationName: 'Changunarayan Municipality',
                callerId: '9841000000',
                extension: '175',
                direction: 'INBOUND',
                startedAt: Date.now() - 35000,
                durationSeconds: 35,
                voiceEngine: 'rapidx',
                estimatedApiNpr: 1.5,
                estimatedApiUsd: 0.011,
              },
            ],
          }),
          { status: 200 }
        )
      )
    );

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.gatewayOnline).toBe(true);
    expect(json.live.activeCalls).toBe(1);
    expect(json.live.estimatedApiNpr).toBe(1.5);
    expect(json.today.calls).toBe(1);
    expect(json.today.chats).toBe(1);
    expect(json.today.billableMinutes).toBe(2);
    expect(json.today.apiCostNpr).toBeGreaterThanOrEqual(3.4);
    expect(json.today.billedNpr).toBe(16);
    expect(json.organizations[0]).toMatchObject({
      organizationId: 'org-changu',
      todayCalls: 1,
      todayChats: 1,
      todayBilledNpr: 16,
      liveCalls: 1,
      primaryEngine: 'rapidx',
    });
  });
});
