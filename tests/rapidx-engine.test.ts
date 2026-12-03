import { EventEmitter } from 'events';
import { readdirSync, readFileSync, statSync } from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  REALTIME_BOT_PROVIDER,
  REALTIME_ENGINE_LABEL,
  getBotProviderLabel,
  isRealtimeBotProvider,
} from '@/lib/ai/voice-engine';

const require = createRequire(import.meta.url);
const audio = require('../voice-engines/rapidx/audio.js');
const { LiveClient, buildSetupMessage, buildLiveUrl } = require('../voice-engines/rapidx/live-client.js');
const { createRapidXSession, buildSystemInstruction, readRapidXConfig, DEFAULT_MODEL } = require(
  '../voice-engines/rapidx/engine.js'
);
const { selectVoiceEngine, ENGINES, RAPIDX_BOT_PROVIDER } = require('../voice-engines/index.js');

type Sent = Record<string, unknown> & {
  setup?: Record<string, unknown> & { tools?: { functionDeclarations: { name: string }[] }[] };
  realtimeInput?: { audio: { data: string; mimeType: string } };
  clientContent?: { turns: { parts: { text: string }[] }[]; turnComplete: boolean };
  toolResponse?: { functionResponses: { id: string; name: string; response: Record<string, unknown> }[] };
};

