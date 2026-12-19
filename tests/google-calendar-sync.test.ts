import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  googleIntegrationFindUniqueMock,
  googleIntegrationUpdateMock,
  featureConfigFindUniqueMock,
  refreshGoogleAccessTokenMock,
  resolveGoogleOAuthCredentialsMock,
  idempotencyCreateMock,
  idempotencyDeleteMock,
  routeCallToDepartmentMock,
} = vi.hoisted(() => ({
  googleIntegrationFindUniqueMock: vi.fn(),
  googleIntegrationUpdateMock: vi.fn(),
  featureConfigFindUniqueMock: vi.fn(),
  refreshGoogleAccessTokenMock: vi.fn(),
  resolveGoogleOAuthCredentialsMock: vi.fn(),
  idempotencyCreateMock: vi.fn(),
  idempotencyDeleteMock: vi.fn(),
  routeCallToDepartmentMock: vi.fn(),
}));

vi.mock('../src/lib/encryption', () => ({
  encryptSecret: (val: string) => `enc:${val}`,
  decryptSecret: (val: string) => (val.startsWith('enc:') ? val.slice(4) : val),
}));

vi.mock('../src/lib/google/googleOAuth', () => ({
  refreshGoogleAccessToken: refreshGoogleAccessTokenMock,
  resolveGoogleOAuthCredentials: resolveGoogleOAuthCredentialsMock,
}));

vi.mock('../src/lib/authorization', () => ({
  getCurrentUser: vi.fn().mockResolvedValue(null),
}));

vi.mock('../src/lib/crm/routingService', () => ({
  routeCallToDepartment: routeCallToDepartmentMock,
}));

vi.mock('../src/lib/db', () => ({
  prisma: {
    googleIntegration: {
      findUnique: googleIntegrationFindUniqueMock,
      update: googleIntegrationUpdateMock,
    },
    featureConfiguration: {
      findUnique: featureConfigFindUniqueMock,
    },
    idempotencyKey: {
      create: idempotencyCreateMock,
      delete: idempotencyDeleteMock,
    },
  },
}));

import {
  createCalendarEvent,
  ensureValidGoogleAccessToken,
  getFreeBusyAndUpcoming,
} from '../src/lib/googleCalendar';
import { POST as routeTicketPOST } from '../src/app/api/calls/route-ticket/route';

