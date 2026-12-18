import { afterEach, describe, expect, it, vi } from 'vitest';

const {
  getCurrentUserMock,
  orgFindUniqueMock,
  routingRuleFindManyMock,
  userFindManyMock,
  crmRecordFindManyMock,
  crmRecordFindUniqueMock,
  crmRecordUpdateMock,
  getOrgIndustryMock,
} = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
  orgFindUniqueMock: vi.fn(),
  routingRuleFindManyMock: vi.fn(),
  userFindManyMock: vi.fn(),
  crmRecordFindManyMock: vi.fn(),
  crmRecordFindUniqueMock: vi.fn(),
  crmRecordUpdateMock: vi.fn(),
  getOrgIndustryMock: vi.fn(),
}));

vi.mock('../src/lib/authorization', async () => {
  const actual = await vi.importActual<typeof import('../src/lib/authorization')>(
    '../src/lib/authorization'
  );
  return {
    ...actual,
    getCurrentUser: getCurrentUserMock,
  };
});

vi.mock('../src/lib/db', () => ({
  prisma: {
    organization: { findUnique: orgFindUniqueMock },
    departmentRoutingRule: { findMany: routingRuleFindManyMock },
    user: { findMany: userFindManyMock },
    crmRecord: {
      findMany: crmRecordFindManyMock,
      findUnique: crmRecordFindUniqueMock,
      update: crmRecordUpdateMock,
    },
  },
}));

vi.mock('../src/lib/calendar/googleCalendarService', () => ({
  getOrganizationIndustry: getOrgIndustryMock,
}));

import { GET, PATCH } from '../src/app/api/dashboard/priority-tasks/route';

describe('Priority Tasks RBAC & Forward to Dept', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  function setupCommonOrgMocks() {
    orgFindUniqueMock.mockResolvedValue({
      id: 'org-hosp',
      name: 'City Hospital',
      industryType: 'healthcare_hospitals',
      slaHours: 24,
    });
    getOrgIndustryMock.mockResolvedValue(null);
    routingRuleFindManyMock.mockResolvedValue([
      { departmentName: 'OPD/Appointments', pbxExtension: '101', priorityDefault: 'medium' },
      { departmentName: 'Lab/Reports', pbxExtension: '102', priorityDefault: 'high' },
    ]);
    userFindManyMock.mockResolvedValue([]);
  }

  it('isolates AGENT queries strictly to their own department and masks phone if view_phone_pii missing', async () => {
    setupCommonOrgMocks();
    getCurrentUserMock.mockResolvedValue({
      id: 'u-opd',
      organizationId: 'org-hosp',
      role: 'AGENT',
      department: 'OPD/Appointments',
      allowedPermissions: ['crm.opd_appointments', 'action.resolve_close'],
    });
    crmRecordFindManyMock.mockResolvedValue([
      {
        id: 'rec-opd-1',
        organizationId: 'org-hosp',
        title: 'OPD Booking',
        phone: '9851049147',
        stage: 'Booked',
        priority: 'high',
        assignedDept: 'OPD/Appointments',
        slaDueAt: new Date(Date.now() + 3600 * 1000),
        events: [],
        createdAt: new Date(),
      },
    ]);

    const res = await GET(new Request('http://localhost/api/dashboard/priority-tasks'));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(crmRecordFindManyMock.mock.calls[0][0].where.assignedDept).toBe('OPD/Appointments');
    expect(json.userScope.deptScoped).toBe(true);
    expect(json.userScope.canForward).toBe(false);
    expect(json.tasks[0].phone).toBe('985****47');
  });

  it('blocks scoped AGENT from forwarding another department record, allows Admin forward + event log', async () => {
    getCurrentUserMock.mockResolvedValue({
      id: 'u-opd',
      organizationId: 'org-hosp',
      role: 'AGENT',
      department: 'OPD/Appointments',
      allowedPermissions: ['crm.opd_appointments', 'action.forward_dept'],
    });
    crmRecordFindUniqueMock.mockResolvedValue({
      id: 'rec-lab-1',
      organizationId: 'org-hosp',
      assignedDept: 'Lab/Reports',
      stage: 'Booked',
      priority: 'high',
    });

    const deniedRes = await PATCH(
      new Request('http://localhost/api/dashboard/priority-tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recordId: 'rec-lab-1', action: 'forward', toDept: 'Billing' }),
      })
    );
    expect(deniedRes.status).toBe(403);

    // Now ORGANIZATION_ADMIN forwards it cleanly
    getCurrentUserMock.mockResolvedValue({
      id: 'u-admin',
      name: 'Hospital Admin',
      email: 'admin@hospital.com',
      organizationId: 'org-hosp',
      role: 'ORGANIZATION_ADMIN',
      department: null,
      allowedPermissions: [],
    });
    crmRecordUpdateMock.mockResolvedValue({
      id: 'rec-lab-1',
      assignedDept: 'Billing',
      events: [{ eventType: 'forwarded', fromDept: 'Lab/Reports', toDept: 'Billing' }],
    });

    const okRes = await PATCH(
      new Request('http://localhost/api/dashboard/priority-tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recordId: 'rec-lab-1', action: 'forward', toDept: 'Billing' }),
      })
    );
    const okJson = await okRes.json();
    expect(okRes.status).toBe(200);
    expect(okJson.record.assignedDept).toBe('Billing');
    expect(crmRecordUpdateMock.mock.calls[0][0].data.events.create).toMatchObject({
      eventType: 'forwarded',
      fromDept: 'Lab/Reports',
      toDept: 'Billing',
    });
  });
});
