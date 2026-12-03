import { EventEmitter } from 'events';
import { createRequire } from 'module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, encryptSecretMock, decryptSecretMock } = vi.hoisted(() => ({
  prismaMock: {
    aIEngineConfig: {
      count: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    organizationAiNode: { updateMany: vi.fn() },
    organizationSipTrunk: { updateMany: vi.fn() },
    $transaction: vi.fn(),
  },
  encryptSecretMock: vi.fn((v: string) => `enc(${v})`),
  decryptSecretMock: vi.fn((v: string) => v.replace(/^enc\(|\)$/g, '')),
}));

vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('../src/lib/authorization', () => ({
  requireSuperAdmin: vi.fn(),
  withAuth: (handler: unknown) => handler,
}));
vi.mock('../src/lib/encryption', () => ({ encryptSecret: encryptSecretMock, decryptSecret: decryptSecretMock }));
vi.mock('../voice-engines/rapidx/connection-test', () => ({
  testRealtimeConnection: vi.fn(async () => ({ ok: true, stage: 'done', message: 'Working.', connectMs: 10 })),
}));

import { POST } from '../src/app/api/admin/ai-engines/route';
import { PATCH } from '../src/app/api/admin/ai-engines/[id]/route';
import { POST as TEST_REALTIME } from '../src/app/api/admin/ai-engines/[id]/test-realtime/route';
import { testRealtimeConnection as realtimeTestMock } from '../voice-engines/rapidx/connection-test';
import { AI_ENGINE_PRESETS } from '../src/lib/ai/presets';
import { REALTIME_ENGINE_LABEL } from '../src/lib/ai/voice-engine';

const require = createRequire(import.meta.url);
const { testRealtimeConnection } = require('../voice-engines/rapidx/connection-test.js');
const { loadRealtimeNodeConfig, resolveVoiceEngine, selectVoiceEngine, ENGINES } = require('../voice-engines/index.js');
const { createRapidXSession } = require('../voice-engines/rapidx/engine.js');

const quietLogger = { log: () => {}, warn: () => {}, error: () => {} };

afterEach(() => {
  vi.clearAllMocks();
});

describe('Nexus engine global node: create', () => {
  it('stores the key encrypted, fixes the internal endpoint and makes the first node the default', async () => {
    prismaMock.aIEngineConfig.count.mockResolvedValue(0);
    prismaMock.aIEngineConfig.create.mockImplementation(async ({ data }) => ({ id: 'n1', ...data }));

    const res = await (POST as (r: Request) => Promise<Response>)(
      new Request('http://localhost/api/admin/ai-engines', {
        method: 'POST',
        body: JSON.stringify({ providerName: 'Nexus engine', category: 'REALTIME', apiKey: 'secret-key', voiceId: 'Puck' }),
      })
    );
    expect(res.status).toBe(200);
    const saved = prismaMock.aIEngineConfig.create.mock.calls[0][0].data;
    expect(saved).toMatchObject({
      category: 'REALTIME',
      baseUrl: 'nexus://realtime',
      voiceId: 'Puck',
      apiKey: 'enc(secret-key)',
      isDefault: true,
    });
    const body = await res.json();
    expect(body.apiKey).toBe('********');
    expect(JSON.stringify(body)).not.toContain('secret-key');
  });

  it('rejects a Nexus engine node without a key', async () => {
    const res = await (POST as (r: Request) => Promise<Response>)(
      new Request('http://localhost/api/admin/ai-engines', {
        method: 'POST',
        body: JSON.stringify({ providerName: 'Nexus engine', category: 'REALTIME', apiKey: '  ' }),
      })
    );
    expect(res.status).toBe(400);
    expect(prismaMock.aIEngineConfig.create).not.toHaveBeenCalled();
  });

  it('leaves LLM/STT/TTS creation unchanged', async () => {
    prismaMock.aIEngineConfig.create.mockImplementation(async ({ data }) => ({ id: 'n2', ...data }));
    await (POST as (r: Request) => Promise<Response>)(
      new Request('http://localhost/api/admin/ai-engines', {
        method: 'POST',
        body: JSON.stringify({ providerName: 'OpenAI', category: 'LLM', baseUrl: 'https://api.openai.com/v1', apiKey: 'k' }),
      })
    );
    const saved = prismaMock.aIEngineConfig.create.mock.calls[0][0].data;
    expect(saved).toMatchObject({ category: 'LLM', baseUrl: 'https://api.openai.com/v1' });
    expect(prismaMock.aIEngineConfig.count).not.toHaveBeenCalled();
  });
});

