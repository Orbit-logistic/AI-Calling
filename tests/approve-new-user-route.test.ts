import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  prismaMock,
  requireSuperAdminMock,
  sendActivationCodeEmailMock,
} = vi.hoisted(() => ({
  prismaMock: {
    pendingRegistration: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    organization: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    featureConfiguration: {
      upsert: vi.fn(),
      updateMany: vi.fn(),
    },
    webhookEvent: {
      create: vi.fn(),
    },
  },
  requireSuperAdminMock: vi.fn(),
  sendActivationCodeEmailMock: vi.fn(),
}));

vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('../src/lib/authorization', () => ({
  AuthorizationError: class AuthorizationError extends Error {},
  requireSuperAdmin: requireSuperAdminMock,
}));
vi.mock('../src/lib/email', () => ({
  createActivationUrl: vi.fn(() => 'https://nexusaicall.com/activate/registration-1'),
  sendActivationCodeEmail: sendActivationCodeEmailMock,
}));

import { POST } from '../src/app/api/admin/new-users/approve/route';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEXTAUTH_SECRET', 'a sufficiently long test secret value');
  requireSuperAdminMock.mockResolvedValue(undefined);
  prismaMock.pendingRegistration.findUnique.mockResolvedValue({
    id: 'registration-1',
    firstName: 'Test',
    lastName: 'Client',
    email: 'client@example.com',
    companyName: 'Client Co',
    status: 'PENDING',
    pbxProfile: null,
  });
  prismaMock.pendingRegistration.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.organization.findFirst.mockResolvedValue(null);
  prismaMock.organization.create.mockResolvedValue({ id: 'organization-1' });
  prismaMock.featureConfiguration.upsert.mockResolvedValue({});
  prismaMock.featureConfiguration.updateMany.mockResolvedValue({ count: 0 });
  prismaMock.webhookEvent.create.mockResolvedValue({});
  sendActivationCodeEmailMock.mockResolvedValue(undefined);
});

describe('/api/admin/new-users/approve', () => {
  const request = () =>
    new Request('http://localhost/api/admin/new-users/approve', {
      method: 'POST',
      body: JSON.stringify({
        id: 'registration-1',
        companyName: 'Client Co',
        initialMinutes: '0',
      }),
    });

  it('sends an activation code after approving the registration', async () => {
    const response = await POST(request());
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result).toMatchObject({ success: true, emailSent: true });
    expect(sendActivationCodeEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'client@example.com',
        firstName: 'Test',
        code: expect.stringMatching(/^[0-9]{6}$/),
      }),
    );
  });

  it('reports an email failure without claiming the code was sent', async () => {
    sendActivationCodeEmailMock.mockRejectedValue(new Error('SMTP authentication failed'));

    const response = await POST(request());
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result).toMatchObject({ success: true, emailSent: false });
    expect(result.message).toContain('could not be sent');
  });

  it('does not provision an organization twice for an already-approved registration', async () => {
    prismaMock.pendingRegistration.findUnique.mockResolvedValue({
      id: 'registration-1',
      firstName: 'Test',
      lastName: 'Client',
      email: 'client@example.com',
      companyName: 'Client Co',
      status: 'APPROVED',
      pbxProfile: null,
    });

    const response = await POST(request());

    expect(response.status).toBe(409);
    expect(prismaMock.organization.create).not.toHaveBeenCalled();
    expect(sendActivationCodeEmailMock).not.toHaveBeenCalled();
  });

  it('keeps all modules strict-locked and marks requested plan as PENDING until Super Admin approves', async () => {
    prismaMock.pendingRegistration.findUnique.mockResolvedValue({
      id: 'registration-2',
      firstName: 'Krishana',
      lastName: 'Thapa',
      email: 'krishana@example.com',
      companyName: 'New Hospital',
      status: 'PENDING',
      pbxProfile: 'Phone AI Business Receptionist (+ Web)',
    });

    const response = await POST(
      new Request('http://localhost/api/admin/new-users/approve', {
        method: 'POST',
        body: JSON.stringify({
          id: 'registration-2',
          companyName: 'New Hospital',
          isOmnichannelActive: false,
          isCommerceActive: false,
          initialMinutes: '0',
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(prismaMock.webhookEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: 'BILLING_PLAN_REQUEST',
          status: 'PENDING',
        }),
      }),
    );
    expect(prismaMock.featureConfiguration.upsert).toHaveBeenCalledTimes(1);
    expect(prismaMock.featureConfiguration.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          featureKey: 'CALL_TAGGING',
          configData: { strictLock: true },
        }),
      }),
    );
  });
});