describe('Google Calendar sync & /api/calls/route-ticket parity', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    googleIntegrationUpdateMock.mockResolvedValue({});
    featureConfigFindUniqueMock.mockResolvedValue(null);
    resolveGoogleOAuthCredentialsMock.mockResolvedValue({
      clientId: 'client-id-1',
      clientSecret: 'client-secret-1',
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    delete process.env.SIP_WEBHOOK_SECRET;
  });

  it('refreshes an expired Google OAuth access token and persists encrypted value', async () => {
    googleIntegrationFindUniqueMock.mockResolvedValue({
      organizationId: 'org-1',
      googleEmail: 'office@nexusaicall.com',
      calendarId: 'primary',
      accessTokenEnc: 'enc:expired-token',
      refreshTokenEnc: 'enc:refresh-tok-1',
      tokenExpiresAt: new Date(Date.now() - 10_000),
      syncToken: 'sync-0',
    });
    refreshGoogleAccessTokenMock.mockResolvedValue('fresh-access-tok');

    const result = await ensureValidGoogleAccessToken('org-1');

    expect(result.accessToken).toBe('fresh-access-tok');
    expect(result.googleEmail).toBe('office@nexusaicall.com');
    expect(refreshGoogleAccessTokenMock).toHaveBeenCalledWith({
      clientId: 'client-id-1',
      clientSecret: 'client-secret-1',
      refreshToken: 'refresh-tok-1',
    });
    expect(googleIntegrationUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'org-1' },
        data: expect.objectContaining({
          accessTokenEnc: 'enc:fresh-access-tok',
        }),
      })
    );
  });

  it('fetches Google FreeBusy + upcoming events and stores incremental syncToken', async () => {
    googleIntegrationFindUniqueMock.mockResolvedValue({
      organizationId: 'org-1',
      googleEmail: 'office@nexusaicall.com',
      calendarId: 'primary',
      accessTokenEnc: 'enc:valid-tok',
      refreshTokenEnc: 'enc:refresh-tok-1',
      tokenExpiresAt: new Date(Date.now() + 3600_000),
      syncToken: 'sync-prev',
    });

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/freeBusy')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            calendars: {
              primary: {
                busy: [
                  { start: '2026-12-20T04:15:00.000Z', end: '2026-12-20T04:45:00.000Z' },
                ],
              },
            },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          nextSyncToken: 'sync-next-99',
          items: [
            {
              id: 'ev-101',
              summary: 'Ward Budget Review',
              start: { dateTime: '2026-12-20T10:00:00+05:45' },
              end: { dateTime: '2026-12-20T10:30:00+05:45' },
              location: 'Chamber 2',
            },
          ],
        }),
      });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const cal = await getFreeBusyAndUpcoming('org-1');

    expect(cal.connected).toBe(true);
    expect(cal.busyIntervals).toHaveLength(1);
    expect(cal.upcomingEvents).toEqual([
      expect.objectContaining({
        id: 'ev-101',
        title: 'Ward Budget Review',
        location: 'Chamber 2',
      }),
    ]);
    expect(cal.syncToken).toBe('sync-next-99');
    expect(googleIntegrationUpdateMock).toHaveBeenCalledWith({
      where: { organizationId: 'org-1' },
      data: { syncToken: 'sync-next-99' },
    });
  });

  it('creates an event on Google Calendar with Asia/Kathmandu timezone', async () => {
    googleIntegrationFindUniqueMock.mockResolvedValue({
      organizationId: 'org-1',
      googleEmail: 'office@nexusaicall.com',
      calendarId: 'primary',
      accessTokenEnc: 'enc:valid-tok',
      refreshTokenEnc: 'enc:refresh-tok-1',
      tokenExpiresAt: new Date(Date.now() + 3600_000),
      syncToken: null,
    });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'created-gcal-id', htmlLink: 'https://calendar.google.com/ev/1' }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const created = await createCalendarEvent({
      organizationId: 'org-1',
      summary: 'OPD Appointment — Sita',
      startAt: new Date('2026-12-20T05:00:00.000Z'),
      endAt: new Date('2026-12-20T05:30:00.000Z'),
      attendeeEmail: 'sita@example.com',
    });

    expect(created).toEqual({
      ok: true,
      googleEventId: 'created-gcal-id',
      htmlLink: 'https://calendar.google.com/ev/1',
    });
    const [, reqInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(reqInit.body));
    expect(body.start.timeZone).toBe('Asia/Kathmandu');
    expect(body.attendees).toEqual([{ email: 'sita@example.com' }]);
  });

  it('enforces HMAC-SHA256 verification and routes transcripts on /api/calls/route-ticket', async () => {
    process.env.SIP_WEBHOOK_SECRET = 'test-secret-key-32-chars-minimum!';
    idempotencyCreateMock.mockResolvedValue({ id: 'idem-1' });
    routeCallToDepartmentMock.mockResolvedValue({
      id: 'rec-900',
      assignedDept: 'राजस्व शाखा',
      priority: 'high',
      stage: 'Urgent Assigned',
      slaDueAt: new Date('2026-12-20T12:00:00.000Z'),
      emailAlertSent: true,
    });

    const rawBody = JSON.stringify({
      callId: 'call-abc-123',
      organizationId: 'org-1',
      phone: '+9779851000000',
      transcript: 'Malai sampatti kar tirna jankari chahiyo',
      aiPriority: 'high',
    });
    const ts = Math.floor(Date.now() / 1000).toString();
    const sig = crypto
      .createHmac('sha256', process.env.SIP_WEBHOOK_SECRET)
      .update(`${ts}.${rawBody}`)
      .digest('hex');

    const badRes = await routeTicketPOST(
      new Request('http://localhost/api/calls/route-ticket', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': ts,
          'x-webhook-signature': 'sha256=deadbeef',
        },
        body: rawBody,
      })
    );
    expect(badRes.status).toBe(401);

    const okRes = await routeTicketPOST(
      new Request('http://localhost/api/calls/route-ticket', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': ts,
          'x-webhook-signature': `sha256=${sig}`,
          'x-idempotency-key': 'call-abc-123',
        },
        body: rawBody,
      })
    );
    expect(okRes.status).toBe(200);
    const data = await okRes.json();
    expect(data.ok).toBe(true);
    expect(data.recordId).toBe('rec-900');
  });
});
