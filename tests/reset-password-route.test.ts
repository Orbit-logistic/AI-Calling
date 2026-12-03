import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hashActivationCode } from '../src/lib/auth/activation-code';

const { prismaMock, updateUserByIdMock, createClientMock } = vi.hoisted(() => ({
  prismaMock: {
    passwordResetOtp: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
    },
    $queryRaw: vi.fn(),
  },
  updateUserByIdMock: vi.fn(),
  createClientMock: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({ createClient: createClientMock }));
vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));

import { POST } from '../src/app/api/auth/reset-password/route';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEXTAUTH_SECRET', '0123456789abcdef0123456789abcdef');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test-key');
  createClientMock.mockReturnValue({
    auth: { admin: { updateUserById: updateUserByIdMock } },
  });
  updateUserByIdMock.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
});

describe('/api/auth/reset-password', () => {
  it('verifies valid OTP and updates user password via Supabase Admin API', async () => {
    const codeHash = hashActivationCode('reset-1', '123456');
    prismaMock.passwordResetOtp.findFirst.mockResolvedValue({
      id: 'reset-1',
      email: 'client@example.com',
      userId: 'user-1',
      codeHash,
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
      usedAt: null,
    });
    prismaMock.passwordResetOtp.updateMany.mockResolvedValue({ count: 1 });

    const res = await POST(
      new Request('http://localhost/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          resetId: 'reset-1',
          email: 'client@example.com',
          code: '123456',
          password: 'NewPassword123',
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true });
    expect(updateUserByIdMock).toHaveBeenCalledWith('user-1', {
      password: 'NewPassword123',
      email_confirm: true,
    });
  });

  it('rejects wrong OTP and increments attempt count without updating password', async () => {
    const codeHash = hashActivationCode('reset-1', '123456');
    prismaMock.passwordResetOtp.findFirst.mockResolvedValue({
      id: 'reset-1',
      email: 'client@example.com',
      userId: 'user-1',
      codeHash,
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
      usedAt: null,
    });
    prismaMock.passwordResetOtp.updateMany.mockResolvedValue({ count: 1 });

    const res = await POST(
      new Request('http://localhost/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          resetId: 'reset-1',
          email: 'client@example.com',
          code: '999999',
          password: 'NewPassword123',
        }),
      }),
    );

    expect(res.status).toBe(400);
    expect(updateUserByIdMock).not.toHaveBeenCalled();
    expect(prismaMock.passwordResetOtp.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { attempts: { increment: 1 } },
      }),
    );
  });
});
