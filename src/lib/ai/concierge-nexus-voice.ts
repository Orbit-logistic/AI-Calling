import { createRequire } from 'node:module';
import path from 'node:path';
import { DEFAULT_REALTIME_VOICE } from '@/lib/ai/voice-engine';

const DEFAULT_NEXUS_LIVE_MODEL = 'gemini-4-live';
const DEFAULT_VOICE_TIMEOUT_MS = 18000;

interface LiveClientInstance {
  on(event: 'ready', cb: () => void): void;
  on(event: 'audio', cb: (pcm: Int16Array, sampleRate: number) => void): void;
  on(event: 'inputTranscript', cb: (text: string) => void): void;
  on(event: 'outputTranscript', cb: (text: string) => void): void;
  on(event: 'turnComplete', cb: () => void): void;
  on(event: 'error', cb: (err: Error) => void): void;
  on(event: 'close', cb: (info: { code: number; reason: string; expected: boolean }) => void): void;
  connect(opts: {
    model: string;
    voiceName: string;
    systemInstruction: string;
    silenceDurationMs?: number;
  }): void;
  sendAudio(pcm16k: Int16Array): boolean;
  sendText(text: string): boolean;
  close(): void;
}

type LiveClientCtor = new (opts: {
  apiKey: string;
  logger?: { log?: () => void; warn?: () => void; error?: () => void };
}) => LiveClientInstance;

function loadLiveClient(): LiveClientCtor {
  const req = createRequire(path.join(process.cwd(), 'package.json'));
  const mod = req('./voice-engines/rapidx/live-client.js') as { LiveClient: LiveClientCtor };
  return mod.LiveClient;
}

export function encodePcmToWav(pcm: Int16Array, sampleRate = 24000): Buffer {
  const dataBytes = pcm.length * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // byte rate
  buffer.writeUInt16LE(2, 32); // block align
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataBytes, 40);
  Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength).copy(buffer, 44);
  return buffer;
}

export function decodeWavToPcm16k(wavBuffer: Buffer): Int16Array | null {
  if (wavBuffer.length < 44) return null;
  if (wavBuffer.toString('ascii', 0, 4) !== 'RIFF' || wavBuffer.toString('ascii', 8, 12) !== 'WAVE') {
    return null;
  }

  let offset = 12;
  let sampleRate = 16000;
  let channels = 1;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataSize = 0;

  while (offset + 8 <= wavBuffer.length) {
    const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;

    if (chunkId === 'fmt ' && bodyStart + 16 <= wavBuffer.length) {
      channels = wavBuffer.readUInt16LE(bodyStart + 2) || 1;
      sampleRate = wavBuffer.readUInt32LE(bodyStart + 4) || 16000;
      bitsPerSample = wavBuffer.readUInt16LE(bodyStart + 14) || 16;
    } else if (chunkId === 'data') {
      dataStart = bodyStart;
      dataSize = Math.min(chunkSize, wavBuffer.length - bodyStart);
      break;
    }

    offset = bodyStart + chunkSize + (chunkSize % 2);
  }

  if (dataStart < 0 || dataSize <= 0 || bitsPerSample !== 16) return null;

  const frameCount = Math.floor(dataSize / (2 * channels));
  if (frameCount <= 0) return null;

  const mono = new Int16Array(frameCount);
  for (let i = 0; i < frameCount; i++) {
    let sum = 0;
    for (let ch = 0; ch < channels; ch++) {
      sum += wavBuffer.readInt16LE(dataStart + (i * channels + ch) * 2);
    }
    mono[i] = Math.round(sum / channels);
  }

  if (sampleRate === 16000) return mono;

  // Resample to 16 kHz mono via linear interpolation
  const ratio = sampleRate / 16000;
  const outLen = Math.max(1, Math.floor(mono.length / ratio));
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = mono[idx] ?? 0;
    const s1 = mono[Math.min(mono.length - 1, idx + 1)] ?? s0;
    out[i] = Math.round(s0 + (s1 - s0) * frac);
  }
  return out;
}

export interface NexusVoiceTurnResult {
  ok: boolean;
  inputTranscript: string;
  outputTranscript: string;
  audioBase64?: string;
  mimeType?: string;
  reason?: string;
}

