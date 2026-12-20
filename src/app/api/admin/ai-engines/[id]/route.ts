import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { encryptSecret } from '@/lib/encryption';
import { requireSuperAdmin } from '@/lib/authorization';
import { REALTIME_CATEGORY, REALTIME_NODE_BASE_URL, TASK_AI_CATEGORY } from '@/lib/ai/voice-engine';
import { invalidateEngineConfigCache } from '@/lib/ai/resolveEngine';

const ENGINE_CATEGORIES = new Set(['LLM', 'STT', 'TTS', REALTIME_CATEGORY, TASK_AI_CATEGORY]);

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  await requireSuperAdmin();
  const { id } = await params;
  const existing = await prisma.aIEngineConfig.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'AI engine source not found.' }, { status: 404 });
  }

  const body = (await request.json()) as {
    providerName?: unknown;
    category?: unknown;
    baseUrl?: unknown;
    modelId?: unknown;
    apiKey?: unknown;
    voiceId?: unknown;
    authType?: unknown;
    authHeaderName?: unknown;
    customHeadersJson?: unknown;
  };
  const providerName = typeof body.providerName === 'string' ? body.providerName.trim() : '';
  const category = typeof body.category === 'string' ? body.category.trim().toUpperCase() : '';
  const isRealtime = category === REALTIME_CATEGORY;
  const authType = typeof body.authType === 'string' ? body.authType.trim().toUpperCase() : '';
  const authHeaderName = typeof body.authHeaderName === 'string' ? body.authHeaderName.trim() : '';
  const customHeadersJson =
    typeof body.customHeadersJson === 'string' ? body.customHeadersJson.trim() : undefined;
  const baseUrl = isRealtime
    ? REALTIME_NODE_BASE_URL
    : typeof body.baseUrl === 'string'
      ? body.baseUrl.trim()
      : '';
  const modelId =
    (typeof body.modelId === 'string' ? body.modelId.trim() : '') || (isRealtime ? 'default' : '');
  const voiceId = typeof body.voiceId === 'string' ? body.voiceId.trim() : '';
  const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';

  if (!providerName || providerName.length > 120) {
    return NextResponse.json({ error: 'Enter a node name up to 120 characters.' }, { status: 400 });
  }
  if (!ENGINE_CATEGORIES.has(category)) {
    return NextResponse.json(
      { error: 'Choose LLM, STT, TTS, Task AI, or Nexus engine as the engine type.' },
      { status: 400 }
    );
  }
  if (!modelId || modelId.length > 200) {
    return NextResponse.json({ error: 'Enter a model ID up to 200 characters.' }, { status: 400 });
  }

  if (!isRealtime) {
    let endpoint: URL;
    try {
      endpoint = new URL(baseUrl);
    } catch {
      return NextResponse.json({ error: 'Enter a valid engine endpoint URL.' }, { status: 400 });
    }
    if (endpoint.protocol !== 'https:' && endpoint.protocol !== 'http:') {
      return NextResponse.json({ error: 'Engine endpoints must use HTTP or HTTPS.' }, { status: 400 });
    }
  }

  const encryptedApiKey = apiKey ? encryptSecret(apiKey) : undefined;
  const updated = await prisma.$transaction(async (transaction) => {
    const node = await transaction.aIEngineConfig.update({
      where: { id },
      data: {
        providerName,
        category,
        baseUrl,
        modelId,
        ...(isRealtime && voiceId ? { voiceId } : {}),
        ...(authType ? { authType } : {}),
        ...(body.authHeaderName !== undefined ? { authHeaderName: authHeaderName || null } : {}),
        ...(customHeadersJson !== undefined ? { customHeadersJson: customHeadersJson || null } : {}),
        ...(encryptedApiKey
          ? {
              apiKey: encryptedApiKey,
              ...(existing.authType === 'NONE' && !authType ? { authType: 'BEARER_TOKEN' } : {}),
            }
          : {}),
        ...(category !== existing.category ? { isDefault: false } : {}),
      },
    });

    await transaction.organizationAiNode.updateMany({
      where: {
        nodeType: existing.category,
        nodeName: existing.providerName,
        baseUrl: existing.baseUrl,
        ...(existing.category === TASK_AI_CATEGORY ? { encryptedAuthToken: existing.apiKey || null } : {}),
      },
      data: {
        nodeType: category,
        nodeName: providerName,
        baseUrl,
        modelId,
        encryptedAuthToken: encryptedApiKey || existing.apiKey || null,
      },
    });

    return node;
  });

  invalidateEngineConfigCache();

  return NextResponse.json({
    ...updated,
    apiKey: updated.apiKey ? '********' : '',
  });
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  await requireSuperAdmin();
  const { id } = await params;
  const existing = await prisma.aIEngineConfig.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'AI engine source not found.' }, { status: 404 });
  }

  const [
    organizationBindings,
    trunkLlmBindings,
    trunkSttBindings,
    trunkTtsBindings,
    deletedNode,
  ] = await prisma.$transaction([
    prisma.organizationAiNode.deleteMany({
      where: {
        nodeType: existing.category,
        nodeName: existing.providerName,
        baseUrl: existing.baseUrl,
      },
    }),
    prisma.organizationSipTrunk.updateMany({
      where: { aiEngineNodeId: id },
      data: { aiEngineNodeId: null },
    }),
    prisma.organizationSipTrunk.updateMany({
      where: { sttNodeId: id },
      data: { sttNodeId: null },
    }),
    prisma.organizationSipTrunk.updateMany({
      where: { ttsNodeId: id },
      data: { ttsNodeId: null },
    }),
    prisma.aIEngineConfig.delete({ where: { id } }),
  ]);

  return NextResponse.json({
    success: true,
    removedAssignments:
      organizationBindings.count +
      trunkLlmBindings.count +
      trunkSttBindings.count +
      trunkTtsBindings.count,
    deletedId: deletedNode.id,
  });
}
