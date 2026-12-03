'use strict';

/**
 * Voice engine registry for the SIP gateway.
 *
 *  - 'cascade' (default): per-turn STT -> LLM -> TTS through the Next.js /api/proxy/* routes.
 *  - 'rapidx': RapidX engine (shown in the admin UI as "Nexus engine"), a realtime
 *    speech-to-speech streaming session (./rapidx).
 *
 * Selection, per call:
 *  1. trunk.botProvider === 'RAPIDX'  -> rapidx  (BOT Provider "Nexus engine" on the SIP trunk)
 *  2. trunk.botProvider === 'CASCADE' -> cascade (explicit opt-out)
 *  3. env VOICE_ENGINE=rapidx         -> rapidx  (fleet-wide default)
 *  4. otherwise                       -> cascade
 *
 * Credentials, in order: the Nexus engine global node (Admin > AI Engines, category REALTIME:
 * encrypted API key, voice, optional model), then the RAPIDX_GEMINI_API_KEY / GEMINI_API_KEY env vars.
 * With no key anywhere the call runs on cascade so it is never dead.
 */
const rapidx = require('./rapidx/engine');

const ENGINES = Object.freeze({ CASCADE: 'cascade', RAPIDX: rapidx.ENGINE_ID });
const RAPIDX_BOT_PROVIDER = 'RAPIDX';
const REALTIME_CATEGORY = 'REALTIME';

function wantsRapidX(trunk, env = process.env) {
  const provider = String((trunk && trunk.botProvider) || '').toUpperCase();
  if (provider === RAPIDX_BOT_PROVIDER) return true;
  if (provider === 'CASCADE') return false;
  return String(env.VOICE_ENGINE || '').toLowerCase() === ENGINES.RAPIDX;
}

/** Reads the Nexus engine global node. Returns only defined settings, or null when none is usable. */
async function loadRealtimeNodeConfig({ prisma, trunk, decrypt, logger = console } = {}) {
  try {
    let node = null;
    if (trunk && trunk.aiEngineNodeId) {
      node = await prisma.aIEngineConfig.findFirst({
        where: { id: trunk.aiEngineNodeId, category: REALTIME_CATEGORY, status: 'ACTIVE' },
      });
    }
    if (!node) {
      node = await prisma.aIEngineConfig.findFirst({
        where: { category: REALTIME_CATEGORY, status: 'ACTIVE' },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      });
    }
    if (!node) return null;
    const apiKey = node.apiKey ? decrypt(node.apiKey) : '';
    if (!apiKey) {
      logger.warn(`[VOICE ENGINE] Nexus engine node "${node.providerName}" has no readable API key; using env key if set.`);
    }
    const config = { nodeId: node.id };
    if (apiKey) config.apiKey = apiKey;
    if (node.modelId && node.modelId !== 'default') config.model = node.modelId;
    if (node.voiceId) config.voiceName = node.voiceId;
    return config;
  } catch (err) {
    logger.warn(`[VOICE ENGINE] Could not read the Nexus engine node (${err.message}); using env settings.`);
    return null;
  }
}

/**
 * Picks the engine for a call.
 * @param {{ trunk?: object|null, env?: object, nodeConfig?: object|null, logger?: object }} opts
 */
function selectVoiceEngine({ trunk, env = process.env, nodeConfig = null, logger = console } = {}) {
  if (!wantsRapidX(trunk, env)) return ENGINES.CASCADE;
  const hasKey = Boolean((nodeConfig && nodeConfig.apiKey) || rapidx.readRapidXConfig(env).apiKey);
  if (!hasKey) {
    logger.warn('[VOICE ENGINE] Nexus engine selected but no API key is set; using cascade pipeline.');
    return ENGINES.CASCADE;
  }
  return ENGINES.RAPIDX;
}

/** Full per-call decision: which engine, and the settings the RapidX session should use. */
async function resolveVoiceEngine({ prisma, trunk, decrypt, env = process.env, logger = console } = {}) {
  const nodeConfig = wantsRapidX(trunk, env) ? await loadRealtimeNodeConfig({ prisma, trunk, decrypt, logger }) : null;
  const engine = selectVoiceEngine({ trunk, env, nodeConfig, logger });
  const { nodeId, ...config } = nodeConfig || {};
  return { engine, config: engine === ENGINES.RAPIDX ? config : null, nodeId: nodeId || null };
}

module.exports = {
  ENGINES,
  RAPIDX_BOT_PROVIDER,
  REALTIME_CATEGORY,
  wantsRapidX,
  loadRealtimeNodeConfig,
  selectVoiceEngine,
  resolveVoiceEngine,
  createRapidXSession: rapidx.createRapidXSession,
};
