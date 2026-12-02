import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireSuperAdminMock, verifyMock } = vi.hoisted(() => ({
  requireSuperAdminMock: vi.fn(),
  verifyMock: vi.fn(),
}));

vi.mock('../src/lib/authorization', () => ({
  AuthorizationError: class AuthorizationError extends Error {},
  requireSuperAdmin: requireSuperAdminMock,
}));
vi.mock('../src/lib/email', () => ({
  createSmtpTransporter: vi.fn(() => ({ transporter: { verify: verifyMock } })),
}));

import { GET } from '../src/app/api/admin/test-smtp/route';

beforeEach(() => {
  vi.resetAllMocks();
  requireSuperAdminMock.mockResolvedValue(undefined);
  verifyMock.mockResolvedValue(true);
});

describe('/api/admin/test-smtp', () => {
  it('verifies the configured SMTP connection', async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
  });

  it('returns a safe error code when SMTP verification fails', async () => {
    verifyMock.mockRejectedValue(Object.assign(new Error('Sensitive server detail'), { code: 'EAUTH' }));

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: 'SMTP verification failed. Check the email configuration and server network access.',
      code: 'EAUTH',
    });
  });
});
