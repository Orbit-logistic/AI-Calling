import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    organizationBalance: {
      updateMany: vi.fn(),
    },
    usageRecord: {
      create: vi.fn(),
    },
    crmContact: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    call: {
      create: vi.fn(),
    },
    user: {
      findFirst: vi.fn(),
    },
    crmNote: {
      create: vi.fn(),
    },
  },
}));

vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));

import {
  deductOrgWidgetCredits,
  syncWidgetInteractionToCrm,
} from '../src/lib/ai/org-widget-service';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Organization website widget billing and Customer 360 CRM sync', () => {
  it('deducts 1 credit from organization balance and records usage', async () => {
    prismaMock.organizationBalance.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.usageRecord.create.mockResolvedValue({ id: 'usage-1' });

    const ok = await deductOrgWidgetCredits('org-changunarayan', 'call-1');
    expect(ok).toBe(true);
    expect(prismaMock.organizationBalance.updateMany).toHaveBeenCalledWith({
      where: { organizationId: 'org-changunarayan', remainingMinutes: { gte: 1 } },
      data: { remainingMinutes: { decrement: 1 } },
    });
    expect(prismaMock.usageRecord.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: 'org-changunarayan',
        callId: 'call-1',
        billableMinutes: 1,
      }),
    });
  });

  it('returns false without recording usage when balance is exhausted', async () => {
    prismaMock.organizationBalance.updateMany.mockResolvedValue({ count: 0 });
    const ok = await deductOrgWidgetCredits('org-empty');
    expect(ok).toBe(false);
    expect(prismaMock.usageRecord.create).not.toHaveBeenCalled();
  });

  it('syncs voice/chat interaction into CrmContact, Call, and CrmNote for Customer 360', async () => {
    prismaMock.crmContact.findFirst.mockResolvedValue(null);
    prismaMock.crmContact.create.mockResolvedValue({
      id: 'contact-1',
      name: 'Citizen A',
      phone: '9840000000',
    });
    prismaMock.call.create.mockResolvedValue({ id: 'call-web-1' });
    prismaMock.user.findFirst.mockResolvedValue({ id: 'user-admin-1' });
    prismaMock.crmNote.create.mockResolvedValue({ id: 'note-1' });

    const callId = await syncWidgetInteractionToCrm({
      organizationId: 'org-changunarayan',
      sessionId: 'sess-1234',
      channel: 'VOICE',
      visitorName: 'Citizen A',
      visitorContact: '9840000000',
      question: 'Woda darta kati lagchha?',
      answer: 'Woda darta shulka Rs 500 chha.',
      engineUsed: 'Nexus engine',
    });

    expect(callId).toBe('call-web-1');
    expect(prismaMock.crmContact.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: 'org-changunarayan',
        name: 'Citizen A',
        phone: '9840000000',
      }),
    });
    expect(prismaMock.call.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: 'org-changunarayan',
          fromNumber: '9840000000',
          toNumber: 'Website Widget',
          status: 'COMPLETED',
        }),
      })
    );
    expect(prismaMock.crmNote.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: 'org-changunarayan',
        contactId: 'contact-1',
        authorId: 'user-admin-1',
      }),
    });
  });
});