class FakeWS extends EventEmitter {
  static last: FakeWS | null = null;
  url: string;
  readyState = 0;
  sent: Sent[] = [];
  closedWith: [number, string] | null = null;
  constructor(url: string) {
    super();
    this.url = url;
    FakeWS.last = this;
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close(code: number, reason: string) {
    this.closedWith = [code, reason];
    this.readyState = 3;
    this.emit('close', code, Buffer.from(reason));
  }
  // test helpers
  open() {
    this.readyState = 1;
    this.emit('open');
  }
  server(msg: unknown) {
    this.emit('message', Buffer.from(JSON.stringify(msg)));
  }
  serverClose(code: number, reason: string) {
    this.readyState = 3;
    this.emit('close', code, Buffer.from(reason));
  }
}

const quietLogger = { log: () => {}, warn: () => {}, error: () => {} };

function pcm24kChunk(samples: number, value = 1000) {
  const pcm = new Int16Array(samples).fill(value);
  return Buffer.from(pcm.buffer).toString('base64');
}

describe('Nexus engine: audio conversion', () => {
  const tone = (hz: number, rate: number, n: number) =>
    Int16Array.from({ length: n }, (_, i) => Math.round(10000 * Math.sin((2 * Math.PI * hz * i) / rate)));
  const rms = (x: ArrayLike<number>, skip = 120) => {
    let sum = 0;
    for (let i = skip; i < x.length; i++) sum += x[i] * x[i];
    return Math.sqrt(sum / (x.length - skip));
  };

  it('upsamples 8 kHz to 16 kHz keeping level and shape (band-limited interpolation)', () => {
    const flat = audio.upsample8kTo16k(new Int16Array(160).fill(1000));
    expect(flat).toHaveLength(320);
    expect(Array.from(flat).every((v: number) => v === 1000)).toBe(true);
    expect(Math.abs(rms(audio.upsample8kTo16k(tone(1000, 8000, 4000))) - 7071)).toBeLessThan(40);
  });

  it('joins upsampled chunks of one call without clicks (state carried between chunks)', () => {
    const input = tone(900, 8000, 1600);
    const whole = audio.upsample8kTo16k(input);
    const state = {};
    const parts: number[] = [];
    for (let i = 0; i < input.length; i += 160) parts.push(...audio.upsample8kTo16k(input.subarray(i, i + 160), state));
    expect(parts).toEqual(Array.from(whole));
  });

  it('downsamples 24 kHz to 8 kHz preserving speech and rejecting what would alias', () => {
    const flat = audio.downsampleTo8k(new Int16Array(480).fill(1000), 24000);
    expect(flat.pcm8k).toHaveLength(160);
    expect(Array.from(flat.pcm8k).every((v: number) => v === 1000)).toBe(true);
    const level = (hz: number) => rms(audio.downsampleTo8k(tone(hz, 24000, 24000), 24000).pcm8k);
    expect(level(1000)).toBeGreaterThan(6900); // speech band passes
    expect(level(3000)).toBeGreaterThan(6800);
    expect(level(5000)).toBeLessThan(100); // would fold back into the audible band without the filter
    expect(level(9000)).toBeLessThan(100);
  });

  it('carries the filter state across streamed chunks so nothing is dropped or clicked', () => {
    const input = tone(700, 24000, 4800);
    const whole = audio.downsampleTo8k(input, 24000).pcm8k;
    let carry = new Int16Array(0);
    const parts: number[] = [];
    for (let i = 0; i < input.length; i += 701) {
      const r = audio.downsampleTo8k(input.subarray(i, i + 701), 24000, carry);
      carry = r.carry;
      parts.push(...r.pcm8k);
    }
    expect(parts).toEqual(Array.from(whole));
  });

  it('downsamples 16 kHz output by factor 2', () => {
    const { pcm8k } = audio.downsampleTo8k(new Int16Array(400).fill(2000), 16000);
    expect(pcm8k).toHaveLength(200);
    expect(pcm8k[100]).toBe(2000);
  });

  it('round-trips G.711 u-law and A-law within quantisation error', () => {
    const pcm = Int16Array.from([0, 1200, -1200, 8000, -8000]);
    for (const pt of [0, 8]) {
      const decoded = audio.decodeG711(audio.encodeG711(pcm, pt), pt);
      pcm.forEach((v: number, i: number) => expect(Math.abs(decoded[i] - v)).toBeLessThan(Math.abs(v) * 0.07 + 40));
    }
  });

  it('converts PCM to and from base64 little-endian', () => {
    const pcm = Int16Array.from([1, -2, 32767, -32768]);
    expect(Array.from(audio.base64ToInt16(audio.int16ToBase64(pcm)))).toEqual(Array.from(pcm));
    expect(audio.parseRateFromMime('audio/pcm;rate=24000')).toBe(24000);
    expect(audio.parseRateFromMime(undefined)).toBe(24000);
  });
});

describe('Nexus engine: realtime backend client', () => {
  it('builds the endpoint URL with the key as a query parameter', () => {
    expect(buildLiveUrl('k/y')).toMatch(
      /^wss:\/\/generativelanguage\.googleapis\.com\/ws\/.+BidiGenerateContent\?key=k%2Fy$/
    );
  });

  it('builds an audio-only setup message with transcription, VAD and tools', () => {
    const { setup } = buildSetupMessage({
      model: 'gemini-4-live',
      voiceName: 'Kore',
      systemInstruction: 'be nice',
      tools: [{ name: 'end_call' }],
    });
    expect(setup.model).toBe('models/gemini-4-live');
    expect(setup.generationConfig.responseModalities).toEqual(['AUDIO']);
    expect(setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe('Kore');
    expect(setup.systemInstruction.parts[0].text).toBe('be nice');
    expect(setup.inputAudioTranscription).toEqual({});
    expect(setup.outputAudioTranscription).toEqual({});
    expect(setup.realtimeInputConfig.automaticActivityDetection.disabled).toBe(false);
    expect(setup.tools[0].functionDeclarations[0].name).toBe('end_call');
    expect(buildSetupMessage({ model: 'models/x', voiceName: 'Kore' }).setup.model).toBe('models/x');
  });

  it('refuses to start without an API key', () => {
    expect(() => new LiveClient({ apiKey: '', WebSocketImpl: FakeWS })).toThrow(/API key/);
  });

  it('parses server audio, transcripts, interrupts and tool calls', () => {
    const client = new LiveClient({ apiKey: 'k', WebSocketImpl: FakeWS });
    const events: [string, unknown][] = [];
    for (const e of ['ready', 'audio', 'inputTranscript', 'outputTranscript', 'interrupted', 'turnComplete', 'toolCall']) {
      client.on(e, (v: unknown) => events.push([e, v]));
    }
    client.connect({ model: 'm', voiceName: 'v' });
    const ws = FakeWS.last!;
    expect(client.sendAudio(new Int16Array(4))).toBe(false); // not ready yet
    ws.open();
    expect(ws.sent[0].setup).toBeDefined();
    ws.server({ setupComplete: {} });
    ws.server({
      serverContent: {
        modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm24kChunk(6) } }] },
        inputTranscription: { text: 'hello' },
        outputTranscription: { text: 'hi there' },
      },
    });
    ws.server({ serverContent: { interrupted: true } });
    ws.server({ serverContent: { turnComplete: true } });
    ws.server({ toolCall: { functionCalls: [{ id: '1', name: 'end_call', args: {} }] } });
    const names = events.map(([e]) => e);
    expect(names).toEqual(['ready', 'audio', 'inputTranscript', 'outputTranscript', 'interrupted', 'turnComplete', 'toolCall']);
    expect((events[1][1] as Int16Array).length).toBe(6);
    expect(client.sendAudio(new Int16Array(4))).toBe(true);
    expect(ws.sent[1].realtimeInput!.audio.mimeType).toBe('audio/pcm;rate=16000');
  });
});

