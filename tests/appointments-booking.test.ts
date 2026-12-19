import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  requireOrganizationMemberMock,
  isTrustedGatewayRequestMock,
  staffFindFirstMock,
  staffFindManyMock,
  orgFindUniqueMock,
  appointmentFindManyMock,
  appointmentFindFirstMock,
  appointmentCreateMock,
  appointmentUpdateMock,
  crmRecordFindFirstMock,
  crmRecordCreateMock,
  crmRecordEventCreateMock,
  routingRuleFindFirstMock,
  transactionMock,
  getFreeBusyAndUpcomingMock,
  createCalendarEventMock,
  createSmtpTransporterMock,
  resolveDbSmtpOverrideMock,
  sendMailMock,
} = vi.hoisted(() => ({
  requireOrganizationMemberMock: vi.fn(),
  isTrustedGatewayRequestMock: vi.fn(),
  staffFindFirstMock: vi.fn(),
  staffFindManyMock: vi.fn(),
  orgFindUniqueMock: vi.fn(),
  appointmentFindManyMock: vi.fn(),
  appointmentFindFirstMock: vi.fn(),
  appointmentCreateMock: vi.fn(),
  appointmentUpdateMock: vi.fn(),
  crmRecordFindFirstMock: vi.fn(),
  crmRecordCreateMock: vi.fn(),
  crmRecordEventCreateMock: vi.fn(),
  routingRuleFindFirstMock: vi.fn(),
  transactionMock: vi.fn(),
  getFreeBusyAndUpcomingMock: vi.fn(),
  createCalendarEventMock: vi.fn(),
  createSmtpTransporterMock: vi.fn(),
  resolveDbSmtpOverrideMock: vi.fn(),
  sendMailMock: vi.fn(),
}));

vi.mock('../src/lib/authorization', () => ({
  AuthorizationError: class AuthorizationError extends Error {
    statusCode: number;
    constructor(message: string, statusCode = 403) {
      super(message);
      this.statusCode = statusCode;
    }
  },
  requireOrganizationMember: requireOrganizationMemberMock,
}));

vi.mock('../src/lib/internal-gateway-auth', () => ({
  GATEWAY_TOKEN_HEADER: 'x-nexus-gateway-token',
  isTrustedGatewayRequest: isTrustedGatewayRequestMock,
}));

vi.mock('../src/lib/googleCalendar', () => ({
  getFreeBusyAndUpcoming: getFreeBusyAndUpcomingMock,
  createCalendarEvent: createCalendarEventMock,
  syncOrgCalendarToKnowledgeBase: vi.fn().mockResolvedValue({ synced: true, eventCount: 1 }),
}));

vi.mock('../src/lib/email', () => ({
  resolveDbSmtpOverride: resolveDbSmtpOverrideMock,
  createSmtpTransporter: createSmtpTransporterMock,
}));

vi.mock('../src/lib/db', () => ({
  prisma: {
    staffMember: { findFirst: staffFindFirstMock, findMany: staffFindManyMock },
    organization: { findUnique: orgFindUniqueMock },
    appointment: {
      findMany: appointmentFindManyMock,
      findFirst: appointmentFindFirstMock,
      create: appointmentCreateMock,
      update: appointmentUpdateMock,
    },
    crmRecord: {
      findFirst: crmRecordFindFirstMock,
      create: crmRecordCreateMock,
    },
    crmRecordEvent: { create: crmRecordEventCreateMock },
    departmentRoutingRule: { findFirst: routingRuleFindFirstMock },
    $transaction: transactionMock,
  },
}));

import { computeCandidateSlotsForDate, getStaffAvailability } from '../src/lib/schedulingService';
import { POST as bookPOST } from '../src/app/api/appointments/book/route';

