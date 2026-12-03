import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { createTransportMock, transporterMock } = vi.hoisted(() => ({
  createTransportMock: vi.fn(),
  transporterMock: {
    sendMail: vi.fn(),
  },
}));

vi.mock('nodemailer', () => ({
  default: { createTransport: createTransportMock },
}));

import {
  createActivationUrl,
  sendActivationCodeEmail,
  sendColleagueInviteEmail,
  sendPasswordResetEmail,
  sendTestEmail,
} from '../src/lib/email';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('SMTP_HOST', 'smtp.gmail.com');
  vi.stubEnv('SMTP_PORT', '587');
  vi.stubEnv('SMTP_USER', 'nexusaicall@gmail.com');
  vi.stubEnv('SMTP_PASS', 'test-app-password');
  vi.stubEnv('SMTP_FROM', '');
  createTransportMock.mockReturnValue(transporterMock);
  transporterMock.sendMail.mockResolvedValue({ accepted: ['client@example.com'] });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('activation code email', () => {
  it('sends the code from the configured Nexus Gmail account', async () => {
    await sendActivationCodeEmail({
      to: 'client@example.com',
      firstName: 'Test',
      code: '042615',
      activationUrl: 'https://nexusaicall.com/activate/registration-1',
    });

    expect(createTransportMock).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.gmail.com',
        port: 587,
        secure: false,
        auth: { user: 'nexusaicall@gmail.com', pass: 'test-app-password' },
      }),
    );
    expect(transporterMock.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: '"Nexus AI" <nexusaicall@gmail.com>',
        to: 'client@example.com',
        text: expect.stringContaining('042615'),
        html: expect.stringContaining('042615'),
      }),
    );
  });

  it('rejects a Gmail sender that does not match the SMTP account', async () => {
    vi.stubEnv('SMTP_USER', 'another-account@gmail.com');

    await expect(
      sendActivationCodeEmail({
        to: 'client@example.com',
        firstName: 'Test',
        code: '042615',
        activationUrl: 'https://nexusaicall.com/activate/registration-1',
      }),
    ).rejects.toThrow('SMTP_USER must be nexusaicall@gmail.com');
    expect(createTransportMock).not.toHaveBeenCalled();
  });

  it('sends the test email from the Nexus Gmail account', async () => {
    await sendTestEmail('client@example.com');

    expect(transporterMock.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: '"Nexus AI" <nexusaicall@gmail.com>',
        to: 'client@example.com',
        subject: 'Nexus AI Gmail SMTP test',
      }),
    );
  });

  it('sends the supplied password reset link and OTP from the Nexus Gmail account', async () => {
    await sendPasswordResetEmail({
      to: 'client@example.com',
      actionUrl: 'https://nexusaicall.com/reset-password?id=r1&email=client%40example.com',
      code: '739204',
    });

    expect(transporterMock.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: '"Nexus AI" <nexusaicall@gmail.com>',
        to: 'client@example.com',
        subject: 'Your Nexus AI password reset OTP',
        text: expect.stringContaining('739204'),
        html: expect.stringContaining('https://nexusaicall.com/reset-password'),
      }),
    );
  });

  it('sends a colleague OTP invitation email with organization and designation details', async () => {
    transporterMock.sendMail.mockResolvedValueOnce({ accepted: ['staff@example.com'] });
    await sendColleagueInviteEmail({
      to: 'staff@example.com',
      firstName: 'Sita',
      organizationName: 'Himalayan Hotel',
      jobTitle: 'Receptionist',
      role: 'AGENT',
      code: '123456',
      activationUrl: 'https://nexusaicall.com/activate/invite-1',
    });

    expect(transporterMock.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: '"Nexus AI" <nexusaicall@gmail.com>',
        to: 'staff@example.com',
        subject: "You're invited to join Himalayan Hotel on Nexus AI",
        text: expect.stringContaining('123456'),
        html: expect.stringContaining('Receptionist'),
      }),
    );
  });

  it('normalizes raw server IP HTTP URLs to HTTPS nexusaicall.com links', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'http://103.118.182.114:3000');
    expect(createActivationUrl('abc-123')).toBe('https://nexusaicall.com/activate/abc-123');
  });
});