describe('Nexus engine global node: edit', () => {
  it('updates voice without a URL and keeps the saved key when the key field is blank', async () => {
    const node = { id: 'n1', category: 'REALTIME', providerName: 'Nexus engine', baseUrl: 'nexus://realtime', modelId: 'default', apiKey: 'enc(old)', isDefault: true };
    prismaMock.aIEngineConfig.findUnique.mockResolvedValue(node);
    prismaMock.aIEngineConfig.update.mockImplementation(async ({ data }) => ({ ...node, ...data }));
    prismaMock.$transaction.mockImplementation(async (cb) => cb(prismaMock));

    const res = await PATCH(
      new Request('http://localhost/api/admin/ai-engines/n1', {
        method: 'PATCH',
        body: JSON.stringify({ providerName: 'Nexus engine', category: 'REALTIME', voiceId: 'Charon', apiKey: '' }),
      }),
      { params: Promise.resolve({ id: 'n1' }) }
    );
    expect(res.status).toBe(200);
    const data = prismaMock.aIEngineConfig.update.mock.calls[0][0].data;
    expect(data.voiceId).toBe('Charon');
    expect(data.apiKey).toBeUndefined();
    expect(data.baseUrl).toBe('nexus://realtime');
  });
});

describe('Nexus engine global node: test button route', () => {
  it('decrypts the saved key, runs the connection test and never returns the key', async () => {
    prismaMock.aIEngineConfig.findUnique.mockResolvedValue({
      id: 'n1', category: 'REALTIME', apiKey: 'enc(live-key)', modelId: 'default', voiceId: 'Kore',
    });
    const res = await (TEST_REALTIME as unknown as (r: Request, c: unknown) => Promise<Response>)(
      new Request('http://localhost/api/admin/ai-engines/n1/test-realtime', { method: 'POST' }),
      { params: Promise.resolve({ id: 'n1' }) }
    );
    expect(decryptSecretMock).toHaveBeenCalledWith('enc(live-key)');
    expect(realtimeTestMock).toHaveBeenCalledWith({ apiKey: 'live-key', model: 'default', voiceName: 'Kore' });
    const text = await res.text();
    expect(text).not.toContain('live-key');
    expect(JSON.parse(text).ok).toBe(true);
  });

  it('404s for an unknown node and 400s for a non-Nexus node', async () => {
    const call = (id: string) =>
      (TEST_REALTIME as unknown as (r: Request, c: unknown) => Promise<Response>)(
        new Request('http://localhost/x', { method: 'POST' }),
        { params: Promise.resolve({ id }) }
      );
    prismaMock.aIEngineConfig.findUnique.mockResolvedValueOnce(null);
    expect((await call('nope')).status).toBe(404);
    prismaMock.aIEngineConfig.findUnique.mockResolvedValueOnce({ id: 'x', category: 'LLM' });
    expect((await call('x')).status).toBe(400);
  });
});

describe('Nexus engine preset', () => {
  it('is the first option and shows only the product label', () => {
    const preset = AI_ENGINE_PRESETS[0];
    expect(preset.category).toBe('REALTIME');
    expect(JSON.stringify(preset)).not.toMatch(/gemini|google/i);
    expect(JSON.stringify(preset)).toContain(REALTIME_ENGINE_LABEL);
  });
});

class StubWS extends EventEmitter {
  static script: (ws: StubWS) => void = () => {};
  readyState = 0;
  url: string;
  constructor(url: string) {
    super();
    this.url = url;
    setImmediate(() => {
      this.readyState = 1;
      this.emit('open');
      StubWS.script(this);
    });
  }
  send(raw: string) {
    this.sent.push(JSON.parse(raw));
  }
  sent: Record<string, unknown>[] = [];
  close(code = 1000, reason = '') {
    this.readyState = 3;
    this.emit('close', code, Buffer.from(reason));
  }
  server(msg: unknown) {
    this.emit('message', Buffer.from(JSON.stringify(msg)));
  }
}