describe('Conflict-free appointment scheduling & booking API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireOrganizationMemberMock.mockResolvedValue({ organizationId: 'org-1', userId: 'user-1' });
    isTrustedGatewayRequestMock.mockResolvedValue(false);
    resolveDbSmtpOverrideMock.mockResolvedValue({});
    sendMailMock.mockResolvedValue({ messageId: 'mail-1' });
    createSmtpTransporterMock.mockReturnValue({
      transporter: { sendMail: sendMailMock },
      from: 'noreply@nexusaicall.com',
    });

    orgFindUniqueMock.mockResolvedValue({ industryType: 'government_services' });
    staffFindFirstMock.mockResolvedValue({
      id: 'staff-1',
      organizationId: 'org-1',
      name: 'Ram Prasad Sharma',
      designation: 'Chief Admin Officer',
      department: 'राजस्व शाखा',
      schedules: [
        {
          dayOfWeek: 0, // 2026-12-20 is Sunday (0)
          startTime: '10:00',
          endTime: '12:00',
          slotMinutes: 30,
          isActive: true,
        },
      ],
    });

    transactionMock.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        appointment: {
          findFirst: appointmentFindFirstMock,
          findMany: appointmentFindManyMock,
          create: appointmentCreateMock,
        },
        crmRecord: {
          findFirst: crmRecordFindFirstMock,
          create: crmRecordCreateMock,
        },
        crmRecordEvent: {
          create: crmRecordEventCreateMock,
        },
      })
    );
  });

  it('subtracts confirmed DB appointments and Google Calendar busy intervals from candidate slots', () => {
    // 2026-12-20 is Sunday (dayOfWeek = 0), window 10:00-12:00 Nepal time (+05:45) => 4 slots
    const slots = computeCandidateSlotsForDate({
      dateYmd: '2026-12-20',
      schedules: [
        { dayOfWeek: 0, startTime: '10:00', endTime: '12:00', slotMinutes: 30, isActive: true },
      ],
      existingAppointments: [
        {
          startAt: new Date('2026-12-20T10:30:00+05:45'),
          endAt: new Date('2026-12-20T11:00:00+05:45'),
        },
      ],
      busyIntervals: [
        {
          startMs: new Date('2026-12-20T11:00:00+05:45').getTime(),
          endMs: new Date('2026-12-20T11:30:00+05:45').getTime(),
        },
      ],
      skipPast: false,
    });

    expect(slots.map((s) => s.label)).toEqual(['10:00 - 10:30', '11:30 - 12:00']);
  });

  it('returns 409 Conflict with alternativeSlots when DB transaction detects an overlapping appointment', async () => {
    getFreeBusyAndUpcomingMock.mockResolvedValue({
      connected: true,
      googleEmail: 'office@changunarayan.gov.np',
      calendarId: 'primary',
      busyIntervals: [],
      upcomingEvents: [],
      syncToken: null,
    });

    appointmentFindFirstMock.mockResolvedValue({
      id: 'appt-existing',
      startAt: new Date('2026-12-20T10:00:00+05:45'),
      endAt: new Date('2026-12-20T10:30:00+05:45'),
    });

    appointmentFindManyMock.mockResolvedValue([
      {
        startAt: new Date('2026-12-20T10:00:00+05:45'),
        endAt: new Date('2026-12-20T10:30:00+05:45'),
      },
    ]);

    const res = await bookPOST(
      new Request('http://localhost/api/appointments/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffId: 'staff-1',
          callerName: 'Hari Bahadur',
          callerPhone: '+9779841000000',
          purpose: 'Nagarikta Sifaris Review',
          startIso: '2026-12-20T10:00:00+05:45',
        }),
      })
    );

    expect(res.status).toBe(409);
    const data = await res.json();
    expect(data.ok).toBe(false);
    expect(data.code).toBe('SLOT_CONFLICT');
    expect(data.alternativeSlots.map((s: { label: string }) => s.label)).toEqual([
      '10:30 - 11:00',
      '11:00 - 11:30',
      '11:30 - 12:00',
    ]);
    expect(appointmentCreateMock).not.toHaveBeenCalled();
  });

  it('returns 409 Conflict when Google Calendar FreeBusy marks the requested slot as busy', async () => {
    getFreeBusyAndUpcomingMock.mockResolvedValue({
      connected: true,
      googleEmail: 'office@changunarayan.gov.np',
      calendarId: 'primary',
      busyIntervals: [
        {
          startMs: new Date('2026-12-20T10:30:00+05:45').getTime(),
          endMs: new Date('2026-12-20T11:30:00+05:45').getTime(),
        },
      ],
      upcomingEvents: [],
      syncToken: null,
    });
    appointmentFindManyMock.mockResolvedValue([]);

    const res = await bookPOST(
      new Request('http://localhost/api/appointments/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffId: 'staff-1',
          callerName: 'Sita Gurung',
          purpose: 'Ward Budget Meeting',
          startIso: '2026-12-20T10:30:00+05:45',
        }),
      })
    );

    expect(res.status).toBe(409);
    const data = await res.json();
    expect(data.code).toBe('SLOT_CONFLICT');
    expect(data.alternativeSlots.map((s: { label: string }) => s.label)).toEqual([
      '10:00 - 10:30',
      '11:30 - 12:00',
    ]);
  });

  it('books appointment, creates CrmRecord + event, syncs to Google Calendar, and emails department alert', async () => {
    isTrustedGatewayRequestMock.mockResolvedValue(true);
    getFreeBusyAndUpcomingMock.mockResolvedValue({
      connected: true,
      googleEmail: 'office@changunarayan.gov.np',
      calendarId: 'primary',
      busyIntervals: [],
      upcomingEvents: [],
      syncToken: null,
    });
    appointmentFindFirstMock.mockResolvedValue(null);
    crmRecordCreateMock.mockResolvedValue({ id: 'crm-rec-1' });
    appointmentCreateMock.mockResolvedValue({
      id: 'appt-1',
      organizationId: 'org-1',
      staffId: 'staff-1',
      crmRecordId: 'crm-rec-1',
      callerName: 'Bikash Thapa',
      purpose: 'Revenue Tax Consultation',
      calendarSyncStatus: 'pending',
    });
    createCalendarEventMock.mockResolvedValue({
      ok: true,
      googleEventId: 'gcal-ev-123',
      htmlLink: 'https://calendar.google.com/event?eid=123',
    });
    appointmentUpdateMock.mockResolvedValue({
      id: 'appt-1',
      googleEventId: 'gcal-ev-123',
      calendarSyncStatus: 'synced',
    });
    routingRuleFindFirstMock.mockResolvedValue({
      notifyEmail: 'revenue@changunarayan.gov.np',
      notifyWhatsapp: '+9779800000000',
    });

    const res = await bookPOST(
      new Request('http://localhost/api/appointments/book', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-nexus-gateway-token': 'valid-gateway-hmac',
        },
        body: JSON.stringify({
          organizationId: 'org-1',
          staffId: 'staff-1',
          callerName: 'Bikash Thapa',
          callerPhone: '+9779851000000',
          purpose: 'Revenue Tax Consultation',
          startIso: '2026-12-20T11:30:00+05:45',
        }),
      })
    );

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.appointment.googleEventId).toBe('gcal-ev-123');
    expect(data.appointment.calendarSyncStatus).toBe('synced');
    expect(data.crmRecordId).toBe('crm-rec-1');
    expect(data.notifications).toEqual({ emailAlertSent: true, whatsappHookQueued: true });
    expect(crmRecordEventCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          crmRecordId: 'crm-rec-1',
          eventType: 'appointment_booked',
          toDept: 'राजस्व शाखा',
          actorType: 'ai',
        }),
      })
    );
    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'revenue@changunarayan.gov.np',
        subject: expect.stringContaining('Revenue Tax Consultation'),
      })
    );
  });

  it('auto-resolves default staff member on live voice booking without explicit staffId', async () => {
    isTrustedGatewayRequestMock.mockResolvedValue(true);
    getFreeBusyAndUpcomingMock.mockResolvedValue({
      connected: true,
      googleEmail: 'office@nexusaicall.com',
      calendarId: 'primary',
      busyIntervals: [],
      upcomingEvents: [],
      syncToken: null,
    });
    appointmentFindFirstMock.mockResolvedValue(null);
    crmRecordCreateMock.mockResolvedValue({ id: 'crm-rec-voice' });
    appointmentCreateMock.mockResolvedValue({
      id: 'appt-voice-1',
      organizationId: 'org-1',
      staffId: 'staff-1',
      crmRecordId: 'crm-rec-voice',
      callerName: 'Sita Rana',
      purpose: 'Voice OPD Inquiry',
      calendarSyncStatus: 'pending',
    });
    createCalendarEventMock.mockResolvedValue({ ok: true, googleEventId: 'gcal-v1' });
    appointmentUpdateMock.mockResolvedValue({
      id: 'appt-voice-1',
      googleEventId: 'gcal-v1',
      calendarSyncStatus: 'synced',
    });
    routingRuleFindFirstMock.mockResolvedValue(null);

    const res = await bookPOST(
      new Request('http://localhost/api/appointments/book-from-call', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-nexus-gateway-token': 'valid-gateway-hmac',
        },
        body: JSON.stringify({
          organizationId: 'org-1',
          callerName: 'Sita Rana',
          callerPhone: '+9779801112233',
          purpose: 'Voice OPD Inquiry',
          startIso: '2026-12-20T11:30:00+05:45',
        }),
      })
    );

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.staff.id).toBe('staff-1');
    expect(data.appointment.calendarSyncStatus).toBe('synced');
  });

  it('resolves Nepali executive role aliases (मेयर/नगरप्रमुख vs उपमेयर/उपप्रमुख)', async () => {
    staffFindFirstMock.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    staffFindManyMock.mockResolvedValue([
      {
        id: 'st-mayor',
        name: 'Jiwan Khatri',
        designation: 'नगरप्रमुख (मेयर / Mayor)',
        department: 'नगरप्रमुख सचिवालय',
        pbxExtension: '101',
        schedules: [{ dayOfWeek: 0, startTime: '10:00', endTime: '12:00', slotMinutes: 30, isActive: true }],
      },
      {
        id: 'st-deputy',
        name: 'Ramesh Budhathoki',
        designation: 'उपप्रमुख (उपमेयर / Deputy Mayor)',
        department: 'उपप्रमुख सचिवालय',
        pbxExtension: '102',
        schedules: [{ dayOfWeek: 0, startTime: '10:00', endTime: '12:00', slotMinutes: 30, isActive: true }],
      },
    ]);
    appointmentFindManyMock.mockResolvedValue([]);
    getFreeBusyAndUpcomingMock.mockResolvedValue({
      connected: true,
      googleEmail: 'office@gov.np',
      calendarId: 'primary',
      busyIntervals: [],
      upcomingEvents: [],
      syncToken: null,
    });

    const mayorAvail = await getStaffAvailability({
      organizationId: 'org-gov',
      staffQuery: 'मेयर साहेबसँग भेट्नु छ',
      dateYmd: '2026-12-20',
    });
    expect(mayorAvail.staff?.id).toBe('st-mayor');

    const deputyAvail = await getStaffAvailability({
      organizationId: 'org-gov',
      staffQuery: 'उपमेयरको समय चाहियो',
      dateYmd: '2026-12-20',
    });
    expect(deputyAvail.staff?.id).toBe('st-deputy');
  });
});
