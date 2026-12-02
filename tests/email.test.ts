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

import { sendActivationCodeEmail } from '../src/lib/email';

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
    ).rejects.toThrow('SMTP_FROM must match SMTP_USER');
    expect(createTransportMock).not.toHaveBeenCalled();
  });
});
