import { EventEmitter } from 'events';
import { createRequire } from 'module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { estimateCallApiCost } = require('../voice-engines/cost-estimator.js') as {
  estimateCallApiCost: (opts: Record<string, unknown>) => {
    usd: number;
    npr: number;
    usdToNpr: number;
    source: string;
  };
};
const { createRapidXSession } = require('../voice-engines/rapidx/engine.js') as {
  createRapidXSession: (opts: Record<string, unknown>) => {
    start: (opts?: Record<string, unknown>) => unknown;
    pushCallerPcm: (pcm: Int16Array) => void;
    close: () => void;
    silenceFramesSaved: number;
    audioFramesSent: number;
  };
};

class FakeWS extends EventEmitter {
  static last: FakeWS | null = null;
  readyState = 0;
  sent: Array<Record<string, unknown>> = [];
  constructor() {
    super();
    FakeWS.last = this;
  }
  open() {
    this.readyState = 1;
    this.emit('open');
  }
  send(raw: string) {
    this.sent.push(JSON.parse(raw));
  }
  server(obj: Record<string, unknown>) {
    this.emit('message', JSON.stringify(obj));
  }
  close(code = 1000, reason = '') {
    this.readyState = 3;
    this.emit('close', code, reason);
  }
}

describe('API Cost Estimator & Savings', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calculates NPR API cost from usageMetadata and shows Cascade Flash-Lite is much cheaper than RapidX Live', () => {
    const rapidxCost = estimateCallApiCost({
      engine: 'rapidx',
      model: 'gemini-4-live',
      durationSeconds: 60,
      textInputTokens: 3000,
      audioInputTokens: 1500,
      textOutputTokens: 200,
      audioOutputTokens: 800,
      usdToNpr: 136,
    });

    const cascadeLiteCost = estimateCallApiCost({
      engine: 'cascade',
      model: 'gemini-2.5-flash-lite',
      durationSeconds: 60,
      inputTokens: 3000,
      outputTokens: 200,
      sttSeconds: 20,
      ttsChars: 250,
      usdToNpr: 136,
    });

    expect(rapidxCost.source).toBe('usage-metadata');
    expect(cascadeLiteCost.source).toBe('usage-metadata');
    expect(rapidxCost.npr).toBeGreaterThan(cascadeLiteCost.npr);
    expect(cascadeLiteCost.npr).toBeLessThan(1.0);
  });

  it('supports Super Admin per-minute cost override', () => {
    const res = estimateCallApiCost({
      engine: 'rapidx',
      durationSeconds: 90,
      overrideCostPerMinuteNpr: 4.5,
      usdToNpr: 136,
    });
    expect(res.source).toBe('configured-per-minute');
    expect(res.npr).toBe(6.75);
  });

  it('gates continuous silent frames in RapidXSession and records usageMetadata tokens', () => {
    const callState: {
      callId: string;
      callerId: string;
      codecPayloadType: number;
      organizationName: string;
      knowledgeContext: string;
      direction: string;
      history: unknown[];
      apiUsage?: Record<string, number | string>;
    } = {
      callId: 'cost-1',
      callerId: '9841000000',
      codecPayloadType: 0,
      organizationName: 'Changunarayan Municipality',
      knowledgeContext: 'Office hours 09:00-17:00',
      direction: 'INBOUND',
      history: [],
    };

    const session = createRapidXSession({
      callState,
      sendFrame: () => {},
      config: { apiKey: 'test-key', model: 'gemini-4-live', voiceName: 'Kore', trailingHoldFrames: 2 },
      WebSocketImpl: FakeWS,
      logger: { log() {}, warn() {}, error() {} },
      setIntervalImpl: () => 1,
      clearIntervalImpl: () => {},
      setTimeoutImpl: () => 1,
      clearTimeoutImpl: () => {},
    });

    session.start({ greeting: 'Namaste' });
    const ws = FakeWS.last!;
    ws.open();
    ws.server({ setupComplete: {} });

    // Send 12 grace silent frames + 30 extra pure-silence frames -> extra frames must be dropped
    const silent = new Int16Array(160);
    for (let i = 0; i < 42; i++) {
      session.pushCallerPcm(silent);
    }
    expect(session.silenceFramesSaved).toBe(30);

    // Send loud speech burst -> immediately streams audio
    const speech = new Int16Array(160).fill(3000);
    session.pushCallerPcm(speech);
    expect(session.audioFramesSent).toBeGreaterThan(12);

    // Trailing 2 silent frames -> closes speech burst with audioStreamEnd
    session.pushCallerPcm(silent);
    session.pushCallerPcm(silent);
    const hasAudioEnd = ws.sent.some(
      (m) => m.realtimeInput && (m.realtimeInput as Record<string, unknown>).audioStreamEnd === true
    );
    expect(hasAudioEnd).toBe(true);

    // Gemini Live usageMetadata telemetry is captured into callState.apiUsage
    ws.server({
      usageMetadata: {
        promptTokenCount: 2400,
        responseTokenCount: 450,
        totalTokenCount: 2850,
        promptTokensDetails: [
          { modality: 'TEXT', tokenCount: 1900 },
          { modality: 'AUDIO', tokenCount: 500 },
        ],
        responseTokensDetails: [{ modality: 'AUDIO', tokenCount: 450 }],
      },
    });
    expect(callState.apiUsage).toMatchObject({
      inputTokens: 2400,
      outputTokens: 450,
      totalTokens: 2850,
      textInputTokens: 1900,
      audioInputTokens: 500,
      audioOutputTokens: 450,
    });

    session.close();
  });
});
