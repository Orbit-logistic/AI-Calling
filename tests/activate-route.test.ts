import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '@prisma/client';

const { createUserMock, createClientMock, prismaMock } = vi.hoisted(() => ({
  createUserMock: vi.fn(),
  createClientMock: vi.fn(),
  prismaMock: {
    pendingRegistration: { findUnique: vi.fn(), update: vi.fn() },
    organization: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
    user: { findUnique: vi.fn(), upsert: vi.fn() },
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
  },
}));

vi.mock('@supabase/supabase-js', () => ({ createClient: createClientMock }));
vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));

import { POST } from '../src/app/api/auth/activate/route';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test-key');
  createClientMock.mockReturnValue({
    auth: { admin: { createUser: createUserMock, updateUserById: vi.fn() } },
  });
  prismaMock.pendingRegistration.findUnique.mockResolvedValue({
    id: 'pending-1',
    firstName: 'Shreedhar',
    lastName: 'Baral',
    email: 'shreedhar@example.com',
    phone: '',
    companyName: 'Nexus Test Org',
    jobTitle: 'Director',
    department: null,
    status: 'APPROVED',
    organizationId: null,
    assignedRole: Role.ORGANIZATION_ADMIN,
    allowedModules: [],
    restrictModules: false,
    activationCodeVerifiedAt: new Date(),
  });
  prismaMock.organization.findFirst.mockResolvedValue({ id: 'org-1', name: 'Nexus Test Org' });
  createUserMock.mockResolvedValue({
    data: { user: { id: '11111111-1111-4111-8111-111111111111' } },
    error: null,
  });
  prismaMock.user.upsert.mockResolvedValue({});
  prismaMock.$executeRaw.mockResolvedValue(1);
  prismaMock.pendingRegistration.update.mockResolvedValue({});
});

describe('/api/auth/activate', () => {
  it('stores password in Supabase Auth and activates user after OTP verification', async () => {
    const res = await POST(
      new Request('http://localhost/api/auth/activate', {
        method: 'POST',
        body: JSON.stringify({
          pendingId: 'pending-1',
          email: 'shreedhar@example.com',
          password: 'SecurePassword123',
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true });
    expect(createUserMock).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'shreedhar@example.com',
        password: 'SecurePassword123',
        email_confirm: true,
      }),
    );
    expect(prismaMock.user.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: 'shreedhar@example.com' },
        create: expect.objectContaining({
          id: '11111111-1111-4111-8111-111111111111',
          organizationId: 'org-1',
          role: Role.ORGANIZATION_ADMIN,
        }),
      }),
    );
  });

  it('auto-provisions missing Organization for approved signup instead of failing with Organization not found', async () => {
    prismaMock.pendingRegistration.findUnique.mockResolvedValue({
      id: 'pending-roshan',
      firstName: 'Roshan',
      lastName: 'siwakoti',
      email: 'roshansiwakoti39@gmail.com',
      phone: '9862237606',
      companyName: 'changunarayan Municipality',
      jobTitle: 'it officer',
      department: null,
      status: 'APPROVED',
      organizationId: null,
      invitedById: null,
      assignedRole: Role.ORGANIZATION_ADMIN,
      allowedModules: [],
      restrictModules: false,
      activationCodeVerifiedAt: new Date(),
    });
    prismaMock.organization.findFirst.mockResolvedValue(null);
    prismaMock.organization.create.mockResolvedValue({
      id: 'org-created-1',
      name: 'changunarayan Municipality',
    });

    const res = await POST(
      new Request('http://localhost/api/auth/activate', {
        method: 'POST',
        body: JSON.stringify({
          pendingId: 'pending-roshan',
          email: 'roshansiwakoti39@gmail.com',
          password: 'SecurePassword123',
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true });
    expect(prismaMock.organization.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: 'changunarayan Municipality',
        isActive: true,
      }),
    });
    expect(prismaMock.user.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          organizationId: 'org-created-1',
          role: Role.ORGANIZATION_ADMIN,
        }),
      }),
    );
  });
});
