import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  orgFindUniqueOrThrowMock,
  crmRecordCreateMock,
  sendMailMock,
  createTransportMock,
  getOrgIndustryMock,
} = vi.hoisted(() => ({
  orgFindUniqueOrThrowMock: vi.fn(),
  crmRecordCreateMock: vi.fn(),
  sendMailMock: vi.fn(),
  createTransportMock: vi.fn(),
  getOrgIndustryMock: vi.fn(),
}));

vi.mock('../src/lib/db', () => ({
  prisma: {
    organization: { findUniqueOrThrow: orgFindUniqueOrThrowMock },
    crmRecord: { create: crmRecordCreateMock },
  },
}));

vi.mock('../src/lib/calendar/googleCalendarService', () => ({
  getOrganizationIndustry: getOrgIndustryMock,
}));

vi.mock('nodemailer', () => ({
  default: {
    createTransport: createTransportMock,
  },
}));

import { routeCallToDepartment } from '../src/lib/crm/routingService';
import { INDUSTRY_CONFIG, INDUSTRY_TYPES } from '../src/lib/crm/industryConfig';
import { suggestPermissionsForRoleDept } from '../src/lib/crm/permissions';

describe('routeCallToDepartment & 20-sector config', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-18T10:00:00.000Z'));
    createTransportMock.mockReturnValue({ sendMail: sendMailMock });
    sendMailMock.mockResolvedValue({ messageId: 'msg-1' });
    getOrgIndustryMock.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('defines complete configs & Zod metadata schemas for all 20 industries', () => {
    expect(INDUSTRY_TYPES).toHaveLength(20);
    for (const sector of INDUSTRY_TYPES) {
      const cfg = INDUSTRY_CONFIG[sector];
      expect(cfg.label.length).toBeGreaterThan(0);
      expect(cfg.defaultDepartments.length).toBeGreaterThan(0);
      expect(cfg.stages.length).toBeGreaterThan(0);
      expect(cfg.metadataSchema).toBeDefined();
    }
  });

  it('matches keyword rule, computes 4h SLA for urgent priority, creates event, and sends email alert', async () => {
    vi.stubEnv('SMTP_HOST', 'smtp.example.com');
    vi.stubEnv('SMTP_PORT', '587');
    vi.stubEnv('SMTP_USER', 'bot@example.com');
    vi.stubEnv('SMTP_PASS', 'secret');
    vi.stubEnv('SMTP_FROM', 'bot@example.com');

    orgFindUniqueOrThrowMock.mockResolvedValue({
      id: 'org-gov',
      name: 'Changunarayan Municipality',
      industryType: 'government_services',
      slaHours: 24,
      routingRules: [
        {
          id: 'rule-tax',
          departmentName: 'राजस्व शाखा',
          keywordsJson: ['राजस्व', 'कर', 'tax'],
          wardOrBranch: 'Ward 4',
          assigneeUserId: 'user-tax-1',
          priorityDefault: 'urgent',
          pbxExtension: '104',
          notifyEmail: 'tax@changunarayan.gov.np',
          notifyWhatsapp: null,
        },
      ],
    });

    crmRecordCreateMock.mockImplementation(async ({ data }) => ({
      id: 'rec-1',
      ...data,
      events: [{ id: 'ev-1', ...data.events.create }],
    }));

    const rec = await routeCallToDepartment({
      organizationId: 'org-gov',
      transcript: 'नमस्ते, मलाई घर जग्गा कर तिर्ने बारे सोध्नु थियो।',
      phone: '9851049147',
    });

    expect(rec.assignedDept).toBe('राजस्व शाखा');
    expect(rec.priority).toBe('urgent');
    expect(rec.assignedUserId).toBe('user-tax-1');
    // Urgent = 4 hours from 10:00Z -> 14:00Z
    expect(new Date(rec.slaDueAt).toISOString()).toBe('2026-12-18T14:00:00.000Z');
    expect(crmRecordCreateMock.mock.calls[0][0].data.events.create).toMatchObject({
      eventType: 'ai_routed',
      toDept: 'राजस्व शाखा',
      actorType: 'ai',
    });
    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'tax@changunarayan.gov.np',
        subject: '[URGENT] New CRM Task -> राजस्व शाखा',
      })
    );
  });

  it('falls back to aiSuggestedDept or sector default when no keyword matches and uses org slaHours', async () => {
    orgFindUniqueOrThrowMock.mockResolvedValue({
      id: 'org-hosp',
      name: 'City Hospital',
      industryType: 'healthcare_hospitals',
      slaHours: 12,
      routingRules: [],
    });

    crmRecordCreateMock.mockImplementation(async ({ data }) => ({
      id: 'rec-2',
      ...data,
      events: [{ id: 'ev-2', ...data.events.create }],
    }));

    const rec = await routeCallToDepartment({
      organizationId: 'org-hosp',
      transcript: 'I need a follow-up visit tomorrow morning.',
      phone: '9841000000',
      aiSuggestedDept: 'OPD/Appointments',
      aiPriority: 'medium',
    });

    expect(rec.assignedDept).toBe('OPD/Appointments');
    expect(rec.priority).toBe('medium');
    expect(new Date(rec.slaDueAt).toISOString()).toBe('2026-12-18T22:00:00.000Z');
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('auto-suggests granular permissions per role and department', () => {
    expect(
      suggestPermissionsForRoleDept({
        role: 'AGENT',
        department: 'OPD/Appointments',
        industryType: 'healthcare_hospitals',
      })
    ).toContain('crm.opd_appointments');
    expect(
      suggestPermissionsForRoleDept({
        role: 'AGENT',
        department: 'Dispatch/Courier',
        industryType: 'retail_ecommerce',
      })
    ).toContain('crm.dispatch_orders');
  });
});
