import crypto from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  requireOrganizationMemberMock,
  externalSourceFindUniqueMock,
  externalSourceUpdateManyMock,
  outreachFindFirstMock,
  outreachCreateMock,
  outreachUpdateMock,
  outreachUpdateManyMock,
  orgFindUniqueMock,
  coldCampaignFindFirstMock,
  balanceFindUniqueMock,
  trunkFindManyMock,
  getFreeBusyAndUpcomingMock,
  transactionMock,
  queryRawMock,
} = vi.hoisted(() => ({
  requireOrganizationMemberMock: vi.fn(),
  externalSourceFindUniqueMock: vi.fn(),
  externalSourceUpdateManyMock: vi.fn(),
  outreachFindFirstMock: vi.fn(),
  outreachCreateMock: vi.fn(),
  outreachUpdateMock: vi.fn(),
  outreachUpdateManyMock: vi.fn(),
  orgFindUniqueMock: vi.fn(),
  coldCampaignFindFirstMock: vi.fn(),
  balanceFindUniqueMock: vi.fn(),
  trunkFindManyMock: vi.fn(),
  getFreeBusyAndUpcomingMock: vi.fn(),
  transactionMock: vi.fn(),
  queryRawMock: vi.fn(),
}));

vi.mock('../src/lib/authorization', () => ({
  AuthorizationError: class AuthorizationError extends Error {},
  requireOrganizationMember: requireOrganizationMemberMock,
}));

vi.mock('../src/lib/encryption', () => ({
  decryptSecret: (val: string) => (val.startsWith('enc:') ? val.slice(4) : val),
  encryptSecret: (val: string) => `enc:${val}`,
}));

vi.mock('../src/lib/googleCalendar', () => ({
  getFreeBusyAndUpcoming: getFreeBusyAndUpcomingMock,
}));

vi.mock('../src/lib/db', () => ({
  prisma: {
    externalSource: {
      findUnique: externalSourceFindUniqueMock,
      updateMany: externalSourceUpdateManyMock,
    },
    outreachContact: {
      findFirst: outreachFindFirstMock,
      create: outreachCreateMock,
      update: outreachUpdateMock,
      updateMany: outreachUpdateManyMock,
    },
    organization: { findUnique: orgFindUniqueMock },
    coldCampaign: { findFirst: coldCampaignFindFirstMock },
    organizationBalance: { findUnique: balanceFindUniqueMock },
    organizationSipTrunk: { findMany: trunkFindManyMock },
    $transaction: transactionMock,
  },
}));

import {
  classifyDateBucket,
  normalizeConsentStatus,
} from '../src/lib/outreach/contactSyncService';
import {
  evaluateCampaignDialEligibility,
  isWithinQuietHours,
  runAutoDialCampaignCycle,
} from '../src/lib/outreach/autoDialerService';
import { POST as contactsSyncPOST } from '../src/app/api/integrations/contacts-sync/route';

