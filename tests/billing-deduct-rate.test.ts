import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, requireOrganizationAdminMock } = vi.hoisted(() => ({
  requireOrganizationAdminMock: vi.fn(),
  prismaMock: {
    organization: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    billingConfig: {
      findFirst: vi.fn(),
    },
    organizationBalance: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    organizationUsageLog: {
      create: vi.fn(),
    },
    packageAssignment: {
      findMany: vi.fn(),
    },
    usageRecord: {
      findMany: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock('@prisma/client', () => ({
  PrismaClient: function MockPrismaClient() {
    return prismaMock;
  },
  UsageType: {
    VOICE_CALL: 'VOICE_CALL',
    TEXT_MESSAGE: 'TEXT_MESSAGE',
    MEDIA_MESSAGE: 'MEDIA_MESSAGE',
  },
  Channel: {
    VOICE: 'VOICE',
    WHATSAPP: 'WHATSAPP',
  },
}));

vi.mock('../src/lib/authorization', () => ({
  requireOrganizationAdmin: requireOrganizationAdminMock,
  withAuth: (handler: (req: Request) => Promise<Response>) => handler,
}));

import { POST as deductPost } from '../src/app/api/billing/deduct/route';
import { GET as summaryGet } from '../src/app/api/org/billing/summary/route';

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.billingConfig.findFirst.mockResolvedValue(null);
  prismaMock.organization.findUnique.mockResolvedValue({
    id: 'org-1',
    commerceMinutes: 20,
    organizationBalance: { remainingMinutes: 15 },
  });
  prismaMock.$transaction.mockResolvedValue([]);
  requireOrganizationAdminMock.mockResolvedValue('org-1');
  prismaMock.organizationBalance.findUnique.mockResolvedValue({ remainingMinutes: 100 });
  prismaMock.packageAssignment.findMany.mockResolvedValue([]);
  prismaMock.usageRecord.findMany.mockResolvedValue([]);
});

describe('Rs 8/min Call & Message Rate + Billing Summary', () => {
  it('bills VOICE_CALL at Rs 8/min by default', async () => {
    const res = await deductPost(
      new Request('http://localhost/api/billing/deduct', {
        method: 'POST',
        headers: { authorization: 'Bearer nexus_internal_secret' },
        body: JSON.stringify({
          organizationId: 'org-1',
          type: 'VOICE_CALL',
          channel: 'VOICE',
          durationSeconds: 120,
        }),
      }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({
      success: true,
      deductedMinutes: 2,
      deductedNpr: 16,
    });
    expect(prismaMock.organizationBalance.update).toHaveBeenCalledWith({
      where: { organizationId: 'org-1' },
      data: { remainingMinutes: { decrement: 2 } },
    });
  });

  it('bills TEXT_MESSAGE at Rs 8/min from commerceMinutes', async () => {
    const res = await deductPost(
      new Request('http://localhost/api/billing/deduct', {
        method: 'POST',
        headers: { authorization: 'Bearer nexus_internal_secret' },
        body: JSON.stringify({
          organizationId: 'org-1',
          type: 'TEXT_MESSAGE',
          channel: 'WHATSAPP',
          durationSeconds: 180,
        }),
      }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({
      success: true,
      deductedMinutes: 3,
      deductedNpr: 24,
    });
    expect(prismaMock.organization.update).toHaveBeenCalledWith({
      where: { id: 'org-1' },
      data: { commerceMinutes: { decrement: 3 } },
    });
  });

  it('returns default ratePerMinute: 8 from /api/org/billing/summary', async () => {
    const res = await summaryGet(new Request('http://localhost/api/org/billing/summary'));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({
      remainingMinutes: 100,
      ratePerMinute: 8,
    });
  });
});
