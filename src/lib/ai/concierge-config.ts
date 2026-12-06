import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';
import type { EngineCategory, ResolvedEngineConfig } from '@/lib/ai/resolveEngine';
import { DEFAULT_REALTIME_VOICE, REALTIME_CATEGORY, REALTIME_ENGINE_LABEL } from '@/lib/ai/voice-engine';

export type ConciergeCategory = EngineCategory | typeof REALTIME_CATEGORY;

function safeDecryptSecret(ciphertext?: string | null): string {
  if (!ciphertext) return '';
  try {
    return decryptSecret(ciphertext);
  } catch {
    if (ciphertext.trim().startsWith('{')) return ciphertext;
    return ciphertext.includes(':') ? '' : ciphertext;
  }
}

export async function resolveConciergeProvider(
  category: ConciergeCategory
): Promise<ResolvedEngineConfig | null> {
  let config;
  try {
    config = await prisma.conciergeProviderConfig.findFirst({
      where: { category, isActive: true, isDefault: true },
      orderBy: { updatedAt: 'desc' },
    });
    if (!config) {
      config = await prisma.conciergeProviderConfig.findFirst({
        where: { category, isActive: true },
        orderBy: { updatedAt: 'desc' },
      });
    }
  } catch (error) {
    console.warn(`[Concierge] ${category} provider lookup failed; using configured fallback.`, error);
    return null;
  }

  if (!config) return null;

  return {
    baseUrl: config.baseUrl,
    modelId: config.modelId,
    apiKey: safeDecryptSecret(config.encryptedApiKey),
    provider: config.providerName,
    voiceId: config.voiceId,
  };
}

/**
 * Resolves the active Nexus Engine (REALTIME) configuration for the public AI Agent.
 * Checks ConciergeProviderConfig('REALTIME') first, then global AIEngineConfig('REALTIME'),
 * then environment fallback.
 */
export async function resolveConciergeRealtimeEngine(): Promise<ResolvedEngineConfig | null> {
  const conciergeRealtime = await resolveConciergeProvider(REALTIME_CATEGORY);
  if (conciergeRealtime?.apiKey) {
    return conciergeRealtime;
  }

  try {
    const globalRealtime = await prisma.aIEngineConfig.findFirst({
      where: { category: REALTIME_CATEGORY, status: 'ACTIVE' },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    if (globalRealtime) {
      const apiKey = safeDecryptSecret(globalRealtime.apiKey);
      if (apiKey) {
        return {
          baseUrl: globalRealtime.baseUrl,
          modelId: globalRealtime.modelId || 'default',
          apiKey,
          provider: globalRealtime.providerName || REALTIME_ENGINE_LABEL,
          voiceId: globalRealtime.voiceId || DEFAULT_REALTIME_VOICE,
        };
      }
    }
  } catch (error) {
    console.warn('[Concierge] Global Nexus engine lookup failed:', error);
  }

  const envKey = process.env.RAPIDX_GEMINI_API_KEY || process.env.GEMINI_API_KEY || '';
  if (envKey) {
    return {
      baseUrl: 'nexus://realtime',
      modelId: 'default',
      apiKey: envKey,
      provider: REALTIME_ENGINE_LABEL,
      voiceId: process.env.RAPIDX_GEMINI_VOICE || DEFAULT_REALTIME_VOICE,
    };
  }

  return null;
}

export async function loadConciergeKnowledge(): Promise<string> {
  let entries;
  try {
    entries = await prisma.conciergeKnowledgeEntry.findMany({
      where: { isActive: true },
      orderBy: { updatedAt: 'desc' },
      take: 30,
      select: { title: true, content: true, sourceType: true, sourceUrl: true, fileName: true },
    });
  } catch (error) {
    // Fallback select for DBs before sourceType/sourceUrl/fileName columns are added
    try {
      entries = (
        await prisma.conciergeKnowledgeEntry.findMany({
          where: { isActive: true },
          orderBy: { updatedAt: 'desc' },
          take: 30,
          select: { title: true, content: true },
        })
      ).map((e) => ({ ...e, sourceType: 'TEXT', sourceUrl: null, fileName: null }));
    } catch (innerErr) {
      console.warn('[Concierge] Knowledge base lookup failed; using built-in company context.', innerErr || error);
      return '';
    }
  }

  let remaining = 36000;
  const sections: string[] = [];
  for (const entry of entries) {
    if (remaining <= 0) break;
    const content = entry.content.slice(0, remaining);
    const sourceMeta =
      entry.sourceType === 'URL' && entry.sourceUrl
        ? ` [Source URL: ${entry.sourceUrl}]`
        : entry.sourceType === 'FILE' && entry.fileName
          ? ` [Attached File: ${entry.fileName}]`
          : '';
    sections.push(`### ${entry.title}${sourceMeta}\n${content}`);
    remaining -= content.length;
  }

  return sections.join('\n\n');
}
