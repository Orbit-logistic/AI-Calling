import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, requireSuperAdminMock, verifyMock, createTransportMock } = vi.hoisted(() => ({
  prismaMock: {
    systemSmtpConfig: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
  },
  requireSuperAdminMock: vi.fn(),
  verifyMock: vi.fn(),
  createTransportMock: vi.fn(),
}));

vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('../src/lib/authorization', () => ({
  AuthorizationError: class AuthorizationError extends Error {},
  requireSuperAdmin: requireSuperAdminMock,
}));
vi.mock('nodemailer', () => ({
  default: { createTransport: createTransportMock },
}));

import { DELETE, GET, PUT } from '../src/app/api/admin/smtp-config/route';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('ENCRYPTION_KEY', '0123456789abcdef0123456789abcdef');
  requireSuperAdminMock.mockResolvedValue({ id: 'super-1', role: 'SUPER_ADMIN' });
  verifyMock.mockResolvedValue(true);
  createTransportMock.mockReturnValue({ verify: verifyMock });
});

describe('/api/admin/smtp-config', () => {
  it('returns database config without leaking encryptedPass', async () => {
    prismaMock.systemSmtpConfig.findUnique.mockResolvedValue({
      id: 'default',
      host: 'smtp.gmail.com',
      port: 587,
      user: 'nexusaicall@gmail.com',
      fromEmail: 'nexusaicall@gmail.com',
      encryptedPass: 'iv:tag:secret',
      isActive: true,
      updatedAt: new Date('2026-12-18T10:00:00Z'),
    });

    const res = await GET();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.config).toMatchObject({
      source: 'database',
      host: 'smtp.gmail.com',
      port: 587,
      user: 'nexusaicall@gmail.com',
      hasPassword: true,
    });
    expect(JSON.stringify(body)).not.toContain('iv:tag:secret');
  });

  it('encrypts password, saves SMTP config, and verifies transport', async () => {
    prismaMock.systemSmtpConfig.findUnique.mockResolvedValue(null);
    prismaMock.systemSmtpConfig.upsert.mockResolvedValue({
      id: 'default',
      host: 'smtp.gmail.com',
      port: 587,
      user: 'nexusaicall@gmail.com',
      fromEmail: 'nexusaicall@gmail.com',
      encryptedPass: 'encrypted',
      isActive: true,
      updatedAt: new Date('2026-12-18T10:05:00Z'),
    });

    const res = await PUT(
      new Request('http://localhost/api/admin/smtp-config', {
        method: 'PUT',
        body: JSON.stringify({
          host: 'smtp.gmail.com',
          port: 587,
          user: 'nexusaicall@gmail.com',
          fromEmail: 'nexusaicall@gmail.com',
          password: 'abcd efgh ijkl mnop',
        }),
      })
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toMatchObject({ success: true, verified: true });
    expect(prismaMock.systemSmtpConfig.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          host: 'smtp.gmail.com',
          port: 587,
          user: 'nexusaicall@gmail.com',
          encryptedPass: expect.stringMatching(/^[0-9a-f]+:[0-9a-f]+:[0-9a-f]+$/),
        }),
      })
    );
    expect(verifyMock).toHaveBeenCalled();
  });

  it('rejects invalid hostnames with 400', async () => {
    const res = await PUT(
      new Request('http://localhost/api/admin/smtp-config', {
        method: 'PUT',
        body: JSON.stringify({
          host: 'https://bad host/path',
          port: 587,
          user: 'nexusaicall@gmail.com',
          password: 'secret-password',
        }),
      })
    );
    expect(res.status).toBe(400);
    expect(prismaMock.systemSmtpConfig.upsert).not.toHaveBeenCalled();
  });

  it('resets DB SMTP config back to .env on DELETE', async () => {
    prismaMock.systemSmtpConfig.deleteMany.mockResolvedValue({ count: 1 });
    const res = await DELETE();
    expect(res.status).toBe(200);
    expect(prismaMock.systemSmtpConfig.deleteMany).toHaveBeenCalledWith({ where: { id: 'default' } });
  });
});
