'use strict';

/**
 * Voice engine registry for the SIP gateway.
 *
 *  - 'cascade' (default): per-turn STT -> LLM -> TTS through the Next.js /api/proxy/* routes.
 *  - 'rapidx': RapidX engine, realtime speech-to-speech streaming session (./rapidx).
 *
 * Selection, per call:
 *  1. trunk.botProvider === 'RAPIDX'  -> rapidx  (set per SIP trunk in Admin > Telephony)
 *  2. trunk.botProvider === 'CASCADE' -> cascade (explicit opt-out)
 *  3. env VOICE_ENGINE=rapidx         -> rapidx  (fleet-wide default)
 *  4. otherwise                       -> cascade
 * RapidX also needs an API key; without one the call falls back to cascade so it is never dead.
 */
const rapidx = require('./rapidx/engine');

const ENGINES = Object.freeze({ CASCADE: 'cascade', RAPIDX: rapidx.ENGINE_ID });
const RAPIDX_BOT_PROVIDER = 'RAPIDX';

function selectVoiceEngine({ trunk, env = process.env, logger = console } = {}) {
  const provider = String((trunk && trunk.botProvider) || '').toUpperCase();
  let wanted = ENGINES.CASCADE;
  if (provider === RAPIDX_BOT_PROVIDER) wanted = ENGINES.RAPIDX;
  else if (provider !== 'CASCADE' && String(env.VOICE_ENGINE || '').toLowerCase() === ENGINES.RAPIDX) {
    wanted = ENGINES.RAPIDX;
  }

  if (wanted === ENGINES.RAPIDX && !rapidx.readRapidXConfig(env).apiKey) {
    logger.warn('[VOICE ENGINE] RapidX engine selected but no API key is set; using cascade pipeline.');
    return ENGINES.CASCADE;
  }
  return wanted;
}

module.exports = {
  ENGINES,
  RAPIDX_BOT_PROVIDER,
  selectVoiceEngine,
  createRapidXSession: rapidx.createRapidXSession,
};
