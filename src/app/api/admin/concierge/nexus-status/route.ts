import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/authorization';
import { resolveConciergeRealtimeEngine } from '@/lib/ai/concierge-config';
import { REALTIME_CATEGORY } from '@/lib/ai/voice-engine';

export async function GET() {
  await requireSuperAdmin();
  const [resolvedRealtime, globalNodes, conciergeNodes] = await Promise.all([
    resolveConciergeRealtimeEngine(),
    prisma.aIEngineConfig.findMany({
      where: { category: REALTIME_CATEGORY },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        providerName: true,
        modelId: true,
        voiceId: true,
        isDefault: true,
        status: true,
      },
    }),
    prisma.conciergeProviderConfig.findMany({
      where: { category: REALTIME_CATEGORY, isActive: true },
      orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
      select: {
        id: true,
        providerName: true,
        modelId: true,
        voiceId: true,
        isDefault: true,
        isActive: true,
      },
    }),
  ]);

  return NextResponse.json({
    connected: Boolean(resolvedRealtime?.apiKey),
    activeProvider: resolvedRealtime?.provider || null,
    activeVoice: resolvedRealtime?.voiceId || 'Kore',
    activeModel: resolvedRealtime?.modelId || 'default',
    source: conciergeNodes.length > 0 ? 'CONCIERGE_OVERRIDE' : globalNodes.length > 0 ? 'GLOBAL_NEXUS_ENGINE' : 'ENV_FALLBACK',
    globalNodes,
    conciergeNodes,
  });
}
