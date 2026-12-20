import { afterEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, requireSuperAdminMock, encryptMock, decryptMock, pingTaskAiMock, applyEntitlementMock } =
  vi.hoisted(() => ({
    prismaMock: {
      organization: { findUnique: vi.fn(), create: vi.fn() },
      organizationBalance: { create: vi.fn() },
      package: { findFirst: vi.fn() },
      packageAssignment: { create: vi.fn() },
      user: { upsert: vi.fn() },
      $executeRawUnsafe: vi.fn(),
      $queryRawUnsafe: vi.fn(),
      aIEngineConfig: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), count: vi.fn() },
      organizationAiNode: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        deleteMany: vi.fn(),
        create: vi.fn(),
        createMany: vi.fn(),
      },
    },
    requireSuperAdminMock: vi.fn(),
    encryptMock: vi.fn((s: string) => `enc(${s})`),
    decryptMock: vi.fn((s: string) => s.replace(/^enc\(|\)$/g, '')),
    pingTaskAiMock: vi.fn(),
    applyEntitlementMock: vi.fn(),
  }));

vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('../src/lib/authorization', async () => {
  const actual = await vi.importActual<typeof import('../src/lib/authorization')>('../src/lib/authorization');
  return {
    ...actual,
    requireSuperAdmin: requireSuperAdminMock,
    withAuth: (fn: (req: Request) => Promise<Response>) => fn,
  };
});
vi.mock('../src/lib/encryption', () => ({
  encryptSecret: encryptMock,
  decryptSecret: decryptMock,
}));
vi.mock('../src/lib/ai/task-ai', async () => {
  const actual = await vi.importActual<typeof import('../src/lib/ai/task-ai')>('../src/lib/ai/task-ai');
  return {
    ...actual,
    pingTaskAi: pingTaskAiMock,
  };
});
vi.mock('../src/lib/billing/entitlements', () => ({
  applyEntitlementUnlock: applyEntitlementMock,
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      signUp: async () => ({ data: { user: { id: 'user-1' } }, error: null }),
    },
  }),
}));

import { GET, PUT, DELETE } from '../src/app/api/admin/organizations/[id]/task-ai/route';
import { POST as createOrgPost } from '../src/app/api/admin/organizations/create/route';
import { POST as testEnginePost } from '../src/app/api/admin/ai-engines/test/route';
import { POST as orgAiNodesPost } from '../src/app/api/admin/organizations/[id]/ai-nodes/route';

const ctx = { params: Promise.resolve({ id: 'org-1' }) };

afterEach(() => {
  vi.clearAllMocks();
});

