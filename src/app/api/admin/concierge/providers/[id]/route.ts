import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/authorization';
import { encryptSecret } from '@/lib/encryption';

import { REALTIME_CATEGORY, REALTIME_NODE_BASE_URL } from '@/lib/ai/voice-engine';

interface RouteContext {
  params: Promise<{ id: string }>;
}

function validateEndpoint(value: unknown, category?: string): string | null {
  if (category === REALTIME_CATEGORY) {
    return REALTIME_NODE_BASE_URL;
  }
  if (typeof value !== 'string' || !value.trim() || value.length > 2048) return null;
  if (value.trim() === REALTIME_NODE_BASE_URL) return REALTIME_NODE_BASE_URL;
  try {
    const url = new URL(value.trim());
    const localHttp =
      process.env.NODE_ENV !== 'production' &&
      url.protocol === 'http:' &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
    if (url.protocol !== 'https:' && !localHttp) return null;
    if (url.username || url.password || url.search || url.hash) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  await requireSuperAdmin();
  const { id } = await params;
  const body = (await request.json()) as {
    category?: unknown;
    providerName?: unknown;
    baseUrl?: unknown;
    modelId?: unknown;
    apiKey?: unknown;
    voiceId?: unknown;
    isDefault?: unknown;
    isActive?: unknown;
  };

  const existing = await prisma.conciergeProviderConfig.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'Concierge provider not found.' }, { status: 404 });
  }

  const category = body.category === undefined
    ? existing.category
    : typeof body.category === 'string'
      ? body.category.trim().toUpperCase()
      : '';
  const providerName =
    body.providerName === undefined
      ? existing.providerName
      : typeof body.providerName === 'string'
        ? body.providerName.trim()
        : '';
  const baseUrl =
    body.baseUrl === undefined
      ? existing.baseUrl
      : validateEndpoint(body.baseUrl, category);
  const modelId =
    body.modelId === undefined
      ? existing.modelId
      : typeof body.modelId === 'string'
        ? body.modelId.trim()
        : '';
  const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
  const voiceId =
    body.voiceId === undefined
      ? existing.voiceId
      : typeof body.voiceId === 'string'
        ? body.voiceId.trim()
        : null;
  const isDefault = body.isDefault === undefined ? existing.isDefault : body.isDefault;
  const isActive = body.isActive === undefined ? existing.isActive : body.isActive;

  if (!new Set(['LLM', 'STT', 'TTS', REALTIME_CATEGORY]).has(category)) {
    return NextResponse.json({ error: 'Choose Nexus Engine (REALTIME), LLM, STT, or TTS as the provider type.' }, { status: 400 });
  }
  if (!providerName || providerName.length > 120) {
    return NextResponse.json({ error: 'Enter a provider name up to 120 characters.' }, { status: 400 });
  }
  if (!baseUrl) {
    return NextResponse.json({ error: 'Enter a valid HTTPS provider endpoint.' }, { status: 400 });
  }
  if (!modelId || modelId.length > 200) {
    return NextResponse.json({ error: 'Enter a model ID up to 200 characters.' }, { status: 400 });
  }
  if (apiKey.length > 4096 || (voiceId && voiceId.length > 256)) {
    return NextResponse.json({ error: 'Provider credentials or voice ID are too long.' }, { status: 400 });
  }
  if (typeof isDefault !== 'boolean' || typeof isActive !== 'boolean') {
    return NextResponse.json({ error: 'Default and active settings must be booleans.' }, { status: 400 });
  }

  let encryptedApiKey: string | undefined;
  try {
    encryptedApiKey = apiKey ? encryptSecret(apiKey) : undefined;
  } catch (error) {
    console.error('[Admin Concierge] Could not encrypt provider credentials:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Provider credentials could not be encrypted.' },
      { status: 500 }
    );
  }

  let updated;
  try {
    updated = await prisma.$transaction(async (transaction) => {
      if (isDefault && isActive) {
        await transaction.conciergeProviderConfig.updateMany({
          where: { category, isDefault: true, id: { not: id } },
          data: { isDefault: false },
        });
      }
      const config = await transaction.conciergeProviderConfig.update({
        where: { id },
        data: {
          category,
          providerName,
          baseUrl,
          modelId,
          voiceId: voiceId || null,
          isDefault: isDefault && isActive,
          isActive,
          ...(encryptedApiKey ? { encryptedApiKey } : {}),
        },
      });
      if ((!isActive || category !== existing.category) && existing.isDefault) {
        const replacement = await transaction.conciergeProviderConfig.findFirst({
          where: { category: existing.category, isActive: true, id: { not: id } },
          orderBy: { updatedAt: 'desc' },
        });
        if (replacement) {
          await transaction.conciergeProviderConfig.update({
            where: { id: replacement.id },
            data: { isDefault: true },
          });
        }
      }
      return config;
    });
  } catch (error) {
    console.error('[Admin Concierge] Could not update provider:', error);
    return NextResponse.json({ error: 'Could not update the concierge provider.' }, { status: 500 });
  }

  return NextResponse.json({
    id: updated.id,
    category: updated.category,
    providerName: updated.providerName,
    baseUrl: updated.baseUrl,
    modelId: updated.modelId,
    hasApiKey: Boolean(updated.encryptedApiKey),
    voiceId: updated.voiceId,
    isDefault: updated.isDefault,
    isActive: updated.isActive,
    createdAt: updated.createdAt,
    updatedAt: updated.updatedAt,
  });
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  await requireSuperAdmin();
  const { id } = await params;
  const existing = await prisma.conciergeProviderConfig.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'Concierge provider not found.' }, { status: 404 });
  }
  await prisma.$transaction(async (transaction) => {
    await transaction.conciergeProviderConfig.delete({ where: { id } });
    if (existing.isDefault) {
      const replacement = await transaction.conciergeProviderConfig.findFirst({
        where: { category: existing.category, isActive: true },
        orderBy: { updatedAt: 'desc' },
      });
      if (replacement) {
        await transaction.conciergeProviderConfig.update({
          where: { id: replacement.id },
          data: { isDefault: true },
        });
      }
    }
  });
  return NextResponse.json({ success: true });
}
