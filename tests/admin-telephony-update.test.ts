import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  prismaMock,
  requireSuperAdminMock,
  encryptSecretMock,
  checkTrunkConnectivityMock,
  notifySipGatewayRegisterMock,
} = vi.hoisted(() => ({
  prismaMock: {
    organizationSipTrunk: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    organizationAiNode: {
      findMany: vi.fn(),
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
    aIEngineConfig: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
    },
  },
  requireSuperAdminMock: vi.fn(),
  encryptSecretMock: vi.fn((value: string) => `encrypted:${value}`),
  checkTrunkConnectivityMock: vi.fn(),
  notifySipGatewayRegisterMock: vi.fn(),
}));

vi.mock('@/lib/db', () => ({ prisma: prismaMock }));
vi.mock('@/lib/authorization', () => ({
  requireSuperAdmin: requireSuperAdminMock,
  withAuth: (handler: unknown) => handler,
}));
vi.mock('@/lib/encryption', () => ({ encryptSecret: encryptSecretMock }));
vi.mock('@/lib/telephony/sip-probe', () => ({
  checkTrunkConnectivity: checkTrunkConnectivityMock,
  notifySipGatewayRegister: notifySipGatewayRegisterMock,
}));
vi.mock('next/server', () => ({
  NextResponse: {
    json: (body: unknown, init?: ResponseInit) =>
      new Response(JSON.stringify(body), {
        ...init,
        headers: { 'Content-Type': 'application/json' },
      }),
  },
}));

import { PUT, PATCH } from '../src/app/api/admin/providers/telephony/route';

const existingTrunk = {
  id: 'trunk-1',
  organizationId: 'org-1',
  providerLabel: 'Office SIP',
  botProvider: 'CUSTOM',
  aiEngineNodeId: null,
  sttNodeId: null,
  ttsNodeId: null,
  inboundExtension: null,
  audioCodec: 'PCMU',
  maxConcurrentCalls: 10,
  techPrefix: '45454',
  status: 'ACTIVE',
  peerMonitoring: false,
  connectionMode: 'SIP_REGISTER_MODE',
  encryptedCredentialsJson: 'encrypted-google-credentials',
  encryptedPassword: 'encrypted-sip-password',
  host: 'sip.example.com',
  port: 5060,
  username: 'office',
  didsJson: '[]',
};

function updateRequest(data: Record<string, unknown>) {
  return new Request('http://localhost/api/admin/providers/telephony', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

describe('admin SIP trunk update', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireSuperAdminMock.mockResolvedValue({ id: 'admin-1' });
    prismaMock.organizationSipTrunk.findUnique.mockResolvedValue(existingTrunk);
    prismaMock.organizationSipTrunk.update.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({ ...existingTrunk, ...data })
    );
    prismaMock.organizationAiNode.findMany.mockResolvedValue([]);
    prismaMock.aIEngineConfig.findMany.mockResolvedValue([]);
  });

  it('keeps existing secrets when editing without replacements and omits them from the response', async () => {
    const response = await PUT(updateRequest({
      id: existingTrunk.id,
      organizationId: existingTrunk.organizationId,
      providerLabel: existingTrunk.providerLabel,
      botProvider: existingTrunk.botProvider,
      host: existingTrunk.host,
      port: String(existingTrunk.port),
      username: existingTrunk.username,
      password: '',
      googleCredentialsJson: '',
      connectionMode: existingTrunk.connectionMode,
      didNumbers: '',
    }));

    expect(response.status).toBe(200);
    expect(prismaMock.organizationSipTrunk.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          encryptedPassword: existingTrunk.encryptedPassword,
          encryptedCredentialsJson: existingTrunk.encryptedCredentialsJson,
        }),
      })
    );
    expect(encryptSecretMock).not.toHaveBeenCalled();

    const body = await response.json();
    expect(body.trunk).toMatchObject({ id: existingTrunk.id, hasPassword: true, hasCredentials: true });
    expect(body.trunk).not.toHaveProperty('encryptedPassword');
    expect(body.trunk).not.toHaveProperty('encryptedCredentialsJson');
  });

  it('requires a password when enabling SIP registration without a saved password', async () => {
    prismaMock.organizationSipTrunk.findUnique.mockResolvedValue({
      ...existingTrunk,
      encryptedPassword: null,
    });

    const response = await PUT(updateRequest({
      id: existingTrunk.id,
      organizationId: existingTrunk.organizationId,
      username: existingTrunk.username,
      password: '',
      connectionMode: 'SIP_REGISTER_MODE',
    }));

    expect(response.status).toBe(400);
    expect(prismaMock.organizationSipTrunk.update).not.toHaveBeenCalled();
  });

  it('toggles SIP trunk connection status via PATCH and checks PABX connectivity when connecting', async () => {
    checkTrunkConnectivityMock.mockResolvedValue({
      success: true,
      gatewayOnline: true,
      sipReachable: true,
      message: 'SIP OPTIONS OK',
    });

    const connectRes = await PATCH(
      new Request('http://localhost/api/admin/providers/telephony', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: existingTrunk.id, connect: true }),
      })
    );
    expect(connectRes.status).toBe(200);
    expect(prismaMock.organizationSipTrunk.update).toHaveBeenCalledWith({
      where: { id: existingTrunk.id },
      data: { status: 'ACTIVE' },
    });
    expect(notifySipGatewayRegisterMock).toHaveBeenCalled();
    expect(checkTrunkConnectivityMock).toHaveBeenCalledWith(existingTrunk.host, existingTrunk.port);

    const disconnectRes = await PATCH(
      new Request('http://localhost/api/admin/providers/telephony', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: existingTrunk.id, connect: false }),
      })
    );
    expect(disconnectRes.status).toBe(200);
    expect(prismaMock.organizationSipTrunk.update).toHaveBeenCalledWith({
      where: { id: existingTrunk.id },
      data: { status: 'INACTIVE' },
    });
  });
});
