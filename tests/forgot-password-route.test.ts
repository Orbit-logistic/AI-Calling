import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, sendPasswordResetEmailMock } = vi.hoisted(() => ({
  prismaMock: {
    user: { findFirst: vi.fn() },
    passwordResetOtp: {
      updateMany: vi.fn(),
      create: vi.fn(),
    },
  },
  sendPasswordResetEmailMock: vi.fn(),
}));

vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('../src/lib/email', () => ({
  createPasswordResetUrl: ({ id, email }: { id: string; email: string }) =>
    `https://nexusaicall.com/reset-password?id=${encodeURIComponent(id)}&email=${encodeURIComponent(email)}`,
  sendPasswordResetEmail: sendPasswordResetEmailMock,
}));

import { POST } from '../src/app/api/auth/forgot-password/route';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEXTAUTH_SECRET', '0123456789abcdef0123456789abcdef');
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://nexusaicall.com');
  prismaMock.user.findFirst.mockResolvedValue({ id: 'user-1', email: 'client@example.com' });
  prismaMock.passwordResetOtp.updateMany.mockResolvedValue({ count: 0 });
  prismaMock.passwordResetOtp.create.mockResolvedValue({ id: 'reset-1' });
  sendPasswordResetEmailMock.mockResolvedValue(undefined);
});

describe('/api/auth/forgot-password', () => {
  it('generates a 6-digit OTP and sends the Nexus reset-password link via Gmail', async () => {
    const response = await POST(
      new Request('http://localhost/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: 'CLIENT@example.com' }),
      }),
    );

    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json).toMatchObject({ success: true, email: 'client@example.com' });
    expect(typeof json.resetId).toBe('string');

    expect(prismaMock.passwordResetOtp.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'client@example.com',
          userId: 'user-1',
          codeHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        }),
      }),
    );

    expect(sendPasswordResetEmailMock).toHaveBeenCalledWith({
      to: 'client@example.com',
      actionUrl: expect.stringContaining('https://nexusaicall.com/reset-password?id='),
      code: expect.stringMatching(/^[0-9]{6}$/),
    });
  });

  it('rejects email addresses not in the application database without sending mail', async () => {
    prismaMock.user.findFirst.mockResolvedValue(null);

    const response = await POST(
      new Request('http://localhost/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: 'unknown@example.com' }),
      }),
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: 'This email address is not registered.' });
    expect(prismaMock.passwordResetOtp.create).not.toHaveBeenCalled();
    expect(sendPasswordResetEmailMock).not.toHaveBeenCalled();
  });
});
