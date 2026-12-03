'use strict';

/**
 * One turn of a browser test call on the Nexus engine (Admin > AI Engines > Voice Agent Call
 * Simulator). Opens a realtime session, sends either a text instruction (the greeting) or the
 * caller's recorded speech, and returns the model's own spoken reply as WAV plus transcripts.
 *
 * The phone path (sip-gateway.js -> engine.js) keeps one session open for the whole call; the
 * simulator is turn-based, so earlier turns are passed in as `history` and folded into the
 * instruction.
 */
const { LiveClient } = require('./live-client');
const { DEFAULT_MODEL, DEFAULT_VOICE, buildSystemInstruction } = require('./engine');

const INPUT_RATE = 16000;
const CHUNK_SAMPLES = 1600; // 100 ms
const TRAILING_SILENCE_SAMPLES = INPUT_RATE; // 1 s of silence lets voice-activity detection close the turn
const DEFAULT_TIMEOUT_MS = 25000;
const MAX_INPUT_SECONDS = 30;

/** 16-bit mono PCM -> WAV file bytes. */
function pcm16ToWav(pcm, sampleRate) {
  const dataBytes = pcm.length * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);
  Buffer.from(pcm.buffer, pcm.byteOffset, dataBytes).copy(buf, 44);
  return buf;
}

function buildTurnInstruction({ organizationName, knowledgeContext, history = [] }) {
  const base = buildSystemInstruction({ organizationName, knowledgeContext, direction: 'INBOUND' });
  const lines = history
    .filter((h) => h && h.text)
    .slice(-20)
    .map((h) => `${h.role === 'user' ? 'Caller' : 'You'}: ${String(h.text).slice(0, 1000)}`);
  const parts = [
    base,
    'This is a test call from a browser. No tools are available: just speak your reply.',
  ];
  if (lines.length) parts.push(`CONVERSATION SO FAR (continue it naturally, do not greet again):\n${lines.join('\n')}`);
  return parts.join('\n\n');
}

/**
 * @param {{ apiKey: string, model?: string, voiceName?: string, organizationName?: string,
 *   knowledgeContext?: string, history?: {role: string, text: string}[], text?: string,
 *   pcm16k?: Int16Array, endpoint?: string, WebSocketImpl?: unknown, timeoutMs?: number }} opts
 * @returns {Promise<{ ok: boolean, message?: string, wav?: Buffer, sampleRate?: number,
 *   audioSeconds?: number, userText?: string, agentText?: string, firstAudioMs?: number|null }>}
 */
function runRealtimeTurn({
  apiKey,
  model,
  voiceName,
  organizationName,
  knowledgeContext,
  history,
  text,
  pcm16k,
  endpoint,
  WebSocketImpl,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  return new Promise((resolve) => {
    if (!apiKey) return resolve({ ok: false, message: 'No Nexus engine key is configured.' });
    if (!text && !(pcm16k && pcm16k.length)) return resolve({ ok: false, message: 'Nothing to send.' });
    if (pcm16k && pcm16k.length > MAX_INPUT_SECONDS * INPUT_RATE) {
      return resolve({ ok: false, message: `Recording is longer than ${MAX_INPUT_SECONDS} s.` });
    }

    const t0 = Date.now();
    const chunks = [];
    let samples = 0;
    let rate = 24000;
    let firstAudioMs = null;
    let userText = '';
    let agentText = '';
    let done = false;
    let timer = null;
    const client = new LiveClient({ apiKey, endpoint, WebSocketImpl, logger: { log() {}, warn() {}, error() {} } });
    const scrub = (s) => String(s || '').split(apiKey).join('***').replace(/key=[^&\s]+/gi, 'key=***');

    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      client.close();
      resolve(result);
    };
    const succeed = () => {
      const pcm = new Int16Array(samples);
      let o = 0;
      for (const c of chunks) {
        pcm.set(c, o);
        o += c.length;
      }
      finish({
        ok: true,
        wav: pcm16ToWav(pcm, rate),
        sampleRate: rate,
        audioSeconds: Math.round((samples / rate) * 10) / 10,
        firstAudioMs,
        userText: userText.trim(),
        agentText: agentText.trim(),
      });
    };

    client.on('ready', () => {
      if (text) {
        client.sendText(text);
        return;
      }
      for (let i = 0; i < pcm16k.length; i += CHUNK_SAMPLES) client.sendAudio(pcm16k.subarray(i, i + CHUNK_SAMPLES));
      const silence = new Int16Array(CHUNK_SAMPLES);
      for (let i = 0; i < TRAILING_SILENCE_SAMPLES; i += CHUNK_SAMPLES) client.sendAudio(silence);
      client.endAudioStream();
    });
    client.on('audio', (pcm, sampleRate) => {
      if (firstAudioMs === null) firstAudioMs = Date.now() - t0;
      chunks.push(pcm);
      samples += pcm.length;
      rate = sampleRate || rate;
    });
    client.on('inputTranscript', (t) => {
      userText += t;
    });
    client.on('outputTranscript', (t) => {
      agentText += t;
    });
    client.on('turnComplete', () => {
      if (samples > 0) succeed();
    });
    client.on('error', (err) => finish({ ok: false, message: `Nexus engine error: ${scrub(err.message)}` }));
    client.on('close', ({ code, reason, expected }) => {
      if (expected || done) return;
      if (samples > 0) return succeed();
      finish({ ok: false, message: `Nexus engine closed the session (${code}${reason ? `: ${scrub(reason)}` : ''}).` });
    });

    timer = setTimeout(() => {
      if (samples > 0) return succeed();
      finish({
        ok: false,
        message: text
          ? `No reply from the Nexus engine within ${Math.round(timeoutMs / 1000)} s.`
          : 'No reply: the engine did not hear any speech. Speak clearly and try again.',
      });
    }, timeoutMs);

    try {
      client.connect({
        model: model && model !== 'default' ? model : DEFAULT_MODEL,
        voiceName: voiceName || DEFAULT_VOICE,
        systemInstruction: buildTurnInstruction({ organizationName, knowledgeContext, history }),
      });
    } catch (err) {
      finish({ ok: false, message: `Nexus engine error: ${scrub(err.message)}` });
    }
  });
}

module.exports = { runRealtimeTurn, pcm16ToWav, buildTurnInstruction };