describe('Organization Task AI route (/api/admin/organizations/[id]/task-ai)', () => {
  it('saves a custom TASK_AI node without touching REALTIME or cascade voice nodes', async () => {
    requireSuperAdminMock.mockResolvedValue({ id: 'sa-1', role: 'SUPER_ADMIN' });
    prismaMock.organization.findUnique.mockResolvedValue({ id: 'org-1' });
    prismaMock.organizationAiNode.findFirst.mockResolvedValue(null);
    prismaMock.organizationAiNode.create.mockResolvedValue({
      id: 'node-task-1',
      organizationId: 'org-1',
      nodeType: 'TASK_AI',
      nodeName: 'FreeAI Desk',
      baseUrl: 'https://www.freeai.com/api/v1',
      modelId: 'auto/chat:free',
      headersJson: { 'x-nexus-protocol': 'OPENAI_COMPATIBLE' },
      encryptedAuthToken: 'enc(secret-task-key)',
    });

    const req = new Request('http://localhost/api/admin/organizations/org-1/task-ai', {
      method: 'PUT',
      body: JSON.stringify({
        mode: 'custom',
        nodeName: 'FreeAI Desk',
        baseUrl: 'https://www.freeai.com/api/v1',
        modelId: 'auto/chat:free',
        apiKey: 'secret-task-key',
        protocol: 'OPENAI_COMPATIBLE',
      }),
    });

    const res = await PUT(req, ctx);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.node).toMatchObject({
      nodeType: 'TASK_AI',
      nodeName: 'FreeAI Desk',
      hasApiKey: true,
    });
    expect(JSON.stringify(body)).not.toContain('secret-task-key');
    expect(prismaMock.organizationAiNode.deleteMany).toHaveBeenCalledWith({
      where: { organizationId: 'org-1', nodeType: 'TASK_AI' },
    });
  });

  it('preserves existing encryptedAuthToken when keepExistingKey is true and apiKey is blank', async () => {
    requireSuperAdminMock.mockResolvedValue({ id: 'sa-1', role: 'SUPER_ADMIN' });
    prismaMock.organization.findUnique.mockResolvedValue({ id: 'org-1' });
    prismaMock.organizationAiNode.findFirst.mockResolvedValue({
      id: 'old-task',
      encryptedAuthToken: 'enc(existing-client-key)',
    });
    prismaMock.organizationAiNode.create.mockImplementation(async ({ data }) => ({
      id: 'new-task',
      ...data,
    }));

    const req = new Request('http://localhost/api/admin/organizations/org-1/task-ai', {
      method: 'PUT',
      body: JSON.stringify({
        mode: 'custom',
        nodeName: 'Claude Client',
        baseUrl: 'https://api.anthropic.com/v1',
        modelId: 'claude-3-5-sonnet-latest',
        keepExistingKey: true,
        protocol: 'ANTHROPIC',
      }),
    });

    const res = await PUT(req, ctx);
    expect(res.status).toBe(200);
    expect(prismaMock.organizationAiNode.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          encryptedAuthToken: 'enc(existing-client-key)',
          headersJson: { 'x-nexus-protocol': 'ANTHROPIC' },
        }),
      })
    );
  });

  it('rejects invalid custom Base URL before deleting anything', async () => {
    requireSuperAdminMock.mockResolvedValue({ id: 'sa-1', role: 'SUPER_ADMIN' });
    prismaMock.organization.findUnique.mockResolvedValue({ id: 'org-1' });

    const req = new Request('http://localhost/api/admin/organizations/org-1/task-ai', {
      method: 'PUT',
      body: JSON.stringify({
        mode: 'custom',
        baseUrl: 'not-a-valid-url',
      }),
    });

    const res = await PUT(req, ctx);
    expect(res.status).toBe(400);
    expect(prismaMock.organizationAiNode.deleteMany).not.toHaveBeenCalled();
  });

  it('supports preset mode with client-specific key override and creates global node if absent', async () => {
    requireSuperAdminMock.mockResolvedValue({ id: 'sa-1', role: 'SUPER_ADMIN' });
    prismaMock.organization.findUnique.mockResolvedValue({ id: 'org-1' });
    prismaMock.organizationAiNode.findFirst.mockResolvedValue(null);
    prismaMock.aIEngineConfig.findFirst.mockResolvedValue(null);
    prismaMock.aIEngineConfig.count.mockResolvedValue(0);
    prismaMock.aIEngineConfig.create.mockResolvedValue({
      id: 'global-claude',
      providerName: 'Anthropic Claude Task AI',
      category: 'TASK_AI',
      baseUrl: 'https://api.anthropic.com/v1',
      modelId: 'claude-3-5-sonnet-latest',
      apiKey: '',
    });
    prismaMock.organizationAiNode.create.mockImplementation(async ({ data }) => ({
      id: 'org-task-2',
      ...data,
    }));

    const req = new Request('http://localhost/api/admin/organizations/org-1/task-ai', {
      method: 'PUT',
      body: JSON.stringify({
        mode: 'preset',
        presetKey: 'task_claude',
        apiKey: 'sk-ant-client-123',
      }),
    });

    const res = await PUT(req, ctx);
    expect(res.status).toBe(200);
    expect(prismaMock.aIEngineConfig.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          category: 'TASK_AI',
          authType: 'API_KEY_HEADER',
          authHeaderName: 'x-api-key',
          isDefault: true,
        }),
      })
    );
    expect(prismaMock.organizationAiNode.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          nodeType: 'TASK_AI',
          encryptedAuthToken: 'enc(sk-ant-client-123)',
          headersJson: { 'x-nexus-protocol': 'ANTHROPIC' },
        }),
      })
    );
  });

  it('clears ONLY TASK_AI on global_default or DELETE', async () => {
    requireSuperAdminMock.mockResolvedValue({ id: 'sa-1', role: 'SUPER_ADMIN' });
    prismaMock.organization.findUnique.mockResolvedValue({ id: 'org-1' });
    prismaMock.organizationAiNode.findFirst.mockResolvedValue({ id: 't1', encryptedAuthToken: 'enc(x)' });
    prismaMock.organizationAiNode.deleteMany.mockResolvedValue({ count: 1 });

    const resPut = await PUT(
      new Request('http://localhost/api/admin/organizations/org-1/task-ai', {
        method: 'PUT',
        body: JSON.stringify({ mode: 'global_default' }),
      }),
      ctx
    );
    expect(resPut.status).toBe(200);
    expect(prismaMock.organizationAiNode.deleteMany).toHaveBeenCalledWith({
      where: { organizationId: 'org-1', nodeType: 'TASK_AI' },
    });

    const resDel = await DELETE(
      new Request('http://localhost/api/admin/organizations/org-1/task-ai', { method: 'DELETE' }),
      ctx
    );
    expect(resDel.status).toBe(200);
    expect(prismaMock.organizationAiNode.deleteMany).toHaveBeenLastCalledWith({
      where: { organizationId: 'org-1', nodeType: 'TASK_AI' },
    });
  });

  it('masks encryptedAuthToken on GET', async () => {
    requireSuperAdminMock.mockResolvedValue({ id: 'sa-1', role: 'SUPER_ADMIN' });
    prismaMock.organizationAiNode.findFirst.mockResolvedValue({
      id: 'org-task-1',
      organizationId: 'org-1',
      nodeType: 'TASK_AI',
      nodeName: 'FreeAI',
      baseUrl: 'https://www.freeai.com/api/v1',
      modelId: 'auto/chat:free',
      headersJson: { 'x-nexus-protocol': 'OPENAI_COMPATIBLE' },
      encryptedAuthToken: 'enc(super-secret)',
    });
    prismaMock.aIEngineConfig.findFirst.mockResolvedValue(null);

    const res = await GET(new Request('http://localhost'), ctx);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.taskNode.hasApiKey).toBe(true);
    expect(JSON.stringify(body)).not.toContain('super-secret');
  });
});

