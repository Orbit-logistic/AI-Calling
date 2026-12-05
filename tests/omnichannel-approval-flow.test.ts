import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  prismaMock,
  requireOrganizationMemberMock,
  requireSuperAdminMock,
  encryptSecretMock,
  MockAuthorizationError,
} = vi.hoisted(() => {
  class MockAuthorizationError extends Error {
    constructor(message = 'Forbidden') {
      super(message);
      this.name = 'AuthorizationError';
    }
  }

  return {
    prismaMock: {
      omnichannelIntegration: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      organization: {
        findUnique: vi.fn(),
      },
    },
    requireOrganizationMemberMock: vi.fn(),
    requireSuperAdminMock: vi.fn(),
    encryptSecretMock: vi.fn(),
    MockAuthorizationError,
  };
});

vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('../src/lib/authorization', () => ({
  AuthorizationError: MockAuthorizationError,
  requireOrganizationMember: requireOrganizationMemberMock,
  requireSuperAdmin: requireSuperAdminMock,
}));
vi.mock('../src/lib/encryption', () => ({ encryptSecret: encryptSecretMock }));

import { POST as approvePost } from '../src/app/api/admin/omnichannel/save/route';
import { POST as configurePost } from '../src/app/api/org/omnichannel/configure/route';
import { GET as statusGet } from '../src/app/api/org/omnichannel/status/route';

const request = (url: string, body: unknown) =>
  new Request(url, { method: 'POST', body: JSON.stringify(body) });

beforeEach(() => {
  vi.resetAllMocks();
  requireOrganizationMemberMock.mockResolvedValue({
    organizationId: 'org-1',
    user: { id: 'user-1', email: 'owner@example.com' },
  });
  requireSuperAdminMock.mockResolvedValue(undefined);
});

describe('Omnichannel approval and configuration', () => {
  it('lets a Super Admin approve a pending request without setting credentials', async () => {
    prismaMock.omnichannelIntegration.findUnique.mockResolvedValue({
      id: 'integration-1',
      status: 'PENDING',
    });

    const response = await approvePost(
      request('http://localhost/api/admin/omnichannel/save', {
        organizationId: 'org-1',
        provider: 'WHATSAPP',
      }),
    );

    expect(response.status).toBe(200);
    expect(prismaMock.omnichannelIntegration.update).toHaveBeenCalledWith({
      where: { id: 'integration-1' },
      data: { credentials: {}, isActive: false, status: 'APPROVED' },
    });
  });

  it('rejects approval when the caller is not a Super Admin', async () => {
    requireSuperAdminMock.mockRejectedValue(new MockAuthorizationError());

    const response = await approvePost(
      request('http://localhost/api/admin/omnichannel/save', {
        organizationId: 'org-1',
        provider: 'WHATSAPP',
      }),
    );

    expect(response.status).toBe(403);
    expect(prismaMock.omnichannelIntegration.update).not.toHaveBeenCalled();
  });

  it('does not configure an integration before Super Admin approval', async () => {
    prismaMock.omnichannelIntegration.findUnique.mockResolvedValue({
      id: 'integration-1',
      status: 'PENDING',
    });

    const response = await configurePost(
      request('http://localhost/api/org/omnichannel/configure', {
        provider: 'WHATSAPP',
        credentials: {
          phone_number_id: 'phone-1',
          access_token: 'access-secret',
          webhook_secret: 'verify-secret',
        },
      }),
    );

    expect(response.status).toBe(403);
    expect(encryptSecretMock).not.toHaveBeenCalled();
    expect(prismaMock.omnichannelIntegration.update).not.toHaveBeenCalled();
  });

  it('encrypts credentials before saving an approved integration', async () => {
    const credentials = {
      phone_number_id: 'phone-1',
      access_token: 'access-secret',
      webhook_secret: 'verify-secret',
    };
    prismaMock.omnichannelIntegration.findUnique.mockResolvedValue({
      id: 'integration-1',
      status: 'APPROVED',
    });
    encryptSecretMock.mockReturnValue('encrypted-credentials');

    const response = await configurePost(
      request('http://localhost/api/org/omnichannel/configure', {
        provider: 'WHATSAPP',
        credentials,
      }),
    );

    expect(response.status).toBe(200);
    expect(encryptSecretMock).toHaveBeenCalledWith(JSON.stringify(credentials));
    expect(prismaMock.omnichannelIntegration.update).toHaveBeenCalledWith({
      where: { id: 'integration-1' },
      data: {
        credentials: { encrypted: 'encrypted-credentials' },
        isActive: true,
        status: 'ACTIVE',
      },
    });
  });

  it('returns integration status without credential contents', async () => {
    prismaMock.organization.findUnique.mockResolvedValue({ commerceMinutes: 0 });
    prismaMock.omnichannelIntegration.findMany.mockResolvedValue([
      { provider: 'WHATSAPP', isActive: true, status: 'ACTIVE' },
    ]);

    const response = await statusGet();
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.integrations).toEqual([
      { provider: 'WHATSAPP', isActive: true, status: 'ACTIVE', isConfigured: true },
    ]);
    expect(JSON.stringify(result)).not.toContain('credentials');
    expect(prismaMock.omnichannelIntegration.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ select: { provider: true, isActive: true, status: true } }),
    );
  });

  it('treats pending channels as approved in status when Super Admin unlocked omnichannel for the org', async () => {
    prismaMock.organization.findUnique.mockResolvedValue({
      commerceMinutes: 0,
      isOmnichannelActive: true,
    });
    prismaMock.omnichannelIntegration.findMany.mockResolvedValue([
      { provider: 'WHATSAPP', isActive: false, status: 'PENDING' },
    ]);

    const response = await statusGet();
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.isOmnichannelUnlocked).toBe(true);
    expect(result.integrations).toEqual([
      { provider: 'WHATSAPP', isActive: false, status: 'APPROVED', isConfigured: false },
    ]);
  });

  it('allows configuring a channel directly when Super Admin unlocked omnichannel for the org', async () => {
    const credentials = {
      phone_number_id: 'phone-1',
      access_token: 'access-secret',
      webhook_secret: 'verify-secret',
    };
    prismaMock.omnichannelIntegration.findUnique.mockResolvedValue(null);
    prismaMock.organization.findUnique.mockResolvedValue({ isOmnichannelActive: true });
    encryptSecretMock.mockReturnValue('encrypted-credentials');

    const response = await configurePost(
      request('http://localhost/api/org/omnichannel/configure', {
        provider: 'WHATSAPP',
        credentials,
      }),
    );

    expect(response.status).toBe(200);
    expect(prismaMock.omnichannelIntegration.create).toHaveBeenCalledWith({
      data: {
        organizationId: 'org-1',
        provider: 'WHATSAPP',
        credentials: { encrypted: 'encrypted-credentials' },
        isActive: true,
        status: 'ACTIVE',
      },
    });
  });
});