describe('External contacts ingestion, 3-way bucketing & permission-gated auto-dialing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    externalSourceUpdateManyMock.mockResolvedValue({});
    outreachUpdateManyMock.mockResolvedValue({});
    trunkFindManyMock.mockResolvedValue([{ maxConcurrentCalls: 2 }]);
    transactionMock.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({ $queryRaw: queryRawMock })
    );
  });

  it('classifies contacts into overdue, due_today, and upcoming in Asia/Kathmandu', () => {
    // 2026-12-19 11:00 NPT = 2026-12-19T05:15:00Z
    const now = new Date('2026-12-19T05:15:00.000Z');

    expect(classifyDateBucket('2026-12-18T10:00:00+05:45', 'missed', now)).toBe('overdue');
    expect(classifyDateBucket('2026-12-19T14:00:00+05:45', 'pending', now)).toBe('due_today');
    expect(classifyDateBucket('2026-12-22T10:00:00+05:45', 'pending', now)).toBe('upcoming');
    expect(classifyDateBucket('2026-12-10T10:00:00+05:45', 'completed', now)).toBe('upcoming');
  });

  it('enforces consent & prevents DNC/revoked contacts from silently flipping back to granted', () => {
    expect(normalizeConsentStatus('granted', 'dnc', false)).toBe('dnc');
    expect(normalizeConsentStatus('granted', 'revoked', false)).toBe('revoked');
    expect(normalizeConsentStatus('granted', 'dnc', true)).toBe('granted');
    expect(normalizeConsentStatus('opted_in', 'pending')).toBe('granted');
  });

  it('verifies HMAC-SHA256 webhook on /api/integrations/contacts-sync and counts DNC vs buckets', async () => {
    const secret = 'source-hmac-secret-123';
    externalSourceFindUniqueMock.mockResolvedValue({
      id: 'src-hmis-1',
      organizationId: 'org-hosp',
      mode: 'webhook_push',
      isActive: true,
      secretHash: `enc:${secret}`,
    });
    outreachFindFirstMock.mockResolvedValue(null);
    outreachCreateMock.mockResolvedValue({ id: 'oc-1' });

    const rawBody = JSON.stringify({
      contacts: [
        {
          fullName: 'Ramesh Adhikari',
          phone: '9851049147',
          category: 'no_appointment',
          dueDate: '2026-12-17T09:00:00+05:45',
          status: 'missed',
          consentStatus: 'granted',
        },
        {
          fullName: 'DNC Caller',
          phone: '9841000001',
          category: 'payment_pending',
          dueDate: new Date().toISOString(),
          status: 'pending',
          consentStatus: 'dnc',
        },
      ],
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = `sha256=${crypto.createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex')}`;

    const badRes = await contactsSyncPOST(
      new Request('http://localhost/api/integrations/contacts-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-source-id': 'src-hmis-1',
          'x-webhook-timestamp': ts,
          'x-webhook-signature': 'sha256=badhash',
        },
        body: rawBody,
      })
    );
    expect(badRes.status).toBe(401);

    const okRes = await contactsSyncPOST(
      new Request('http://localhost/api/integrations/contacts-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-source-id': 'src-hmis-1',
          'x-webhook-timestamp': ts,
          'x-webhook-signature': sig,
        },
        body: rawBody,
      })
    );
    expect(okRes.status).toBe(200);
    const data = await okRes.json();
    expect(data.totalProcessed).toBe(2);
    expect(data.blockedDnc).toBe(1);
    expect(data.buckets.overdue).toBe(1);
    expect(data.buckets.due_today).toBe(1);
  });

  it('enforces quiet hours (Asia/Kathmandu), approval toggle, balance, and calendar busy guard', () => {
    const quietNight = new Date('2026-12-19T14:30:00.000Z'); // 20:15 NPT
    const quietMorning = new Date('2026-12-19T02:30:00.000Z'); // 08:15 NPT
    const allowedMidday = new Date('2026-12-19T05:45:00.000Z'); // 11:30 NPT

    expect(isWithinQuietHours({ start: '19:00', end: '09:30', tz: 'Asia/Kathmandu' }, quietNight).isQuiet).toBe(true);
    expect(isWithinQuietHours({ start: '19:00', end: '09:30', tz: 'Asia/Kathmandu' }, quietMorning).isQuiet).toBe(true);
    expect(isWithinQuietHours({ start: '19:00', end: '09:30', tz: 'Asia/Kathmandu' }, allowedMidday).isQuiet).toBe(false);

    // Calendar busy check
    const gateBusy = evaluateCampaignDialEligibility({
      autoColdCallEnabled: true,
      campaign: {
        status: 'active',
        autoDialEnabled: true,
        requireApproval: false,
        quietHoursJson: { start: '19:00', end: '09:30', tz: 'Asia/Kathmandu' },
      },
      remainingMinutes: 500,
      busyIntervals: [
        {
          startMs: allowedMidday.getTime() - 10 * 60_000,
          endMs: allowedMidday.getTime() + 20 * 60_000,
        },
      ],
      now: allowedMidday,
    });
    expect(gateBusy.eligible).toBe(false);
    expect(gateBusy.code).toBe('CALENDAR_BUSY');

    // Manual approval required blocks auto-dial
    const gateApproval = evaluateCampaignDialEligibility({
      autoColdCallEnabled: true,
      campaign: {
        status: 'active',
        autoDialEnabled: true,
        requireApproval: true,
        quietHoursJson: { start: '19:00', end: '09:30', tz: 'Asia/Kathmandu' },
      },
      remainingMinutes: 500,
      busyIntervals: [],
      now: allowedMidday,
    });
    expect(gateApproval.eligible).toBe(false);
    expect(gateApproval.code).toBe('CAMPAIGN_REQUIRES_APPROVAL_OR_PAUSED');
  });

  it('claims consented outreach contacts with lease lock and dispatches outbound call with callId', async () => {
    const allowedMidday = new Date('2026-12-19T05:45:00.000Z'); // 11:30 NPT
    orgFindUniqueMock.mockResolvedValue({ id: 'org-1', autoColdCallEnabled: true });
    coldCampaignFindFirstMock.mockResolvedValue({
      id: 'camp-1',
      organizationId: 'org-1',
      status: 'active',
      autoDialEnabled: true,
      requireApproval: false,
      targetBuckets: ['overdue', 'due_today'],
      quietHoursJson: { start: '19:00', end: '09:30', tz: 'Asia/Kathmandu' },
      maxAttempts: 3,
      concurrencyCap: 2,
      cooldownMinutes: 120,
      language: 'ne-NP',
      pitchScript: 'Namaste {{name}}',
      targetStaffId: null,
    });
    balanceFindUniqueMock.mockResolvedValue({ remainingMinutes: 120 });
    getFreeBusyAndUpcomingMock.mockResolvedValue({ busyIntervals: [] });
    queryRawMock.mockResolvedValue([
      {
        id: 'oc-99',
        organizationId: 'org-1',
        fullName: 'Hari Prasad',
        phone: '+9779851049147',
        category: 'no_appointment',
        dateBucket: 'overdue',
        targetStaffId: null,
        targetDepartment: null,
        attempts: 0,
        metadataJson: {},
      },
    ]);

    const dispatchCall = vi.fn().mockResolvedValue(undefined);
    const res = await runAutoDialCampaignCycle({
      organizationId: 'org-1',
      campaignId: 'camp-1',
      workerId: 'pm2-worker-1',
      dispatchCall,
      now: allowedMidday,
    });

    expect(res).toMatchObject({ ok: true, skipped: false, claimed: 1, dialed: 1, failed: 0 });
    expect(dispatchCall).toHaveBeenCalledWith(
      expect.objectContaining({
        callId: 'cold-camp-1-oc-99-a1',
        script: 'Namaste Hari Prasad',
      })
    );
  });
});