describe('Organization creation with Task AI & server-side orgNodeId testing', () => {
  it('validates custom Task AI URL before creating the organization', async () => {
    requireSuperAdminMock.mockResolvedValue({ id: 'sa-1', role: 'SUPER_ADMIN' });

    const req = new Request('http://localhost/api/admin/organizations/create', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Bad Org',
        adminEmail: 'bad@example.com',
        adminPassword: 'Password123!',
        taskAi: { mode: 'custom', baseUrl: 'ftp://invalid-protocol' },
      }),
    });

    const res = await createOrgPost(req);
    expect(res.status).toBe(400);
    expect(prismaMock.organization.create).not.toHaveBeenCalled();
  });

  it('creates an organization and attaches its TASK_AI node when provided', async () => {
    requireSuperAdminMock.mockResolvedValue({ id: 'sa-1', role: 'SUPER_ADMIN' });
    prismaMock.organization.create.mockResolvedValue({ id: 'org-new' });
    prismaMock.package.findFirst.mockResolvedValue(null);
    prismaMock.$queryRawUnsafe.mockResolvedValue([{ id: 'user-1' }]);
    prismaMock.organizationAiNode.findFirst.mockResolvedValue(null);
    prismaMock.organizationAiNode.create.mockResolvedValue({
      id: 'task-new',
      organizationId: 'org-new',
      nodeType: 'TASK_AI',
      nodeName: 'Client Groq',
      baseUrl: 'https://api.groq.com/openai/v1',
      modelId: 'llama-3.3-70b-versatile',
      headersJson: { 'x-nexus-protocol': 'OPENAI_COMPATIBLE' },
      encryptedAuthToken: 'enc(groq-key)',
    });

    const req = new Request('http://localhost/api/admin/organizations/create', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Acme College',
        adminEmail: 'admin@acme.edu',
        adminPassword: 'Password123!',
        initialMinutes: 100,
        taskAi: {
          mode: 'custom',
          nodeName: 'Client Groq',
          baseUrl: 'https://api.groq.com/openai/v1',
          modelId: 'llama-3.3-70b-versatile',
          apiKey: 'groq-key',
          protocol: 'OPENAI_COMPATIBLE',
        },
      }),
    });

    const res = await createOrgPost(req);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body).toEqual({ success: true, organizationId: 'org-new' });
    expect(prismaMock.organizationAiNode.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: 'org-new',
          nodeType: 'TASK_AI',
          encryptedAuthToken: 'enc(groq-key)',
        }),
      })
    );
  });

  it('tests a saved org TASK_AI node via orgNodeId without exposing its API key to the client', async () => {
    requireSuperAdminMock.mockResolvedValue({ id: 'sa-1', role: 'SUPER_ADMIN' });
    prismaMock.organizationAiNode.findUnique.mockResolvedValue({
      id: 'org-node-1',
      nodeType: 'TASK_AI',
      baseUrl: 'https://api.anthropic.com/v1',
      modelId: 'claude-3-5-sonnet-latest',
      headersJson: { 'x-nexus-protocol': 'ANTHROPIC' },
      encryptedAuthToken: 'enc(saved-anthropic-key)',
    });
    pingTaskAiMock.mockResolvedValue({
      ok: true,
      text: 'OK',
      model: 'claude-3-5-sonnet-latest',
      protocol: 'ANTHROPIC',
      provider: 'Anthropic',
      latencyMs: 120,
    });

    const res = await testEnginePost(
      new Request('http://localhost/api/admin/ai-engines/test', {
        method: 'POST',
        body: JSON.stringify({ orgNodeId: 'org-node-1', category: 'TASK_AI' }),
      })
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(pingTaskAiMock).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: 'https://api.anthropic.com/v1',
        apiKey: 'saved-anthropic-key',
        protocol: 'ANTHROPIC',
      })
    );
  });

  it('rejects missing globalNodeId on org creation before creating any organization row', async () => {
    requireSuperAdminMock.mockResolvedValue({ id: 'sa-1', role: 'SUPER_ADMIN' });
    prismaMock.aIEngineConfig.findUnique.mockResolvedValue(null);

    const res = await createOrgPost(
      new Request('http://localhost/api/admin/organizations/create', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Orphan Guard Org',
          adminEmail: 'orphan@example.com',
          adminPassword: 'Password123!',
          taskAi: { mode: 'global_node', globalNodeId: 'missing-global-node' },
        }),
      })
    );

    expect(res.status).toBe(404);
    expect(prismaMock.organization.create).not.toHaveBeenCalled();
  });

  it('preserves TASK_AI protocol headers and keepExistingKey on /api/admin/organizations/[id]/ai-nodes', async () => {
    requireSuperAdminMock.mockResolvedValue({ id: 'sa-1', role: 'SUPER_ADMIN' });
    prismaMock.organizationAiNode.findMany
      .mockResolvedValueOnce([{ nodeType: 'TASK_AI', encryptedAuthToken: 'enc(client-secret-key)' }])
      .mockResolvedValueOnce([]);
    prismaMock.aIEngineConfig.findUnique.mockResolvedValue({
      id: 'g-claude',
      category: 'TASK_AI',
      providerName: 'Anthropic Claude Task AI',
      baseUrl: 'https://api.anthropic.com/v1',
      modelId: 'claude-3-5-sonnet-latest',
      customHeadersJson: JSON.stringify({ 'x-nexus-protocol': 'ANTHROPIC' }),
      apiKey: '',
    });
    prismaMock.organizationAiNode.createMany.mockResolvedValue({ count: 1 });

    const res = await orgAiNodesPost(
      new Request('http://localhost/api/admin/organizations/org-1/ai-nodes', {
        method: 'POST',
        body: JSON.stringify([
          { nodeType: 'TASK_AI', globalNodeId: 'g-claude', keepExistingKey: true },
        ]),
      }),
      ctx
    );

    expect(res.status).toBe(200);
    expect(prismaMock.organizationAiNode.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          nodeType: 'TASK_AI',
          encryptedAuthToken: 'enc(client-secret-key)',
          headersJson: { 'x-nexus-protocol': 'ANTHROPIC' },
        }),
      ],
    });
  });
});
