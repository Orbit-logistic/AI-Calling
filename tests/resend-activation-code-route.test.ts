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

import { POST } from '../src/app/api/admin/new-users/resend-activation-code/route';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEXTAUTH_SECRET', 'a sufficiently long test secret value');
  requireSuperAdminMock.mockResolvedValue(undefined);
  prismaMock.pendingRegistration.findUnique.mockResolvedValue({
    id: 'registration-1',
    firstName: 'Test',
    email: 'client@example.com',
    status: 'APPROVED',
  });
  prismaMock.pendingRegistration.updateMany.mockResolvedValue({ count: 1 });
  sendActivationCodeEmailMock.mockResolvedValue(undefined);
});

describe('/api/admin/new-users/resend-activation-code', () => {
  it('rotates and emails a new activation code for an approved registration', async () => {
    const response = await POST(
      new Request('http://localhost/api/admin/new-users/resend-activation-code', {
        method: 'POST',
        body: JSON.stringify({ id: 'registration-1' }),
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true });
    expect(prismaMock.pendingRegistration.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'registration-1', status: 'APPROVED' },
        data: expect.objectContaining({
          activationCodeHash: expect.any(String),
          activationCodeExpiresAt: expect.any(Date),
          activationCodeAttempts: 0,
          activationCodeVerifiedAt: null,
        }),
      }),
    );
    expect(sendActivationCodeEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'client@example.com',
        firstName: 'Test',
        code: expect.stringMatching(/^[0-9]{6}$/),
      }),
    );
  });

  it('does not send a code to a registration that is not approved', async () => {
    prismaMock.pendingRegistration.findUnique.mockResolvedValue({
      id: 'registration-1',
      firstName: 'Test',
      email: 'client@example.com',
      status: 'PENDING',
    });

    const response = await POST(
      new Request('http://localhost/api/admin/new-users/resend-activation-code', {
        method: 'POST',
        body: JSON.stringify({ id: 'registration-1' }),
      }),
    );

    expect(response.status).toBe(404);
    expect(sendActivationCodeEmailMock).not.toHaveBeenCalled();
  });
});
