import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  staffFindManyMock,
  routingRuleFindFirstMock,
  omnichannelFindUniqueMock,
  notificationLogCreateMock,
  notificationLogFindFirstMock,
  notificationLogUpdateMock,
  resolveDbSmtpOverrideMock,
  createSmtpTransporterMock,
  sendMailMock,
} = vi.hoisted(() => ({
  staffFindManyMock: vi.fn(),
  routingRuleFindFirstMock: vi.fn(),
  omnichannelFindUniqueMock: vi.fn(),
  notificationLogCreateMock: vi.fn(),
  notificationLogFindFirstMock: vi.fn(),
  notificationLogUpdateMock: vi.fn(),
  resolveDbSmtpOverrideMock: vi.fn(),
  createSmtpTransporterMock: vi.fn(),
  sendMailMock: vi.fn(),
}));

vi.mock('../src/lib/encryption', () => ({
  decryptSecret: (val: string) => (val.startsWith('enc:') ? val.slice(4) : val),
}));

vi.mock('../src/lib/email', () => ({
  resolveDbSmtpOverride: resolveDbSmtpOverrideMock,
  createSmtpTransporter: createSmtpTransporterMock,
}));

vi.mock('../src/lib/db', () => ({
  prisma: {
    staffMember: { findMany: staffFindManyMock },
    departmentRoutingRule: { findFirst: routingRuleFindFirstMock },
    omnichannelIntegration: { findUnique: omnichannelFindUniqueMock },
    notificationLog: {
      create: notificationLogCreateMock,
      findFirst: notificationLogFindFirstMock,
      update: notificationLogUpdateMock,
    },
  },
}));

import {
  dispatchEventNotification,
  retryNotificationLog,
} from '../src/lib/notifications/notificationService';

describe('Unified Event Notification Service (Email + WhatsApp + NotificationLog)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    resolveDbSmtpOverrideMock.mockResolvedValue({});
    sendMailMock.mockResolvedValue({ messageId: 'msg-ok' });
    createSmtpTransporterMock.mockReturnValue({
      transporter: { sendMail: sendMailMock },
      from: 'nexusaicall@gmail.com',
    });
    notificationLogCreateMock.mockResolvedValue({ id: 'log-1' });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('dispatches deduplicated Email & Omnichannel WhatsApp alerts to Staff + Dept rule and records sent logs', async () => {
    staffFindManyMock.mockResolvedValue([
      {
        id: 'st-1',
        name: 'Dr. Sita Sharma',
        email: 'sita@hospital.org',
        whatsappPhone: '+9779851049147',
        notifyEmail: true,
        notifyWhatsapp: true,
      },
      {
        id: 'st-2',
        name: 'Opted Out Staff',
        email: 'muted@hospital.org',
        whatsappPhone: '+9779800000002',
        notifyEmail: false,
        notifyWhatsapp: false,
      },
    ]);
    routingRuleFindFirstMock.mockResolvedValue({
      notifyEmail: 'sita@hospital.org', // duplicate of st-1, must be sent only once
      notifyWhatsapp: '9841000009',
    });
    omnichannelFindUniqueMock.mockResolvedValue({
      isActive: true,
      status: 'ACTIVE',
      credentials: {
        encrypted: `enc:${JSON.stringify({
          phone_number_id: 'wa-phone-123',
          access_token: 'wa-secret-token',
        })}`,
      },
    });

    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await dispatchEventNotification({
      organizationId: 'org-hosp',
      eventType: 'appointment_booked',
      referenceId: 'appt-77',
      department: 'OPD',
      title: 'OPD Follow-up',
      summary: 'Patient confirmed slot',
      priority: 'urgent',
      callerName: 'Ramesh',
      callerPhone: '9840077623',
      staffId: 'st-1',
    });

    expect(result.emailSentCount).toBe(1);
    expect(result.whatsappSentCount).toBe(2);
    expect(result.emailFailedCount).toBe(0);
    expect(result.whatsappFailedCount).toBe(0);
    expect(sendMailMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(notificationLogCreateMock).toHaveBeenCalledTimes(3);
  });

  it('logs failed WhatsApp attempts without blocking Email delivery and allows Retry', async () => {
    staffFindManyMock.mockResolvedValue([
      {
        id: 'st-1',
        name: 'Ward Officer',
        email: 'ward@gov.np',
        whatsappPhone: '9841112233',
        notifyEmail: true,
        notifyWhatsapp: true,
      },
    ]);
    routingRuleFindFirstMock.mockResolvedValue(null);
    omnichannelFindUniqueMock.mockResolvedValue(null);

    const res = await dispatchEventNotification({
      organizationId: 'org-gov',
      eventType: 'complaint_created',
      referenceId: 'rec-404',
      department: 'गुनासो/सूचना',
      title: 'Water Pipeline Break',
      summary: 'Ward 3 complaint',
      priority: 'urgent',
    });

    expect(res.emailSentCount).toBe(1);
    expect(res.whatsappFailedCount).toBe(1);
    expect(notificationLogCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          channel: 'whatsapp',
          destination: '9779841112233',
          status: 'failed',
        }),
      })
    );

    notificationLogFindFirstMock.mockResolvedValue({
      id: 'log-fail-1',
      organizationId: 'org-gov',
      channel: 'email',
      destination: 'ward@gov.np',
      eventType: 'complaint_created',
      subject: '[URGENT] Water Pipeline Break',
      messageBody: 'Ward 3 complaint',
      status: 'failed',
    });
    notificationLogUpdateMock.mockResolvedValue({
      id: 'log-fail-1',
      status: 'sent',
      error: null,
    });

    const retried = await retryNotificationLog('org-gov', 'log-fail-1');
    expect(retried.status).toBe('sent');
    expect(sendMailMock).toHaveBeenCalledTimes(2);
  });
});