export async function runNexusEngineVoiceTurn(opts: {
  apiKey: string;
  model?: string | null;
  voiceName?: string | null;
  systemInstruction: string;
  pcm16k?: Int16Array | null;
  promptText?: string;
  timeoutMs?: number;
}): Promise<NexusVoiceTurnResult> {
  const apiKey = opts.apiKey?.trim();
  if (!apiKey) {
    return { ok: false, inputTranscript: '', outputTranscript: '', reason: 'Missing Nexus engine API key' };
  }

  const LiveClient = loadLiveClient();
  const model =
    opts.model && opts.model !== 'default' ? opts.model : DEFAULT_NEXUS_LIVE_MODEL;
  const voiceName = opts.voiceName || DEFAULT_REALTIME_VOICE;

  return new Promise((resolve) => {
    let settled = false;
    const outputChunks: Int16Array[] = [];
    let outputRate = 24000;
    let inputTranscript = '';
    let outputTranscript = '';
    let timer: ReturnType<typeof setTimeout> | null = null;

    const client = new LiveClient({
      apiKey,
      logger: { log() {}, warn() {}, error() {} },
    });

    const finish = (result: NexusVoiceTurnResult) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      client.close();
      resolve(result);
    };

    client.on('ready', () => {
      if (opts.pcm16k && opts.pcm16k.length > 0) {
        const chunkSamples = 3200; // 200ms @ 16kHz
        for (let i = 0; i < opts.pcm16k.length; i += chunkSamples) {
          client.sendAudio(opts.pcm16k.subarray(i, Math.min(opts.pcm16k.length, i + chunkSamples)));
        }
        // Trailing silence ensures Gemini Live VAD detects end-of-speech promptly
        const silence = new Int16Array(3200);
        client.sendAudio(silence);
        client.sendAudio(silence);
        client.sendAudio(silence);
      } else if (opts.promptText) {
        client.sendText(opts.promptText);
      } else {
        finish({ ok: false, inputTranscript: '', outputTranscript: '', reason: 'Empty input' });
      }
    });

    client.on('inputTranscript', (chunk) => {
      inputTranscript += chunk;
    });

    client.on('outputTranscript', (chunk) => {
      outputTranscript += chunk;
    });

    client.on('audio', (pcm, rate) => {
      if (pcm.length > 0) {
        outputChunks.push(pcm);
        if (rate) outputRate = rate;
      }
    });

    client.on('turnComplete', () => {
      const totalSamples = outputChunks.reduce((sum, c) => sum + c.length, 0);
      if (totalSamples === 0 && !outputTranscript.trim()) {
        finish({
          ok: false,
          inputTranscript: inputTranscript.trim(),
          outputTranscript: '',
          reason: 'No speech response received from Nexus engine',
        });
        return;
      }

      let audioBase64: string | undefined;
      if (totalSamples > 0) {
        const merged = new Int16Array(totalSamples);
        let offset = 0;
        for (const chunk of outputChunks) {
          merged.set(chunk, offset);
          offset += chunk.length;
        }
        audioBase64 = encodePcmToWav(merged, outputRate).toString('base64');
      }

      finish({
        ok: true,
        inputTranscript: inputTranscript.trim(),
        outputTranscript: outputTranscript.trim(),
        audioBase64,
        mimeType: audioBase64 ? 'audio/wav' : undefined,
      });
    });

    client.on('error', (err) => {
      finish({
        ok: false,
        inputTranscript: inputTranscript.trim(),
        outputTranscript: outputTranscript.trim(),
        reason: err.message,
      });
    });

    client.on('close', ({ expected, code, reason }) => {
      if (expected || settled) return;
      finish({
        ok: false,
        inputTranscript: inputTranscript.trim(),
        outputTranscript: outputTranscript.trim(),
        reason: `Nexus engine closed (${code}${reason ? `: ${reason}` : ''})`,
      });
    });

    timer = setTimeout(() => {
      finish({
        ok: false,
        inputTranscript: inputTranscript.trim(),
        outputTranscript: outputTranscript.trim(),
        reason: 'Nexus engine response timeout',
      });
    }, opts.timeoutMs ?? DEFAULT_VOICE_TIMEOUT_MS);

    try {
      client.connect({
        model,
        voiceName,
        systemInstruction: opts.systemInstruction,
        silenceDurationMs: 400,
      });
    } catch (err) {
      finish({
        ok: false,
        inputTranscript: '',
        outputTranscript: '',
        reason: err instanceof Error ? err.message : 'Failed to open Nexus engine session',
      });
    }
  });
}