describe('Nexus engine: call session', () => {
  let ticks: (() => void)[];
  let timeouts: (() => void)[];
  let frames: Buffer[];
  let transfers: string[];
  let hangups: number;
  let callState: {
    callId: string;
    callerId: string;
    codecPayloadType: number;
    organizationName: string;
    knowledgeContext: string;
    direction: string;
    history: { role: string; text: string }[];
  };

  let clock = 0;
  let lastSession: { _tick: () => void; _pace: () => void } | null = null;

  function startSession(config: Record<string, unknown> = {}) {
    const session = createRapidXSession({
      nowImpl: () => clock,
      callState,
      sendFrame: (p: Buffer) => frames.push(p),
      onTransfer: (t: string) => transfers.push(t),
      onHangup: () => (hangups += 1),
      config: { apiKey: 'test-key', model: 'gemini-4-live', voiceName: 'Kore', ...config },
      WebSocketImpl: FakeWS,
      logger: quietLogger,
      setIntervalImpl: (fn: () => void) => (ticks.push(fn), 1),
      clearIntervalImpl: () => {},
      setTimeoutImpl: (fn: () => void) => (timeouts.push(fn), 2),
      clearTimeoutImpl: () => {},
    });
    session.start({ greeting: 'Namaste, how can I help?' });
    lastSession = session;
    return session;
  }
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) lastSession!._tick();
  };

  beforeEach(() => {
    clock = 0;
    ticks = [];
    timeouts = [];
    frames = [];
    transfers = [];
    hangups = 0;
    callState = {
      callId: 'c1',
      callerId: '9800000000',
      codecPayloadType: 0,
      organizationName: 'Acme Clinic',
      knowledgeContext: 'OFFICE EXTENSIONS: Ext 100 Reception (append [TRANSFER:100])',
      direction: 'INBOUND',
      history: [],
    };
  });

  it('opens a session with persona, knowledge and call-control tools, then greets', () => {
    startSession();
    const ws = FakeWS.last!;
    ws.open();
    const setup = ws.sent[0].setup!;
    const instruction = (setup.systemInstruction as { parts: { text: string }[] }).parts[0].text;
    expect(instruction).toContain('Acme Clinic');
    expect(instruction).toContain('Ext 100 Reception');
    expect(instruction).toContain('transfer_call');
    expect(setup.tools![0].functionDeclarations.map((d) => d.name)).toEqual(['transfer_call', 'end_call']);

    ws.server({ setupComplete: {} });
    expect(ws.sent[1].clientContent!.turnComplete).toBe(true);
    expect(ws.sent[1].clientContent!.turns[0].parts[0].text).toContain('Namaste, how can I help?');
  });

  it('streams caller audio upsampled to 16 kHz only after the session is ready', () => {
    const session = startSession();
    const ws = FakeWS.last!;
    ws.open();
    session.pushCallerPcm(new Int16Array(160));
    expect(ws.sent.some((m) => m.realtimeInput)).toBe(false);
    ws.server({ setupComplete: {} });
    session.pushCallerRtp(Buffer.alloc(160, 0xff), 0);
    const audioMsg = ws.sent.find((m) => m.realtimeInput)!;
    expect(Buffer.from(audioMsg.realtimeInput!.audio.data, 'base64').length).toBe(160 * 2 * 2);
  });

  const modelAudio = (samples24k: number, extra: Record<string, unknown> = {}) => ({
    serverContent: {
      modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm24kChunk(samples24k) } }] },
      ...extra,
    },
  });
  const isSilence = (f: Buffer, pt = 0) => f.equals(Buffer.from(require('alawmulaw')[pt === 8 ? 'alaw' : 'mulaw'].encode(new Int16Array(160))));

  it('plays model speech as paced 20 ms G.711 frames in the negotiated codec, then idles on silence', () => {
    callState.codecPayloadType = 8;
    const session = startSession();
    const ws = FakeWS.last!;
    ws.open();
    ws.server({ setupComplete: {} });
    // 960 samples @ 24 kHz = 40 ms = two 160-byte frames at 8 kHz
    ws.server(modelAudio(960, { turnComplete: true }));
    expect(session.isSpeaking).toBe(true);
    tick(3);
    expect(frames).toHaveLength(3);
    expect(frames[0].length).toBe(160);
    expect(frames[0]).toEqual(Buffer.from(require('alawmulaw').alaw.encode(new Int16Array(160).fill(1000))));
    expect(isSilence(frames[2], 8)).toBe(true);
    expect(session.isSpeaking).toBe(false);
  });

  it('keeps the RTP stream continuous: silence frames while idle, even before the session is ready', () => {
    startSession();
    tick(4);
    expect(frames).toHaveLength(4);
    expect(frames.every((f) => f.length === 160 && isSilence(f))).toBe(true);
  });

  it('buffers about 60 ms before a reply starts so network jitter is not heard as choppy audio', () => {
    startSession();
    const ws = FakeWS.last!;
    ws.open();
    ws.server({ setupComplete: {} });
    ws.server(modelAudio(720)); // 30 ms: not enough yet
    tick(2);
    expect(frames.every((f) => isSilence(f))).toBe(true);
    ws.server(modelAudio(720)); // 60 ms buffered: playout starts
    tick(1);
    expect(isSilence(frames[2])).toBe(false);
  });

  it('rebuffers instead of sending a ragged half frame when the model audio runs dry mid-reply', () => {
    startSession();
    const ws = FakeWS.last!;
    ws.open();
    ws.server({ setupComplete: {} });
    ws.server(modelAudio(1440 + 300)); // 580 samples @ 8 kHz: three frames and a 100-sample tail
    tick(4);
    expect(frames.slice(0, 3).every((f) => !isSilence(f))).toBe(true);
    expect(isSilence(frames[3])).toBe(true); // tail held back, silence sent
    ws.server(modelAudio(1440, { turnComplete: true })); // rest arrives
    tick(1);
    expect(isSilence(frames[4])).toBe(false);
  });

  it('paces on a drift-corrected 20 ms schedule and catches up after a stall', () => {
    startSession();
    const session = lastSession!;
    clock = 19;
    session._pace();
    expect(frames).toHaveLength(0);
    clock = 20;
    session._pace();
    expect(frames).toHaveLength(1);
    clock = 25;
    session._pace();
    expect(frames).toHaveLength(1);
    clock = 80; // 2 frames behind: send both, nothing lost
    session._pace();
    expect(frames).toHaveLength(4);
  });

  it('drops queued speech when the caller barges in', () => {
    const session = startSession();
    const ws = FakeWS.last!;
    ws.open();
    ws.server({ setupComplete: {} });
    ws.server(modelAudio(4800));
    tick(1);
    expect(isSilence(frames[0])).toBe(false);
    ws.server({ serverContent: { interrupted: true } });
    tick(5);
    expect(frames).toHaveLength(6);
    expect(frames.slice(1).every((f) => isSilence(f))).toBe(true);
    expect(session.isSpeaking).toBe(false);
  });

  it('records caller and agent turns in order for transcripts and CRM', () => {
    startSession();
    const ws = FakeWS.last!;
    ws.open();
    ws.server({ setupComplete: {} });
    ws.server({ serverContent: { outputTranscription: { text: 'Namaste, ' } } });
    ws.server({ serverContent: { outputTranscription: { text: 'how can I help?' }, turnComplete: true } });
    ws.server({ serverContent: { inputTranscription: { text: 'What are your ' } } });
    ws.server({ serverContent: { inputTranscription: { text: 'hours?' } } });
    ws.server({ serverContent: { outputTranscription: { text: 'We open at 9.' } } });
    ws.server({ serverContent: { turnComplete: true } });
    expect(callState.history).toEqual([
      { role: 'agent', text: 'Namaste, how can I help?' },
      { role: 'user', text: 'What are your hours?' },
      { role: 'agent', text: 'We open at 9.' },
    ]);
  });

  it('answers a transfer tool call and transfers once the handoff line has played', () => {
    startSession();
    const ws = FakeWS.last!;
    ws.open();
    ws.server({ setupComplete: {} });
    ws.server({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm24kChunk(480) } }] } } });
    ws.server({ toolCall: { functionCalls: [{ id: 't1', name: 'transfer_call', args: { extension: '100' } }] } });
    expect(ws.sent.at(-1)!.toolResponse!.functionResponses[0]).toMatchObject({ id: 't1', name: 'transfer_call' });
    expect(transfers).toEqual([]); // handoff audio still queued
    tick(1);
    expect(frames).toHaveLength(1);
    tick(1);
    expect(transfers).toEqual(['100']);
  });

  it('transfers when the model speaks a [TRANSFER:x] tag instead of calling the tool', () => {
    startSession();
    const ws = FakeWS.last!;
    ws.open();
    ws.server({ setupComplete: {} });
    ws.server({ serverContent: { outputTranscription: { text: 'Connecting you now. [TRANSFER:200]' }, turnComplete: true } });
    tick(1);
    expect(transfers).toEqual(['200']);
    expect(callState.history.at(-1)).toEqual({ role: 'agent', text: 'Connecting you now.' });
  });

  it('hangs up on end_call and rejects unknown tools', () => {
    startSession();
    const ws = FakeWS.last!;
    ws.open();
    ws.server({ setupComplete: {} });
    ws.server({ toolCall: { functionCalls: [{ id: 'x', name: 'delete_db', args: {} }, { id: 'e', name: 'end_call', args: {} }] } });
    const responses = ws.sent.at(-1)!.toolResponse!.functionResponses;
    expect(responses[0].response).toHaveProperty('error');
    expect(responses[1].response).toEqual({ result: 'call ending' });
    tick(1);
    expect(hangups).toBe(1);
  });

  it('reports failure with the close reason when the backend drops before setup', () => {
    const session = startSession();
    const failures: { reason: string; spokeAudio: boolean }[] = [];
    session.on('failed', (f: { reason: string; spokeAudio: boolean }) => failures.push(f));
    const ws = FakeWS.last!;
    ws.open();
    ws.serverClose(1011, 'Your prepayment credits are depleted.');
    expect(failures).toEqual([{ reason: 'socket closed 1011: Your prepayment credits are depleted.', spokeAudio: false }]);
  });

  it('reports failure when setup times out or no API key is configured', () => {
    const session = startSession();
    const failures: string[] = [];
    session.on('failed', (f: { reason: string }) => failures.push(f.reason));
    FakeWS.last!.open();
    timeouts[0]();
    expect(failures[0]).toMatch(/timed out/);

    const noKey = createRapidXSession({ callState, sendFrame: () => {}, config: { apiKey: '' }, logger: quietLogger });
    const noKeyFailures: string[] = [];
    noKey.on('failed', (f: { reason: string }) => noKeyFailures.push(f.reason));
    noKey.start({ greeting: 'hi' });
    expect(noKeyFailures).toEqual(['missing API key']);
  });

  it('closes cleanly on hangup without reporting failure and flushes partial turns', () => {
    const session = startSession();
    const failures: unknown[] = [];
    session.on('failed', (f: unknown) => failures.push(f));
    const ws = FakeWS.last!;
    ws.open();
    ws.server({ setupComplete: {} });
    ws.server({ serverContent: { inputTranscription: { text: 'bye' } } });
    session.close();
    expect(ws.closedWith).toEqual([1000, 'call ended']);
    expect(failures).toEqual([]);
    expect(callState.history).toEqual([{ role: 'user', text: 'bye' }]);
  });

  it('builds an outbound persona for outbound calls', () => {
    expect(buildSystemInstruction({ organizationName: 'Acme', knowledgeContext: '', direction: 'OUTBOUND' })).toContain(
      'calling on behalf of Acme'
    );
  });
});

