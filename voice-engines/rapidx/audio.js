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

function sinc(x) {
  return x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
}

function blackman(n, count) {
  const a = (2 * Math.PI * n) / (count - 1);
  return 0.42 - 0.5 * Math.cos(a) + 0.08 * Math.cos(2 * a);
}

const kernelCache = new Map();

/** Windowed-sinc low-pass for decimation by `factor` (odd tap count, unity DC gain). */
function decimationKernel(factor) {
  if (kernelCache.has(factor)) return kernelCache.get(factor);
  const taps = 32 * factor + 1;
  const fc = 3500 / (TELEPHONY_RATE * factor); // cut at 3.5 kHz, just inside the telephone band
  const mid = (taps - 1) / 2;
  const h = new Float64Array(taps);
  let sum = 0;
  for (let n = 0; n < taps; n++) {
    h[n] = 2 * fc * sinc(2 * fc * (n - mid)) * blackman(n, taps);
    sum += h[n];
  }
  for (let n = 0; n < taps; n++) h[n] /= sum;
  kernelCache.set(factor, h);
  return h;
}

const UP_TAPS = 24;
const UP_DELAY = UP_TAPS / 2; // samples (8 kHz) between input and the half-sample interpolation centre
let halfSampleKernel = null;

/** Windowed-sinc kernel that interpolates the point half-way between two 8 kHz samples. */
function getHalfSampleKernel() {
  if (halfSampleKernel) return halfSampleKernel;
  const k = new Float64Array(UP_TAPS);
  let sum = 0;
  for (let i = 0; i < UP_TAPS; i++) {
    k[i] = sinc(i - (UP_TAPS / 2 - 0.5)) * blackman(i, UP_TAPS);
    sum += k[i];
  }
  for (let i = 0; i < UP_TAPS; i++) k[i] /= sum;
  halfSampleKernel = k;
  return k;
}

function clamp16(v) {
  return v > 32767 ? 32767 : v < -32768 ? -32768 : Math.round(v);
}

/**
 * Band-limited 2x upsample: 8 kHz -> 16 kHz (windowed-sinc interpolation). Streaming-safe: pass the
 * same `state` object for every chunk of one call so chunk edges join without clicks. Output is
 * delayed by ~1.5 ms. Without `state` each call is independent.
 */
function upsample8kTo16k(pcm8k, state = {}) {
  const histLen = UP_TAPS - 1;
  const len = pcm8k.length;
  if (!len) return new Int16Array(0);
  let hist = state.hist;
  if (!hist || hist.length !== histLen) hist = new Int16Array(histLen).fill(pcm8k[0]);
  const buf = new Int16Array(histLen + len);
  buf.set(hist, 0);
  buf.set(pcm8k, histLen);
  const k = getHalfSampleKernel();
  const out = new Int16Array(len * 2);
  for (let i = 0; i < len; i++) {
    const n = histLen + i;
    out[i * 2] = buf[n - UP_DELAY];
    let acc = 0;
    for (let t = 0; t < UP_TAPS; t++) acc += k[t] * buf[n - histLen + t];
    out[i * 2 + 1] = clamp16(acc);
  }
  state.hist = buf.slice(buf.length - histLen);
  return out;
}

/**
 * Decimation to 8 kHz (24 kHz -> factor 3, 16 kHz -> factor 2) behind a windowed-sinc anti-alias
 * low-pass. `carry` is the filter state (history plus any leftover samples) returned by the previous
 * call; pass it back for every chunk of one call so nothing is dropped or clicked at chunk edges.
 */
function downsampleTo8k(pcm, sourceRate = MODEL_OUTPUT_RATE, carry = new Int16Array(0)) {
  const factor = Math.max(1, Math.round(sourceRate / TELEPHONY_RATE));
  if (factor === 1) return { pcm8k: Int16Array.from(pcm), carry: new Int16Array(0) };
  const h = decimationKernel(factor);
  const taps = h.length;
  let history = carry;
  if (!history.length) history = new Int16Array(taps - 1).fill(pcm.length ? pcm[0] : 0);
  const input = new Int16Array(history.length + pcm.length);
  input.set(history, 0);
  input.set(pcm, history.length);
  const outLen = Math.max(0, Math.floor((input.length - (taps - 1)) / factor));
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const j = i * factor;
    let acc = 0;
    for (let k = 0; k < taps; k++) acc += h[k] * input[j + k];
    out[i] = clamp16(acc);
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