describe('Nexus engine connection test', () => {
  const pcmB64 = Buffer.from(new Int16Array(2400).fill(500).buffer).toString('base64');

  it('reports success with latency and speech length', async () => {
    StubWS.script = (ws) => {
      ws.server({ setupComplete: {} });
      ws.server({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcmB64 } }] } } });
      ws.server({ serverContent: { turnComplete: true } });
    };
    const result = await testRealtimeConnection({ apiKey: 'k', WebSocketImpl: StubWS, timeoutMs: 2000 });
    expect(result.ok).toBe(true);
    expect(result.audioSeconds).toBeCloseTo(0.1, 1);
    expect(result.message).toMatch(/Working/);
  });

  it('fails clearly without a key', async () => {
    const result = await testRealtimeConnection({ apiKey: '' });
    expect(result).toMatchObject({ ok: false, stage: 'config' });
  });

  it('surfaces the close reason (e.g. billing) and never leaks the key', async () => {
    StubWS.script = (ws) => ws.close(1011, 'prepayment credits are depleted key=SECRETKEY');
    const result = await testRealtimeConnection({ apiKey: 'SECRETKEY', WebSocketImpl: StubWS, timeoutMs: 2000 });
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/prepayment credits are depleted/);
    expect(JSON.stringify(result)).not.toContain('SECRETKEY');
  });

  it('times out when the service never answers', async () => {
    StubWS.script = () => {};
    const result = await testRealtimeConnection({ apiKey: 'k', WebSocketImpl: StubWS, timeoutMs: 80 });
    expect(result).toMatchObject({ ok: false, stage: 'timeout' });
  });
});

describe('Nexus engine node settings reach the gateway', () => {
  const prismaFor = (node: Record<string, unknown> | null) => ({
    aIEngineConfig: { findFirst: vi.fn().mockResolvedValue(node) },
  });
  const decrypt = (v: string) => v.replace(/^enc\(|\)$/g, '');
  const node = { id: 'n1', providerName: 'Nexus engine', apiKey: 'enc(db-key)', modelId: 'default', voiceId: 'Fenrir' };

  it('uses the node key and voice, and ignores the placeholder model', async () => {
    const cfg = await loadRealtimeNodeConfig({ prisma: prismaFor(node), trunk: {}, decrypt, logger: quietLogger });
    expect(cfg).toEqual({ nodeId: 'n1', apiKey: 'db-key', voiceName: 'Fenrir' });
  });

  it('selects the Nexus engine from the node alone, with no env key', async () => {
    const r = await resolveVoiceEngine({
      prisma: prismaFor(node), trunk: { botProvider: 'RAPIDX' }, decrypt, env: {}, logger: quietLogger,
    });
    expect(r.engine).toBe(ENGINES.RAPIDX);
    expect(r.config).toEqual({ apiKey: 'db-key', voiceName: 'Fenrir' });
  });

  it('falls back to cascade without a node or env key, and never reads the node for cascade trunks', async () => {
    const none = prismaFor(null);
    const r = await resolveVoiceEngine({ prisma: none, trunk: { botProvider: 'RAPIDX' }, decrypt, env: {}, logger: quietLogger });
    expect(r.engine).toBe(ENGINES.CASCADE);
    const casc = prismaFor(node);
    const r2 = await resolveVoiceEngine({ prisma: casc, trunk: { botProvider: 'OPENAI' }, decrypt, env: {}, logger: quietLogger });
    expect(r2.engine).toBe(ENGINES.CASCADE);
    expect(casc.aIEngineConfig.findFirst).not.toHaveBeenCalled();
  });

  it('survives a database error by using env settings', async () => {
    const broken = { aIEngineConfig: { findFirst: vi.fn().mockRejectedValue(new Error('db down')) } };
    const r = await resolveVoiceEngine({
      prisma: broken, trunk: { botProvider: 'RAPIDX' }, decrypt, env: { RAPIDX_GEMINI_API_KEY: 'env-key' }, logger: quietLogger,
    });
    expect(r.engine).toBe(ENGINES.RAPIDX);
    expect(selectVoiceEngine({ trunk: { botProvider: 'RAPIDX' }, env: { RAPIDX_GEMINI_API_KEY: 'x' }, logger: quietLogger })).toBe(ENGINES.RAPIDX);
  });

  it('lets node settings win over env but ignores undefined overrides', () => {
    const base = { callState: { organizationName: 'Acme', history: [] }, WebSocketImpl: StubWS, logger: quietLogger };
    const s1 = createRapidXSession({ ...base, config: { apiKey: 'node-key', voiceName: 'Fenrir', model: undefined } });
    expect(s1.config.apiKey).toBe('node-key');
    expect(s1.config.voiceName).toBe('Fenrir');
    expect(s1.config.model).toBeTruthy();
  });
});
