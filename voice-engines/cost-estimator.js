'use strict';

/**
 * Shared AI & Telephony API cost estimator (USD -> NPR).
 * Used by both sip-gateway.js (at call teardown / live meter) and Next.js Admin APIs.
 */

const DEFAULT_USD_TO_NPR = Number(process.env.USD_TO_NPR_RATE || 136) || 136;

// Approximate public API rates in USD per 1M tokens (or per unit for STT/TTS).
// Admins can calibrate USD->NPR and fallback rates from the Super Admin Digital Meter.
const MODEL_RATES_USD_PER_1M = {
  // Gemini Live / Realtime Native Audio
  'gemini-live': { textIn: 0.5, audioIn: 3.0, textOut: 2.0, audioOut: 12.0, blendedIn: 2.2, blendedOut: 10.0 },
  // Gemini 2.5 Flash
  'gemini-2.5-flash': { textIn: 0.3, audioIn: 1.0, textOut: 2.5, audioOut: 2.5, blendedIn: 0.3, blendedOut: 2.5 },
  // Gemini 2.5 Flash-Lite / 2.0 Flash
  'gemini-2.5-flash-lite': { textIn: 0.1, audioIn: 0.3, textOut: 0.4, audioOut: 0.4, blendedIn: 0.1, blendedOut: 0.4 },
  'gemini-2.0-flash': { textIn: 0.1, audioIn: 0.7, textOut: 0.4, audioOut: 0.4, blendedIn: 0.1, blendedOut: 0.4 },
  // Gemini 3.x Flash fallback estimate
  'gemini-3-flash': { textIn: 0.3, audioIn: 1.0, textOut: 2.5, audioOut: 2.5, blendedIn: 0.3, blendedOut: 2.5 },
  // OpenAI / Groq
  'gpt-4o-mini': { textIn: 0.15, audioIn: 0.15, textOut: 0.6, audioOut: 0.6, blendedIn: 0.15, blendedOut: 0.6 },
  groq: { textIn: 0.15, audioIn: 0.15, textOut: 0.45, audioOut: 0.45, blendedIn: 0.15, blendedOut: 0.45 },
};

function resolveRateBucket(modelName = '', engine = 'cascade') {
  const m = String(modelName || '').toLowerCase();
  if (engine === 'rapidx' || m.includes('live') || m.includes('native-audio') || m.includes('gemini-4')) {
    return MODEL_RATES_USD_PER_1M['gemini-live'];
  }
  if (m.includes('flash-lite') || m.includes('2.0-flash-lite')) {
    return MODEL_RATES_USD_PER_1M['gemini-2.5-flash-lite'];
  }
  if (m.includes('2.0-flash')) {
    return MODEL_RATES_USD_PER_1M['gemini-2.0-flash'];
  }
  if (m.includes('3.0-flash') || m.includes('3.8-flash') || m.includes('gemini-3')) {
    return MODEL_RATES_USD_PER_1M['gemini-3-flash'];
  }
  if (m.includes('gpt-')) {
    return MODEL_RATES_USD_PER_1M['gpt-4o-mini'];
  }
  if (m.includes('groq') || m.includes('llama') || m.includes('oss')) {
    return MODEL_RATES_USD_PER_1M.groq;
  }
  return MODEL_RATES_USD_PER_1M['gemini-2.5-flash'];
}

/**
 * Estimates total API cost in USD and NPR for a call.
 * Uses actual token counts (`usageMetadata`) when available, plus STT/TTS usage for cascade,
 * and falls back to duration-based estimation if no token telemetry was captured.
 */
function estimateCallApiCost({
  engine = 'cascade',
  model = '',
  durationSeconds = 0,
  inputTokens = 0,
  outputTokens = 0,
  textInputTokens = 0,
  audioInputTokens = 0,
  textOutputTokens = 0,
  audioOutputTokens = 0,
  sttSeconds = 0,
  ttsChars = 0,
  sttProvider = 'groq',
  ttsProvider = 'google',
  usdToNpr = DEFAULT_USD_TO_NPR,
  overrideCostPerMinuteNpr = 0,
} = {}) {
  const rate = resolveRateBucket(model, engine);
  const fx = Number(usdToNpr) > 0 ? Number(usdToNpr) : DEFAULT_USD_TO_NPR;

  let llmUsd = 0;
  const hasModalSplit = textInputTokens > 0 || audioInputTokens > 0 || textOutputTokens > 0 || audioOutputTokens > 0;
  if (hasModalSplit) {
    llmUsd =
      (textInputTokens * rate.textIn +
        audioInputTokens * rate.audioIn +
        textOutputTokens * rate.textOut +
        audioOutputTokens * rate.audioOut) /
      1_000_000;
  } else if (inputTokens > 0 || outputTokens > 0) {
    llmUsd = (inputTokens * rate.blendedIn + outputTokens * rate.blendedOut) / 1_000_000;
  } else if (durationSeconds > 0) {
    if (overrideCostPerMinuteNpr > 0) {
      const npr = Number(((durationSeconds / 60) * overrideCostPerMinuteNpr).toFixed(2));
      return {
        usd: Number((npr / fx).toFixed(5)),
        npr,
        usdToNpr: fx,
        source: 'configured-per-minute',
      };
    }
    // Conservative fallback when a call closed before Gemini emitted usageMetadata
    if (engine === 'rapidx') {
      // ~25 audio tokens/s in + ~12 audio tokens/s out + ~2,500 KB prompt tokens
      const estAudioIn = durationSeconds * 25;
      const estAudioOut = Math.round(durationSeconds * 0.45) * 25;
      const estTextIn = 2500;
      llmUsd =
        (estTextIn * rate.textIn + estAudioIn * rate.audioIn + estAudioOut * rate.audioOut) / 1_000_000;
    } else {
      const turns = Math.max(1, Math.round(durationSeconds / 15));
      llmUsd = ((turns * 1800) * rate.blendedIn + (turns * 70) * rate.blendedOut) / 1_000_000;
    }
  }

  let sttUsd = 0;
  if (engine !== 'rapidx' && sttSeconds > 0) {
    const s = String(sttProvider || '').toLowerCase();
    const perMin = s.includes('google') ? 0.016 : s.includes('openai') ? 0.006 : 0.00185; // Groq Whisper default
    sttUsd = (sttSeconds / 60) * perMin;
  }

  let ttsUsd = 0;
  if (engine !== 'rapidx' && ttsChars > 0) {
    const t = String(ttsProvider || '').toLowerCase();
    const per1MChars = t.includes('eleven') ? 150 : t.includes('openai') ? 15 : 16; // Google Cloud Neural/WaveNet conservative
    ttsUsd = (ttsChars / 1_000_000) * per1MChars;
  }

  const totalUsd = Number((llmUsd + sttUsd + ttsUsd).toFixed(5));
  const totalNpr = Number((totalUsd * fx).toFixed(2));
  return {
    usd: totalUsd,
    npr: totalNpr,
    usdToNpr: fx,
    source: hasModalSplit || inputTokens > 0 || outputTokens > 0 ? 'usage-metadata' : 'duration-estimate',
  };
}

module.exports = {
  DEFAULT_USD_TO_NPR,
  MODEL_RATES_USD_PER_1M,
  resolveRateBucket,
  estimateCallApiCost,
};