describe('Nexus engine: configuration and selection', () => {
  it('reads key, model and voice from env with sensible defaults', () => {
    expect(readRapidXConfig({}).model).toBe(DEFAULT_MODEL);
    expect(readRapidXConfig({ GEMINI_API_KEY: 'shared' }).apiKey).toBe('shared');
    const cfg = readRapidXConfig({
      GEMINI_API_KEY: 'shared',
      RAPIDX_GEMINI_API_KEY: 'own',
      RAPIDX_GEMINI_MODEL: 'gemini-3.8-live',
      RAPIDX_GEMINI_VOICE: 'Puck',
      RAPIDX_SILENCE_MS: '700',
    });
    expect(cfg).toMatchObject({ apiKey: 'own', model: 'gemini-3.8-live', voiceName: 'Puck', silenceDurationMs: 700 });
  });

  it('selects the engine per trunk, env default and opt-out, falling back without a key', () => {
    const env = { RAPIDX_GEMINI_API_KEY: 'k' };
    const log = quietLogger;
    expect(RAPIDX_BOT_PROVIDER).toBe(REALTIME_BOT_PROVIDER);
    expect(selectVoiceEngine({ trunk: { botProvider: 'RAPIDX' }, env, logger: log })).toBe(ENGINES.RAPIDX);
    expect(selectVoiceEngine({ trunk: { botProvider: 'GOOGLE_CLOUD' }, env, logger: log })).toBe(ENGINES.CASCADE);
    expect(selectVoiceEngine({ trunk: null, env, logger: log })).toBe(ENGINES.CASCADE);
    expect(selectVoiceEngine({ trunk: { botProvider: 'OPENAI' }, env: { ...env, VOICE_ENGINE: 'rapidx' }, logger: log })).toBe(
      ENGINES.RAPIDX
    );
    expect(selectVoiceEngine({ trunk: { botProvider: 'CASCADE' }, env: { ...env, VOICE_ENGINE: 'rapidx' }, logger: log })).toBe(
      ENGINES.CASCADE
    );
    expect(selectVoiceEngine({ trunk: { botProvider: 'RAPIDX' }, env: {}, logger: log })).toBe(ENGINES.CASCADE);
  });
});

