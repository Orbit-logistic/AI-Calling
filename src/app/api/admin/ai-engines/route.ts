import { requireSuperAdmin, withAuth } from '@/lib/authorization';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { decryptSecret, encryptSecret } from '@/lib/encryption';
import {
  DEFAULT_REALTIME_VOICE,
  REALTIME_CATEGORY,
  REALTIME_NODE_BASE_URL,
  TASK_AI_CATEGORY,
  isRealtimeCategory,
  isTaskAiCategory,
} from '@/lib/ai/voice-engine';

export async function GET() {
  await requireSuperAdmin();
  const engines = await prisma.aIEngineConfig.findMany({
    orderBy: { createdAt: 'desc' },
  });

  // Mask API keys before sending to client
  const maskedEngines = engines.map((engine) => {
    let hasReadableKey = !engine.apiKey;
    if (engine.apiKey) {
      try {
        hasReadableKey = Boolean(decryptSecret(engine.apiKey).trim());
      } catch {
        hasReadableKey = false;
      }
    }
    return {
      ...engine,
      apiKey: engine.apiKey ? '********' : '',
      hasReadableKey,
    };
  });

  return NextResponse.json(maskedEngines);
}

async function createEngine(req: Request) {
  await requireSuperAdmin();
  const data = await req.json();

  // Nexus engine (realtime voice): fixed internal endpoint, key required, voice instead of URL/model.
  const isRealtime = isRealtimeCategory(data.category);
  if (isRealtime) {
    if (!data.apiKey || !String(data.apiKey).trim()) {
      return NextResponse.json({ error: 'An API key is required for the Nexus engine.' }, { status: 400 });
    }
    data.category = REALTIME_CATEGORY;
    data.baseUrl = REALTIME_NODE_BASE_URL;
    data.voiceId = data.voiceId || DEFAULT_REALTIME_VOICE;
    data.modelId = data.modelId || 'default';
    const existingRealtime = await prisma.aIEngineConfig.count({ where: { category: REALTIME_CATEGORY } });
    if (existingRealtime === 0) data.isDefault = true;
  } else if (isTaskAiCategory(data.category)) {
    data.category = TASK_AI_CATEGORY;
    const existingTaskAi = await prisma.aIEngineConfig.count({ where: { category: TASK_AI_CATEGORY } });
    if (existingTaskAi === 0) data.isDefault = true;
  }

  if (data.isDefault) {
    await prisma.aIEngineConfig.updateMany({
      where: { category: data.category },
      data: { isDefault: false },
    });
  }

  try {
    const engine = await prisma.aIEngineConfig.create({
      data: {
        providerName: data.providerName,
        category: data.category,
        providerType: data.providerType || 'CUSTOM_OPENSOURCE',
        baseUrl: data.baseUrl,
        authType: data.authType || (data.apiKey ? 'BEARER_TOKEN' : 'NONE'),
        authHeaderName: data.authHeaderName || null,
        apiKey: data.apiKey ? encryptSecret(data.apiKey) : '',
        modelId: data.modelId || 'default',
        voiceId: data.voiceId || null,
        customHeadersJson:
          typeof data.customHeadersJson === 'string' && data.customHeadersJson.trim()
            ? data.customHeadersJson.trim()
            : null,
        isDefault: Boolean(data.isDefault),
        status: data.status || 'ACTIVE',
      },
    });
    return NextResponse.json({
      ...engine,
      apiKey: engine.apiKey ? '********' : '',
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Database error';
    console.error('Failed to save AI Engine node:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export const POST = withAuth(createEngine);
