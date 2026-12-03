'use strict';

/**
 * RapidX engine audio helpers.
 *
 * Telephony side: 8 kHz G.711 (PCMU payload type 0 / PCMA payload type 8), 20 ms = 160 samples.
 * Realtime model side: 16-bit little-endian PCM, 16 kHz in, 24 kHz out.
 */
const { mulaw, alaw } = require('alawmulaw');

const TELEPHONY_RATE = 8000;
const MODEL_INPUT_RATE = 16000;
const MODEL_OUTPUT_RATE = 24000;
const FRAME_SAMPLES = 160; // 20 ms at 8 kHz

function decodeG711(payload, payloadType) {
  return payloadType === 8 ? alaw.decode(payload) : mulaw.decode(payload);
}

function encodeG711(pcm8k, payloadType) {
  return Buffer.from(payloadType === 8 ? alaw.encode(pcm8k) : mulaw.encode(pcm8k));
}

/** Linear-interpolation 2x upsample: 8 kHz -> 16 kHz. */
function upsample8kTo16k(pcm8k) {
  const len = pcm8k.length;
  const out = new Int16Array(len * 2);
  for (let i = 0; i < len; i++) {
    const cur = pcm8k[i];
    const next = i + 1 < len ? pcm8k[i + 1] : cur;
    out[i * 2] = cur;
    out[i * 2 + 1] = (cur + next) >> 1;
  }
  return out;
}

/**
 * Integer-ratio decimation to 8 kHz (24 kHz -> factor 3, 16 kHz -> factor 2) with an N-tap box
 * filter (averaging) as a cheap anti-alias. `carry` holds leftover samples between streamed
 * chunks so no audio is dropped at chunk boundaries.
 */
function downsampleTo8k(pcm, sourceRate = MODEL_OUTPUT_RATE, carry = new Int16Array(0)) {
  const factor = Math.max(1, Math.round(sourceRate / TELEPHONY_RATE));
  let input = pcm;
  if (carry.length) {
    input = new Int16Array(carry.length + pcm.length);
    input.set(carry, 0);
    input.set(pcm, carry.length);
  }
  const outLen = Math.floor(input.length / factor);
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    let sum = 0;
    const j = i * factor;
    for (let k = 0; k < factor; k++) sum += input[j + k];
    out[i] = Math.round(sum / factor);
  }
  return { pcm8k: out, carry: input.slice(outLen * factor) };
}

function downsample24kTo8k(pcm24k, carry) {
  return downsampleTo8k(pcm24k, MODEL_OUTPUT_RATE, carry);
}

function int16ToBase64(pcm) {
  return Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength).toString('base64');
}

function base64ToInt16(b64) {
  const buf = Buffer.from(b64, 'base64');
  const even = buf.length - (buf.length % 2);
  const out = new Int16Array(even / 2);
  for (let i = 0; i < out.length; i++) out[i] = buf.readInt16LE(i * 2);
  return out;
}

function parseRateFromMime(mimeType, fallback = MODEL_OUTPUT_RATE) {
  const m = /rate=(\d+)/i.exec(String(mimeType || ''));
  return m ? parseInt(m[1], 10) : fallback;
}

module.exports = {
  TELEPHONY_RATE,
  MODEL_INPUT_RATE,
  MODEL_OUTPUT_RATE,
  FRAME_SAMPLES,
  decodeG711,
  encodeG711,
  upsample8kTo16k,
  downsampleTo8k,
  downsample24kTo8k,
  int16ToBase64,
  base64ToInt16,
  parseRateFromMime,
};