describe('Nexus AI call branding', () => {
  it('shows the realtime option as "Nexus engine"', () => {
    expect(isRealtimeBotProvider('rapidx')).toBe(true);
    expect(getBotProviderLabel('RAPIDX')).toBe(REALTIME_ENGINE_LABEL);
    expect(REALTIME_ENGINE_LABEL).toBe('Nexus engine');
    expect(getBotProviderLabel(null)).toBe('CUSTOM');
    expect(getBotProviderLabel('OPENAI')).toBe('OPENAI');
  });

  it('keeps the model vendor off the screen and the product name intact', () => {
    expect(REALTIME_ENGINE_LABEL).not.toMatch(/gemini|google/i);
    const roots = ['src/app', 'src/components'].map((p) => path.resolve(__dirname, '..', p));
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(tsx|ts|jsx|js)$/.test(name)) {
          const src = readFileSync(full, 'utf8');
          // Realtime-engine UI code must not mention the vendor in any user-visible string.
          if (/Nexus engine[^\n]*(gemini|google)|(gemini|google)[^\n]*Nexus engine/i.test(src)) offenders.push(full);
        }
      }
    };
    roots.forEach(walk);
    expect(offenders).toEqual([]);
  });
});

describe('Nexus engine: phone-line voice activity settings', () => {
  it('defaults to noise-safe turn detection and lets env tune it', () => {
    const { buildSetupMessage } = require('../voice-engines/rapidx/live-client.js');
    const { readRapidXConfig } = require('../voice-engines/rapidx/engine.js');
    const vad = (opts: object) =>
      buildSetupMessage({ model: 'm', voiceName: 'Kore', ...opts }).setup.realtimeInputConfig.automaticActivityDetection;
    expect(vad({})).toMatchObject({
      startOfSpeechSensitivity: 'START_SENSITIVITY_LOW',
      endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH',
      prefixPaddingMs: 100,
    });
    expect(readRapidXConfig({})).toMatchObject({
      startSensitivity: 'START_SENSITIVITY_LOW',
      endSensitivity: 'END_SENSITIVITY_HIGH',
      prefixPaddingMs: 100,
    });
    expect(
      readRapidXConfig({ RAPIDX_START_SENSITIVITY: 'high', RAPIDX_END_SENSITIVITY: 'bogus', RAPIDX_PREFIX_PADDING_MS: '200' })
    ).toMatchObject({ startSensitivity: 'START_SENSITIVITY_HIGH', endSensitivity: 'END_SENSITIVITY_HIGH', prefixPaddingMs: 200 });
  });
});
