import { EventEmitter } from 'events';
import { createRequire } from 'module';
import { describe, it, expect, beforeEach } from 'vitest';

const require = createRequire(import.meta.url);
const { runRealtimeTurn, pcm16ToWav, buildTurnInstruction } = require('../voice-engines/rapidx/turn.js');
const { testRealtimeConnection } = require('../voice-engines/rapidx/connection-test.js');
const { resolveNexusForOrganization } = require('../voice-engines/index.js');

type Sent = {
  setup?: { systemInstruction: { parts: { text: string }[] }; generationConfig: unknown };
  realtimeInput?: { audio?: { data: string }; audioStreamEnd?: boolean };
  clientContent?: { turns: { parts: { text: string }[] }[]; turnComplete: boolean };
};

class FakeWS extends EventEmitter {
  static last: FakeWS | null = null;
  readyState = 0;
  sent: Sent[] = [];
  constructor(public url: string) {
    super();
    FakeWS.last = this;
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close(code: number, reason: string) {
    this.readyState = 3;
    this.emit('close', code, Buffer.from(reason));
  }
  open() {
    this.readyState = 1;
    this.emit('open');
  }
  server(msg: unknown) {
    this.emit('message', Buffer.from(JSON.stringify(msg)));
  }
}

const tick = () => new Promise((r) => setTimeout(r, 0));
const speech = (samples: number) =>
  Buffer.from(new Int16Array(samples).fill(1200).buffer).toString('base64');
const modelAudio = (samples: number, extra: Record<string, unknown> = {}) => ({
  serverContent: {
    modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: speech(samples) } }] },
    ...extra,
  },
});

beforeEach(() => {
  FakeWS.last = null;
});

describe('Nexus engine browser test turn', () => {
  it('speaks the greeting in the live model voice and returns it as WAV with the transcript', async () => {
    const p = runRealtimeTurn({ apiKey: 'k', voiceName: 'Puck', organizationName: 'Acme', text: 'Say: Namaste', WebSocketImpl: FakeWS });
    const ws = FakeWS.last!;
    ws.open();
    expect(ws.sent[0].setup!.systemInstruction.parts[0].text).toContain('Acme');
    ws.server({ setupComplete: {} });
    expect(ws.sent[1].clientContent!.turns[0].parts[0].text).toBe('Say: Namaste');
    ws.server(modelAudio(2400, { outputTranscription: { text: 'Namaste' } }));
    ws.server(modelAudio(2400, { turnComplete: true }));
    const r = await p;
    expect(r.ok).toBe(true);
    expect(r.agentText).toBe('Namaste');
    expect(r.sampleRate).toBe(24000);
    expect(r.wav.subarray(0, 4).toString()).toBe('RIFF');
    expect(r.wav.length).toBe(44 + 4800 * 2);
    expect(r.audioSeconds).toBe(0.2);
  });

  it("sends the caller's recorded speech as 16 kHz audio, then silence and end-of-stream", async () => {
    const pcm = new Int16Array(16000).fill(500); // 1 s
    const p = runRealtimeTurn({ apiKey: 'k', pcm16k: pcm, WebSocketImpl: FakeWS });
    const ws = FakeWS.last!;
    ws.open();
    ws.server({ setupComplete: {} });
    const audioMsgs = ws.sent.filter((m) => m.realtimeInput?.audio);
    expect(audioMsgs.length).toBe(10 + 10); // 1 s of speech + 1 s of silence, in 100 ms chunks
    expect(ws.sent[ws.sent.length - 1].realtimeInput!.audioStreamEnd).toBe(true);
    ws.server({ serverContent: { inputTranscription: { text: 'office kati baje' } } });
    ws.server(modelAudio(480, { outputTranscription: { text: 'das baje' }, turnComplete: true }));
    const r = await p;
    expect(r).toMatchObject({ ok: true, userText: 'office kati baje', agentText: 'das baje' });
  });

  it('keeps earlier turns as context so the agent does not greet again', () => {
    const text = buildTurnInstruction({
      organizationName: 'Acme',
      history: [
        { role: 'agent', text: 'Namaste' },
        { role: 'user', text: 'Hours?' },
      ],
    });
    expect(text).toContain('You: Namaste');
    expect(text).toContain('Caller: Hours?');
    expect(text).toContain('do not greet again');
  });

  it('reports a clear error, without the key, when the engine rejects the session', async () => {
    const p = runRealtimeTurn({ apiKey: 'secret-key', text: 'hi', WebSocketImpl: FakeWS });
    const ws = FakeWS.last!;
    ws.open();
    ws.emit('close', 1008, Buffer.from('API key secret-key not valid'));
    const r = await p;
    expect(r.ok).toBe(false);
    expect(r.message).toContain('1008');
    expect(r.message).not.toContain('secret-key');
  });

  it('refuses to run without a key or input', async () => {
    expect((await runRealtimeTurn({ apiKey: '', text: 'hi' })).ok).toBe(false);
    expect((await runRealtimeTurn({ apiKey: 'k' })).ok).toBe(false);
  });

  it('builds a valid mono 16-bit WAV header', () => {
    const wav = pcm16ToWav(Int16Array.from([1, -1]), 24000);
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.readUInt16LE(22)).toBe(1);
    expect(wav.readUInt16LE(34)).toBe(16);
    expect(wav.readInt16LE(46)).toBe(-1);
  });
});

describe('Nexus engine Test engine button', () => {
  it('returns the spoken test sentence as WAV so the admin hears the real voice', async () => {
    const p = testRealtimeConnection({ apiKey: 'k', WebSocketImpl: FakeWS });
    const ws = FakeWS.last!;
    ws.open();
    ws.server({ setupComplete: {} });
    await tick();
    ws.server(modelAudio(2400, { turnComplete: true }));
    const r = await p;
    expect(r.ok).toBe(true);
    const wav = Buffer.from(r.audioWavBase64, 'base64');
    expect(wav.subarray(8, 12).toString()).toBe('WAVE');
    expect(wav.length).toBe(44 + 2400 * 2);
  });
});

describe('Nexus engine for a client (browser test calls)', () => {
  const decrypt = (s: string) => s.replace(/^enc:/, '');
  const fakePrisma = (assignment: unknown, nodes: Record<string, unknown>[]) => ({
    organizationAiNode: { findFirst: async () => assignment },
    aIEngineConfig: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        nodes.find((n) => Object.entries(where).every(([k, v]) => n[k] === v)) || null,
    },
  });

  it("uses the client's assigned node, like a phone call would", async () => {
    const prisma = fakePrisma({ nodeName: 'Nexus A', encryptedAuthToken: 'enc:client' }, [
      { id: 'n1', category: 'REALTIME', status: 'ACTIVE', providerName: 'Nexus A', apiKey: 'enc:global', modelId: 'm1', voiceId: 'Puck' },
    ]);
    const r = await resolveNexusForOrganization({ prisma, organizationId: 'o1', decrypt, env: {} });
    expect(r).toMatchObject({ available: true, nodeId: 'n1', config: { apiKey: 'global', model: 'm1', voiceName: 'Puck' } });
  });

  it('falls back to the env key, and reports unavailable when there is none', async () => {
    const prisma = fakePrisma(null, []);
    expect((await resolveNexusForOrganization({ prisma, organizationId: 'o1', decrypt, env: { GEMINI_API_KEY: 'e' } })).available).toBe(true);
    expect(await resolveNexusForOrganization({ prisma, organizationId: 'o1', decrypt, env: {} })).toMatchObject({ available: false, config: null });
  });
});
