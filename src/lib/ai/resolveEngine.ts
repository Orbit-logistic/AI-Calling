import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';
import { LruTtlCache } from '@/lib/cache/lruCache';

export type EngineCategory = 'LLM' | 'STT' | 'TTS';

const engineConfigCache = new LruTtlCache<string, ResolvedEngineConfig>(200, 30_000);

export function invalidateEngineConfigCache(organizationId?: string): void {
  if (!organizationId) {
    engineConfigCache.clear();
    return;
  }
  for (const cat of ['LLM', 'STT', 'TTS'] as const) {
    engineConfigCache.delete(`${cat}:${organizationId}`);
  }
}

export interface ResolvedEngineConfig {
  baseUrl: string;
  modelId: string;
  apiKey: string;
  provider: string;
  voiceId?: string | null;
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

  const canUseCache =
    !baseUrl && !modelId && !apiKey && !provider && voiceId === undefined;
  const cacheKey = `${category}:${overrides?.organizationId || 'global'}`;
  if (canUseCache) {
    const cached = engineConfigCache.get(cacheKey);
    if (cached) return { ...cached };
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
  if (canUseCache && (resolved.baseUrl || resolved.apiKey)) {
    engineConfigCache.set(cacheKey, resolved);
  }
  return resolved;
}
