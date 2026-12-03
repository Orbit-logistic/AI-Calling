import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createClientMock, generateLinkMock, prismaMock, sendPasswordResetEmailMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  generateLinkMock: vi.fn(),
  prismaMock: { user: { findFirst: vi.fn() } },
  sendPasswordResetEmailMock: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({ createClient: createClientMock }));
vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('../src/lib/email', () => ({ sendPasswordResetEmail: sendPasswordResetEmailMock }));

import { POST } from '../src/app/api/auth/forgot-password/route';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test-key');
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://nexusaicall.com');
  prismaMock.user.findFirst.mockResolvedValue({ email: 'client@example.com' });
  generateLinkMock.mockResolvedValue({
    data: { properties: { action_link: 'https://project.supabase.co/auth/v1/verify?token=secret' } },
    error: null,
  });
  createClientMock.mockReturnValue({
    auth: { admin: { generateLink: generateLinkMock } },
  });
  sendPasswordResetEmailMock.mockResolvedValue(undefined);
});

describe('/api/auth/forgot-password', () => {
  it('sends a Supabase recovery link through the Nexus Gmail sender for a saved user', async () => {
    const response = await POST(
      new Request('http://localhost/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: 'CLIENT@example.com' }),
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true });
    expect(prismaMock.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: { equals: 'CLIENT@example.com', mode: 'insensitive' } },
      }),
    );
    expect(generateLinkMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'recovery',
        email: 'client@example.com',
        options: { redirectTo: 'https://nexusaicall.com/update-password' },
      }),
    );
    expect(sendPasswordResetEmailMock).toHaveBeenCalledWith({
      to: 'client@example.com',
      actionUrl: 'https://project.supabase.co/auth/v1/verify?token=secret',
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
    expect(generateLinkMock).not.toHaveBeenCalled();
    expect(sendPasswordResetEmailMock).not.toHaveBeenCalled();
  });
});
