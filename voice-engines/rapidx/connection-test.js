'use strict';

/**
 * Connection test for the RapidX engine (shown in the admin UI as "Nexus engine").
 *
 * Opens a real realtime session with the given key/model/voice, asks for one short spoken
 * sentence and waits for audio. Proves the key, model, voice and billing all work, without a phone
 * call, and returns the spoken clip as WAV so the admin hears the engine's real voice.
 */
const { LiveClient } = require('./live-client');

const DEFAULT_TIMEOUT_MS = 15000;

function scrub(text, secret) {
  let out = String(text || '');
  if (secret) out = out.split(secret).join('***');
  return out.replace(/key=[^&\s]+/gi, 'key=***');
}

/**
 * @param {{ apiKey?: string, model?: string | null, voiceName?: string, endpoint?: string,
 *           WebSocketImpl?: unknown, timeoutMs?: number }} [options]
 * @returns {Promise<{ ok: boolean, stage: string, message: string, connectMs?: number,
 *           firstAudioMs?: number | null, audioSeconds?: number, audioWavBase64?: string }>}
 */
function testRealtimeConnection({
  apiKey,
  model,
  voiceName,
  endpoint,
  WebSocketImpl,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  return new Promise((resolve) => {
    if (!apiKey) {
      resolve({ ok: false, stage: 'config', message: 'No API key is saved on this node.' });
      return;
    }
    const t0 = Date.now();
    let connectMs = null;
    let firstAudioMs = null;
    let samples = 0;
    let rate = 24000;
    const chunks = [];
    let done = false;
    let timer = null;
    const client = new LiveClient({ apiKey, endpoint, WebSocketImpl, logger: { log() {}, warn() {}, error() {} } });

    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      client.close();
      resolve(result);
    };
    const fail = (stage, reason) =>
      finish({ ok: false, stage, message: `Could not run a test call: ${scrub(reason, apiKey)}` });

    client.on('ready', () => {
      connectMs = Date.now() - t0;
      client.sendText('Say hello to the caller in one short, friendly sentence.');
    });
    client.on('audio', (pcm, sampleRate) => {
      if (firstAudioMs === null) firstAudioMs = Date.now() - t0;
      samples += pcm.length;
      chunks.push(pcm);
      rate = sampleRate || rate;
    });
    client.on('turnComplete', () => {
      if (samples === 0) return fail('audio', 'the engine connected but returned no audio');
      const seconds = samples / rate;
      const pcm = new Int16Array(samples);
      let o = 0;
      for (const c of chunks) {
        pcm.set(c, o);
        o += c.length;
      }
      finish({
        audioWavBase64: require('./turn').pcm16ToWav(pcm, rate).toString('base64'),
        ok: true,
        stage: 'done',
        connectMs,
        firstAudioMs,
        audioSeconds: Math.round(seconds * 10) / 10,
        message: `Working. Connected in ${connectMs} ms, first audio in ${firstAudioMs} ms, ${seconds.toFixed(1)} s of speech.`,
      });
    });
    client.on('error', (err) => fail(connectMs === null ? 'connect' : 'session', err.message));
    client.on('close', ({ code, reason, expected }) => {
      if (expected || done) return;
      fail(connectMs === null ? 'connect' : 'session', `closed ${code}${reason ? `: ${reason}` : ''}`);
    });

    timer = setTimeout(() => fail('timeout', `no response within ${Math.round(timeoutMs / 1000)} s`), timeoutMs);
    try {
      client.connect({
        model: model && model !== 'default' ? model : require('./engine').DEFAULT_MODEL,
        voiceName: voiceName || require('./engine').DEFAULT_VOICE,
        systemInstruction: 'You are a friendly phone assistant. Keep replies to one short sentence.',
      });
    } catch (err) {
      fail('connect', err.message);
    }
  });
}

module.exports = { testRealtimeConnection };
