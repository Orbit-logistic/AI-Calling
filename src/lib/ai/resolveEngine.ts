import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';

export type EngineCategory = 'LLM' | 'STT' | 'TTS';

export interface ResolvedEngineConfig {
  baseUrl: string;
  modelId: string;
  apiKey: string;
  provider: string;
  voiceId?: string | null;
}

const ENGINE_CACHE_TTL_MS = 30_000;
const ENGINE_CACHE_MAX = 150;
const engineConfigCache = new Map<string, { value: ResolvedEngineConfig; expiresAt: number }>();

export function clearEngineConfigCache(organizationId?: string) {
  if (!organizationId) {
    engineConfigCache.clear();
    return;
  }
  for (const key of engineConfigCache.keys()) {
    if (key.endsWith(`:${organizationId}`)) engineConfigCache.delete(key);
  }
}

function safeDecrypt(encrypted?: string | null): string {
  if (!encrypted) return '';
  try {
    return decryptSecret(encrypted);
  } catch {
    // Fallback in case a legacy key or raw Service Account JSON was stored unencrypted
    if (encrypted.trim().startsWith('{')) return encrypted;
    return encrypted.includes(':') ? '' : encrypted;
  }
}

/**
 * Resolves the active AI engine configuration for a given category and optional organization.
 * Checks organization-assigned nodes first (hydrating API keys from global nodes if needed),
 * then falls back to the active/default global AI engine config.
 */
export async function resolveEngineConfig(
  category: EngineCategory,
  overrides?: {
    organizationId?: string;
    provider?: string;
    endpoint?: string;
    baseUrl?: string;
    modelId?: string;
    apiKey?: string;
    voiceId?: string;
  }
): Promise<ResolvedEngineConfig> {
  let baseUrl = overrides?.endpoint || overrides?.baseUrl || '';
  let modelId = overrides?.modelId || '';
  let apiKey = overrides?.apiKey || '';
  let provider = overrides?.provider || '';
  let voiceId: string | null | undefined = overrides?.voiceId;

  const canCache = !baseUrl && !apiKey && !overrides?.provider;
  const cacheKey = `${category}:${overrides?.organizationId || 'global'}`;
  if (canCache) {
    const hit = engineConfigCache.get(cacheKey);
    if (hit && Date.now() < hit.expiresAt) {
      // Refresh LRU order
      engineConfigCache.delete(cacheKey);
      engineConfigCache.set(cacheKey, hit);
      return { ...hit.value };
    }
  }

  if (!baseUrl) {
    try {
      if (overrides?.organizationId) {
        const orgNode = await prisma.organizationAiNode.findFirst({
          where: { organizationId: overrides.organizationId, nodeType: category },
        });
        if (orgNode) {
          baseUrl = orgNode.baseUrl;
          modelId = modelId || orgNode.modelId || '';
          provider = provider || orgNode.nodeName;
          if (!apiKey && orgNode.encryptedAuthToken) {
            apiKey = safeDecrypt(orgNode.encryptedAuthToken);
          }

          // Organization nodes do not store voice IDs, so hydrate them even when
          // the organization already has its own API key.
          const matchedGlobal = await prisma.aIEngineConfig.findFirst({
            where: {
              category,
              OR: [{ providerName: orgNode.nodeName }, { baseUrl: orgNode.baseUrl }],
            },
            orderBy: { createdAt: 'desc' },
          });
          if (matchedGlobal) {
            if (!apiKey) apiKey = safeDecrypt(matchedGlobal.apiKey);
            voiceId = voiceId ?? matchedGlobal.voiceId;
          }
        }
      }

      if (!baseUrl) {
        const globalNode = await prisma.aIEngineConfig.findFirst({
          where: { category, status: 'ACTIVE' },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        });
        if (globalNode) {
          baseUrl = globalNode.baseUrl;
          modelId = modelId || globalNode.modelId || '';
          provider = provider || globalNode.providerName;
          voiceId = voiceId ?? globalNode.voiceId;
          if (!apiKey && globalNode.apiKey) {
            apiKey = safeDecrypt(globalNode.apiKey);
          }
        }
      }

      // Fallback to SIP Trunk Bot Credentials (e.g., Google Service Account JSON uploaded in Bot Conf.)
      if (!apiKey && overrides?.organizationId) {
        const trunkWithCreds = await prisma.organizationSipTrunk.findFirst({
          where: {
            organizationId: overrides.organizationId,
            encryptedCredentialsJson: { not: null },
          },
          orderBy: { updatedAt: 'desc' },
          select: { encryptedCredentialsJson: true },
        });
        if (trunkWithCreds?.encryptedCredentialsJson) {
          apiKey = safeDecrypt(trunkWithCreds.encryptedCredentialsJson);
        }
      }
    } catch (dbErr) {
      console.warn(`${category} config DB lookup failed, falling back to env:`, dbErr);
    }
  }

  const resolved = { baseUrl, modelId, apiKey, provider, voiceId };
  if (canCache && baseUrl) {
    if (engineConfigCache.size >= ENGINE_CACHE_MAX) {
      const oldestKey = engineConfigCache.keys().next().value;
      if (oldestKey) engineConfigCache.delete(oldestKey);
    }
    engineConfigCache.set(cacheKey, {
      value: resolved,
      expiresAt: Date.now() + ENGINE_CACHE_TTL_MS,
    });
  }
  return resolved;
}
