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
 *  3. the client has a Nexus engine assigned (Admin > AI Engines > Client Assignments) -> rapidx
 *  4. env VOICE_ENGINE=rapidx         -> rapidx  (fleet-wide default)
 *  5. otherwise                       -> cascade
 *
 * Credentials, in order: the trunk's own Nexus engine node, the node assigned to the trunk's client,
 * the default active Nexus engine global node (Admin > AI Engines, category REALTIME: encrypted
 * API key, voice, optional model), then the RAPIDX_GEMINI_API_KEY / GEMINI_API_KEY env vars.
 * With no key anywhere the call runs on cascade so it is never dead.
 */
const rapidx = require('./rapidx/engine');

const ENGINES = Object.freeze({ CASCADE: 'cascade', RAPIDX: rapidx.ENGINE_ID });
const RAPIDX_BOT_PROVIDER = 'RAPIDX';
const REALTIME_CATEGORY = 'REALTIME';

function wantsRapidX(trunk, env = process.env, { orgAssigned = false } = {}) {
  const provider = String((trunk && trunk.botProvider) || '').toUpperCase();
  if (provider === RAPIDX_BOT_PROVIDER) return true;
  if (provider === 'CASCADE') return false;
  if (orgAssigned) return true;
  return String(env.VOICE_ENGINE || '').toLowerCase() === ENGINES.RAPIDX;
}

/**
 * The Nexus engine assigned to a client in Admin > AI Engines > Client Assignments
 * (an OrganizationAiNode row of type REALTIME), or null.
 */
async function loadOrgRealtimeAssignment({ prisma, trunk, logger = console } = {}) {
  const organizationId = trunk && trunk.organizationId;
  if (!organizationId || !prisma || !prisma.organizationAiNode) return null;
  try {
    return await prisma.organizationAiNode.findFirst({
      where: { organizationId, nodeType: REALTIME_CATEGORY },
      orderBy: { updatedAt: 'desc' },
    });
  } catch (err) {
    logger.warn(`[VOICE ENGINE] Could not read the client's Nexus engine assignment (${err.message}).`);
    return null;
  }
}

/** Reads the Nexus engine global node. Returns only defined settings, or null when none is usable. */
async function loadRealtimeNodeConfig({ prisma, trunk, decrypt, orgAssignment = null, logger = console } = {}) {
  try {
    let node = null;
    if (trunk && trunk.aiEngineNodeId) {
      node = await prisma.aIEngineConfig.findFirst({
        where: { id: trunk.aiEngineNodeId, category: REALTIME_CATEGORY, status: 'ACTIVE' },
      });
    }
    if (!node && orgAssignment) {
      // Prefer the live global node (fresh key, voice, model); the client's copy only carries the key.
      node = await prisma.aIEngineConfig.findFirst({
        where: { category: REALTIME_CATEGORY, status: 'ACTIVE', providerName: orgAssignment.nodeName },
        orderBy: { createdAt: 'desc' },
      });
      if (!node && orgAssignment.encryptedAuthToken) {
        node = {
          id: null,
          providerName: orgAssignment.nodeName,
          apiKey: orgAssignment.encryptedAuthToken,
          modelId: orgAssignment.modelId,
          voiceId: null,
        };
      }
    }
    if (!node) {
      node = await prisma.aIEngineConfig.findFirst({
        where: { category: REALTIME_CATEGORY, status: 'ACTIVE' },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      });
    }
    if (!node) return null;
    const rawKey = node.apiKey ? decrypt(node.apiKey) : '';
    // RapidX WebSocket BidiGenerateContent requires a Google AI Studio API key, not a Service Account JSON
    let apiKey = rawKey && !String(rawKey).trim().startsWith('{') ? rawKey : '';
    if (!apiKey && prisma && prisma.aIEngineConfig) {
      const llmNodes = await prisma.aIEngineConfig.findMany({
        where: { category: 'LLM', status: 'ACTIVE' },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        take: 5,
      });
      for (const llmNode of llmNodes) {
        const candidate = llmNode.apiKey ? String(decrypt(llmNode.apiKey) || '').trim() : '';
        if (candidate.startsWith('AIza')) {
          apiKey = candidate;
          break;
        }
      }
    }
    if (!apiKey) {
      logger.warn(`[VOICE ENGINE] Nexus engine node "${node.providerName}" has no readable realtime API key; using env key if set.`);
    }
    const config = {};
    if (node.id) config.nodeId = node.id;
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
function selectVoiceEngine({ trunk, env = process.env, nodeConfig = null, orgAssigned = false, logger = console } = {}) {
  if (!wantsRapidX(trunk, env, { orgAssigned })) return ENGINES.CASCADE;
  const hasKey = Boolean((nodeConfig && nodeConfig.apiKey) || rapidx.readRapidXConfig(env).apiKey);
  if (!hasKey) {
    logger.warn('[VOICE ENGINE] Nexus engine selected but no API key is set; using cascade pipeline.');
    return ENGINES.CASCADE;
  }
  return ENGINES.RAPIDX;
}

/** Full per-call decision: which engine, and the settings the RapidX session should use. */
async function resolveVoiceEngine({ prisma, trunk, decrypt, env = process.env, logger = console } = {}) {
  const orgAssignment = await loadOrgRealtimeAssignment({ prisma, trunk, logger });
  const wants = wantsRapidX(trunk, env, { orgAssigned: Boolean(orgAssignment) });
  const nodeConfig = wants ? await loadRealtimeNodeConfig({ prisma, trunk, decrypt, orgAssignment, logger }) : null;
  const engine = selectVoiceEngine({ trunk, env, nodeConfig, orgAssigned: Boolean(orgAssignment), logger });
  const { nodeId, ...config } = nodeConfig || {};
  return { engine, config: engine === ENGINES.RAPIDX ? config : null, nodeId: nodeId || null };
}

/**
 * The Nexus engine settings a client would get on a call, for browser test calls (no trunk involved):
 * the client's assigned node, else the default active global node, else the env key.
 * @param {{ prisma: any, organizationId?: string | null, decrypt: (payload: string) => string,
 *   env?: Record<string, string | undefined>, logger?: Pick<Console, 'warn' | 'log' | 'error'> }} opts
 * @returns {Promise<{ available: boolean, config: { apiKey: string, model?: string, voiceName?: string, endpoint?: string } | null,
 *   nodeId: string | null }>}
 */
async function resolveNexusForOrganization({ prisma, organizationId, decrypt, env = process.env, logger = console } = {}) {
  const pseudoTrunk = { organizationId: organizationId || null };
  const orgAssignment = await loadOrgRealtimeAssignment({ prisma, trunk: pseudoTrunk, logger });
  const nodeConfig = await loadRealtimeNodeConfig({ prisma, trunk: pseudoTrunk, decrypt, orgAssignment, logger });
  const envConfig = rapidx.readRapidXConfig(env);
  const { nodeId, ...fromNode } = nodeConfig || {};
  const config = {
    apiKey: envConfig.apiKey,
    model: envConfig.model,
    voiceName: envConfig.voiceName,
    endpoint: envConfig.endpoint,
    ...fromNode,
  };
  if (!config.apiKey) return { available: false, config: null, nodeId: null };
  return { available: true, config, nodeId: nodeId || null };
}

module.exports = {
  ENGINES,
  RAPIDX_BOT_PROVIDER,
  REALTIME_CATEGORY,
  wantsRapidX,
  loadOrgRealtimeAssignment,
  loadRealtimeNodeConfig,
  selectVoiceEngine,
  resolveVoiceEngine,
  resolveNexusForOrganization,
  createRapidXSession: rapidx.createRapidXSession,
};
