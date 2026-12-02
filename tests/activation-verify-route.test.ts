import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    pendingRegistration: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
  },
}));

vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));

import { POST } from '../src/app/api/auth/activate/verify/route';
import { createActivationCode } from '../src/lib/auth/activation-code';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEXTAUTH_SECRET', 'a sufficiently long test secret value');
});

describe('/api/auth/activate/verify', () => {
  it('verifies a valid code and records the verification time', async () => {
    const pendingId = 'registration-1';
    const activation = createActivationCode(pendingId);
    prismaMock.pendingRegistration.findUnique.mockResolvedValue({
      status: 'APPROVED',
      activationCodeHash: activation.hash,
      activationCodeExpiresAt: activation.expiresAt,
      activationCodeAttempts: 0,
    });
    prismaMock.pendingRegistration.updateMany.mockResolvedValue({ count: 1 });

    const response = await POST(
      new Request('http://localhost/api/auth/activate/verify', {
        method: 'POST',
        body: JSON.stringify({ pendingId, code: activation.code }),
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    expect(prismaMock.pendingRegistration.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          activationCodeHash: null,
          activationCodeExpiresAt: null,
          activationCodeAttempts: 0,
          activationCodeVerifiedAt: expect.any(Date),
        }),
      }),
    );
  });

  it('increments attempts for an incorrect code', async () => {
    const pendingId = 'registration-1';
    const activation = createActivationCode(pendingId);
    prismaMock.pendingRegistration.findUnique.mockResolvedValue({
      status: 'APPROVED',
      activationCodeHash: activation.hash,
      activationCodeExpiresAt: activation.expiresAt,
      activationCodeAttempts: 0,
    });
    prismaMock.pendingRegistration.updateMany.mockResolvedValue({ count: 1 });

    const response = await POST(
      new Request('http://localhost/api/auth/activate/verify', {
        method: 'POST',
        body: JSON.stringify({ pendingId, code: '000000' === activation.code ? '000001' : '000000' }),
      }),
    );

    expect(response.status).toBe(400);
    expect(prismaMock.pendingRegistration.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { activationCodeAttempts: { increment: 1 } },
      }),
    );
  });

  it('rejects expired codes without updating verification state', async () => {
    prismaMock.pendingRegistration.findUnique.mockResolvedValue({
      status: 'APPROVED',
      activationCodeHash: 'a'.repeat(64),
      activationCodeExpiresAt: new Date(Date.now() - 1000),
      activationCodeAttempts: 0,
    });

    const response = await POST(
      new Request('http://localhost/api/auth/activate/verify', {
        method: 'POST',
        body: JSON.stringify({ pendingId: 'registration-1', code: '123456' }),
      }),
    );

    expect(response.status).toBe(400);
    expect(prismaMock.pendingRegistration.updateMany).not.toHaveBeenCalled();
  });
});
