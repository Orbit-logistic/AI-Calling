import { createRequire } from 'module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    aIEngineConfig: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
    organizationAiNode: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
  },
}));

vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('../src/lib/authorization', () => ({ requireSuperAdmin: vi.fn() }));

import { POST } from '../src/app/api/admin/organizations/[id]/ai-nodes/route';
import {
  inferBotProviderFromAssignedNodes,
  resolveSelectValueForAssignedNode,
} from '../src/lib/ai/presets';

const require = createRequire(import.meta.url);
const { resolveVoiceEngine, ENGINES } = require('../voice-engines/index.js');

const quietLogger = { log: () => {}, warn: () => {}, error: () => {} };
const decrypt = (v: string) => v.replace(/^enc\(|\)$/g, '');
const params = { params: Promise.resolve({ id: 'org-1' }) };

const post = (body: unknown) =>
  (POST as (r: Request, c: typeof params) => Promise<Response>)(
    new Request('http://localhost/api/admin/organizations/org-1/ai-nodes', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
    params
  );

const realtimeNode = {
  id: 'rt1',
  category: 'REALTIME',
  providerName: 'Nexus engine',
  baseUrl: 'nexus://realtime',
  modelId: 'default',
  voiceId: 'Puck',
  apiKey: 'enc(secret-key)',
  status: 'ACTIVE',
};

afterEach(() => {
  vi.clearAllMocks();
});

describe('Client Assignments: assigning a Nexus engine to a client', () => {
  it('binds the Nexus engine next to LLM/STT/TTS and replaces the old assignment', async () => {
    const nodes: Record<string, unknown> = {
      rt1: realtimeNode,
      llm1: { id: 'llm1', category: 'LLM', providerName: 'GPT', baseUrl: 'https://llm', modelId: 'm', apiKey: 'enc(l)' },
    };
    prismaMock.aIEngineConfig.findUnique.mockImplementation(async ({ where }) => nodes[where.id] ?? null);
    prismaMock.organizationAiNode.findMany.mockResolvedValue([]);
    prismaMock.organizationAiNode.createMany.mockResolvedValue({ count: 2 });

    const res = await post([{ nodeType: 'REALTIME', globalNodeId: 'rt1' }, { nodeType: 'LLM', globalNodeId: 'llm1' }]);

    expect(res.status).toBe(200);
    expect(prismaMock.organizationAiNode.deleteMany).toHaveBeenCalledWith({ where: { organizationId: 'org-1' } });
    const rows = prismaMock.organizationAiNode.createMany.mock.calls[0][0].data;
    expect(rows).toHaveLength(2);
    expect(rows.find((r: { nodeType: string }) => r.nodeType === 'REALTIME')).toMatchObject({
      organizationId: 'org-1',
      nodeName: 'Nexus engine',
      baseUrl: 'nexus://realtime',
      encryptedAuthToken: 'enc(secret-key)',
    });
  });

  it('refuses a Nexus engine node that has no API key and changes nothing', async () => {
    prismaMock.aIEngineConfig.findUnique.mockResolvedValue({ ...realtimeNode, apiKey: '' });

    const res = await post([{ nodeType: 'REALTIME', globalNodeId: 'rt1' }]);
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toMatch(/no API key/i);
    expect(prismaMock.organizationAiNode.deleteMany).not.toHaveBeenCalled();
    expect(prismaMock.organizationAiNode.createMany).not.toHaveBeenCalled();
  });

  it('keeps one engine per type (last one wins)', async () => {
    prismaMock.aIEngineConfig.findUnique.mockImplementation(async ({ where }) => ({
      ...realtimeNode,
      id: where.id,
      providerName: `Nexus ${where.id}`,
    }));
    prismaMock.organizationAiNode.findMany.mockResolvedValue([]);
    prismaMock.organizationAiNode.createMany.mockResolvedValue({ count: 1 });

    await post([
      { nodeType: 'REALTIME', globalNodeId: 'a' },
      { nodeType: 'REALTIME', globalNodeId: 'b' },
    ]);

    const rows = prismaMock.organizationAiNode.createMany.mock.calls[0][0].data;
    expect(rows).toHaveLength(1);
    expect(rows[0].nodeName).toBe('Nexus b');
  });
});

describe('Client Assignments: what the dropdowns show', () => {
  it('re-selects the right Nexus engine node even when all of them share one address', () => {
    const nodes = [
      { id: 'a', category: 'REALTIME', providerName: 'Nexus A', baseUrl: 'nexus://realtime', modelId: 'default' },
      { id: 'b', category: 'REALTIME', providerName: 'Nexus B', baseUrl: 'nexus://realtime', modelId: 'default' },
    ];
    expect(
      resolveSelectValueForAssignedNode(
        { nodeType: 'REALTIME', nodeName: 'Nexus B', baseUrl: 'nexus://realtime' },
        nodes
      )
    ).toBe('b');
  });

  it('suggests the Nexus engine BOT Provider for a client that has one assigned', () => {
    expect(
      inferBotProviderFromAssignedNodes([
        { nodeType: 'REALTIME', nodeName: 'Gemini Live', baseUrl: 'nexus://realtime' },
        { nodeType: 'LLM', nodeName: 'GPT', baseUrl: 'https://llm' },
      ])
    ).toBe('RAPIDX');
  });
});

describe('Client Assignments: the SIP gateway follows the assignment', () => {
  const trunk = { id: 't1', organizationId: 'org-1', botProvider: null };
  const assignment = { nodeName: 'Nexus engine', encryptedAuthToken: 'enc(old-key)', modelId: 'default' };

  it('runs a client with an assigned Nexus engine on it, using the live node key and voice', async () => {
    prismaMock.organizationAiNode.findFirst.mockResolvedValue(assignment);
    prismaMock.aIEngineConfig.findFirst.mockResolvedValue({ ...realtimeNode, apiKey: 'enc(new-key)' });

    const result = await resolveVoiceEngine({ prisma: prismaMock, trunk, decrypt, env: {}, logger: quietLogger });

    expect(result.engine).toBe(ENGINES.RAPIDX);
    expect(result.config).toMatchObject({ apiKey: 'new-key', voiceName: 'Puck' });
    expect(prismaMock.organizationAiNode.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-1', nodeType: 'REALTIME' } })
    );
    expect(prismaMock.aIEngineConfig.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ providerName: 'Nexus engine' }) })
    );
  });

  it('falls back to the key stored on the client assignment if the global node is gone', async () => {
    prismaMock.organizationAiNode.findFirst.mockResolvedValue(assignment);
    prismaMock.aIEngineConfig.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

    const result = await resolveVoiceEngine({ prisma: prismaMock, trunk, decrypt, env: {}, logger: quietLogger });

    expect(result.engine).toBe(ENGINES.RAPIDX);
    expect(result.config).toMatchObject({ apiKey: 'old-key' });
  });

  it('lets a trunk opt out with CASCADE even when the client has a Nexus engine', async () => {
    prismaMock.organizationAiNode.findFirst.mockResolvedValue(assignment);

    const result = await resolveVoiceEngine({
      prisma: prismaMock,
      trunk: { ...trunk, botProvider: 'CASCADE' },
      decrypt,
      env: {},
      logger: quietLogger,
    });

    expect(result.engine).toBe(ENGINES.CASCADE);
  });

  it('keeps clients without an assignment on the cascade pipeline', async () => {
    prismaMock.organizationAiNode.findFirst.mockResolvedValue(null);

    const result = await resolveVoiceEngine({ prisma: prismaMock, trunk, decrypt, env: {}, logger: quietLogger });

    expect(result.engine).toBe(ENGINES.CASCADE);
    expect(prismaMock.aIEngineConfig.findFirst).not.toHaveBeenCalled();
  });

  it('stays on cascade (never dead) if the assigned node has no readable key and no env key exists', async () => {
    prismaMock.organizationAiNode.findFirst.mockResolvedValue({ nodeName: 'Nexus engine', encryptedAuthToken: null });
    prismaMock.aIEngineConfig.findFirst.mockResolvedValue(null);

    const result = await resolveVoiceEngine({ prisma: prismaMock, trunk, decrypt, env: {}, logger: quietLogger });

    expect(result.engine).toBe(ENGINES.CASCADE);
  });
});
