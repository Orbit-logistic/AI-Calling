import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';
import type { EngineCategory, ResolvedEngineConfig } from '@/lib/ai/resolveEngine';

export async function resolveConciergeProvider(
  category: EngineCategory
): Promise<ResolvedEngineConfig | null> {
  let config;
  try {
    config = await prisma.conciergeProviderConfig.findFirst({
      where: { category, isActive: true, isDefault: true },
      orderBy: { updatedAt: 'desc' },
    });
  } catch (error) {
    console.warn(`[Concierge] ${category} provider lookup failed; using configured fallback.`, error);
    return null;
  }

  if (!config) return null;

  return {
    baseUrl: config.baseUrl,
    modelId: config.modelId,
    apiKey: config.encryptedApiKey ? decryptSecret(config.encryptedApiKey) : '',
    provider: config.providerName,
    voiceId: config.voiceId,
  };
}

export async function loadConciergeKnowledge(): Promise<string> {
  let entries;
  try {
    entries = await prisma.conciergeKnowledgeEntry.findMany({
      where: { isActive: true },
      orderBy: { updatedAt: 'desc' },
      take: 20,
      select: { title: true, content: true },
    });
  } catch (error) {
    console.warn('[Concierge] Knowledge base lookup failed; using built-in company context.', error);
    return '';
  }

  let remaining = 24000;
  const sections: string[] = [];
  for (const entry of entries) {
    if (remaining <= 0) break;
    const content = entry.content.slice(0, remaining);
    sections.push(`### ${entry.title}\n${content}`);
    remaining -= content.length;
  }

  return sections.join('\n\n');
}
