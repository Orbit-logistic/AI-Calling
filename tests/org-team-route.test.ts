import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '@prisma/client';

const { getCurrentUserMock, prismaMock, sendColleagueInviteEmailMock } = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
  prismaMock: {
    user: { findFirst: vi.fn(), findMany: vi.fn() },
    organization: { findUnique: vi.fn() },
    pendingRegistration: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  },
  sendColleagueInviteEmailMock: vi.fn(),
}));

vi.mock('../src/lib/authorization', () => ({
  AuthorizationError: class extends Error {},
  getCurrentUser: getCurrentUserMock,
}));
vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('../src/lib/billing/entitlements', () => ({
  NEXUS_MODULES: [
    { slug: 'customer_crm', label: 'Customer 360° CRM' },
    { slug: 'office_extensions', label: 'Smart Office Extensions' },
  ],
  getOrganizationEntitlements: vi.fn().mockResolvedValue({
    strictLock: true,
    unlockedModules: ['customer_crm', 'office_extensions'],
  }),
}));
vi.mock('../src/lib/email', () => ({
  createActivationUrl: (id: string) => `https://nexusaicall.com/activate/${id}`,
  sendColleagueInviteEmail: sendColleagueInviteEmailMock,
}));

import { POST } from '../src/app/api/org/team/route';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEXTAUTH_SECRET', '0123456789abcdef0123456789abcdef');
  getCurrentUserMock.mockResolvedValue({
    id: 'admin-1',
    role: Role.ORGANIZATION_ADMIN,
    organizationId: 'org-1',
  });
  prismaMock.user.findFirst.mockResolvedValue(null);
  prismaMock.organization.findUnique.mockResolvedValue({ id: 'org-1', name: 'Everest School' });
  prismaMock.pendingRegistration.findFirst.mockResolvedValue(null);
  prismaMock.pendingRegistration.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
    ...data,
  }));
  sendColleagueInviteEmailMock.mockResolvedValue(undefined);
});

describe('/api/org/team', () => {
  it('allows an Organization Admin to invite a colleague with OTP and module access', async () => {
    const res = await POST(
      new Request('http://localhost/api/org/team', {
        method: 'POST',
        body: JSON.stringify({
          firstName: 'Ram',
          lastName: 'Thapa',
          email: 'ram@everestschool.edu.np',
          jobTitle: 'Accountant',
          department: 'Accounts',
          role: 'AGENT',
          restrictModules: true,
          allowedModules: ['customer_crm'],
        }),
      }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({ success: true, emailSent: true });
    expect(prismaMock.pendingRegistration.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'ram@everestschool.edu.np',
          organizationId: 'org-1',
          assignedRole: Role.AGENT,
          jobTitle: 'Accountant',
          restrictModules: true,
          allowedModules: ['customer_crm'],
          status: 'APPROVED',
        }),
      }),
    );
    expect(sendColleagueInviteEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'ram@everestschool.edu.np',
        organizationName: 'Everest School',
        jobTitle: 'Accountant',
        code: expect.stringMatching(/^[0-9]{6}$/),
      }),
    );
  });

  it('rejects non-admin organization members from adding colleagues', async () => {
    getCurrentUserMock.mockResolvedValue({
      id: 'agent-1',
      role: Role.AGENT,
      organizationId: 'org-1',
    });

    const res = await POST(
      new Request('http://localhost/api/org/team', {
        method: 'POST',
        body: JSON.stringify({ firstName: 'A', lastName: 'B', email: 'a@b.com', jobTitle: 'Staff' }),
      }),
    );

    expect(res.status).toBe(403);
    expect(prismaMock.pendingRegistration.create).not.toHaveBeenCalled();
  });
});
