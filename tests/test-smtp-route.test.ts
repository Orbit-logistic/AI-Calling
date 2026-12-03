import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireSuperAdminMock, verifyMock, sendTestEmailMock, prismaMock } = vi.hoisted(() => ({
  requireSuperAdminMock: vi.fn(),
  verifyMock: vi.fn(),
  sendTestEmailMock: vi.fn(),
  prismaMock: {
    user: { findFirst: vi.fn() },
    pendingRegistration: { findFirst: vi.fn() },
  },
}));

vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('../src/lib/authorization', () => ({
  AuthorizationError: class AuthorizationError extends Error {},
  requireSuperAdmin: requireSuperAdminMock,
}));
vi.mock('../src/lib/email', () => ({
  createSmtpTransporter: vi.fn(() => ({ transporter: { verify: verifyMock } })),
  sendTestEmail: sendTestEmailMock,
}));

import { GET, POST } from '../src/app/api/admin/test-smtp/route';

beforeEach(() => {
  vi.resetAllMocks();
  requireSuperAdminMock.mockResolvedValue(undefined);
  verifyMock.mockResolvedValue(true);
  prismaMock.user.findFirst.mockResolvedValue(null);
  prismaMock.pendingRegistration.findFirst.mockResolvedValue(null);
  sendTestEmailMock.mockResolvedValue(undefined);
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
      error: 'Gmail rejected the SMTP login. Update the server SMTP_PASS with a valid Google App Password for nexusaicall@gmail.com.',
      code: 'EAUTH',
    });
  });

  it('sends a test email only to a saved user address', async () => {
    prismaMock.user.findFirst.mockResolvedValue({ email: 'Saved.User@example.com' });
    const response = await POST(
      new Request('http://localhost/api/admin/test-smtp', {
        method: 'POST',
        body: JSON.stringify({ email: 'saved.user@example.com' }),
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true });
    expect(sendTestEmailMock).toHaveBeenCalledWith('Saved.User@example.com');
    expect(prismaMock.pendingRegistration.findFirst).not.toHaveBeenCalled();
  });

  it('rejects a test email address that is not stored in the database', async () => {
    const response = await POST(
      new Request('http://localhost/api/admin/test-smtp', {
        method: 'POST',
        body: JSON.stringify({ email: 'unknown@example.com' }),
      }),
    );

    expect(response.status).toBe(404);
    expect(sendTestEmailMock).not.toHaveBeenCalled();
  });

  it('allows a saved registration address when it is not an active user yet', async () => {
    prismaMock.pendingRegistration.findFirst.mockResolvedValue({ email: 'applicant@example.com' });
    const response = await POST(
      new Request('http://localhost/api/admin/test-smtp', {
        method: 'POST',
        body: JSON.stringify({ email: 'applicant@example.com' }),
      }),
    );

    expect(response.status).toBe(200);
    expect(sendTestEmailMock).toHaveBeenCalledWith('applicant@example.com');
  });
});
