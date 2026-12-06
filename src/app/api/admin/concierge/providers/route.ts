import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/authorization';
import { encryptSecret } from '@/lib/encryption';
import { conciergeDatabaseErrorMessage } from '@/lib/ai/concierge-db-error';

import {
  DEFAULT_REALTIME_VOICE,
  REALTIME_CATEGORY,
  REALTIME_NODE_BASE_URL,
} from '@/lib/ai/voice-engine';

const CATEGORIES = new Set(['LLM', 'STT', 'TTS', REALTIME_CATEGORY]);

function toPublicConfig(config: {
  id: string;
  category: string;
  providerName: string;
  baseUrl: string;
  modelId: string;
  encryptedApiKey: string;
  voiceId: string | null;
  isDefault: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: config.id,
    category: config.category,
    providerName: config.providerName,
    baseUrl: config.baseUrl,
    modelId: config.modelId,
    hasApiKey: Boolean(config.encryptedApiKey),
    voiceId: config.voiceId,
    isDefault: config.isDefault,
    isActive: config.isActive,
    createdAt: config.createdAt,
    updatedAt: config.updatedAt,
  };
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

export async function GET() {
  await requireSuperAdmin();
  try {
    const configs = await prisma.conciergeProviderConfig.findMany({
      orderBy: [{ category: 'asc' }, { createdAt: 'desc' }],
    });
    return NextResponse.json(configs.map(toPublicConfig));
  } catch (error) {
    console.error('[Admin Concierge] Could not load providers:', error);
    return NextResponse.json(
      { error: conciergeDatabaseErrorMessage(error, 'Could not load concierge providers.') },
      { status: 503 }
    );
  }
}

export async function POST(request: Request) {
  await requireSuperAdmin();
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
  const category = typeof body.category === 'string' ? body.category.trim().toUpperCase() : '';
  const providerName = typeof body.providerName === 'string' ? body.providerName.trim() : '';
  const baseUrl = validateEndpoint(body.baseUrl, category);
  const modelId =
    typeof body.modelId === 'string' && body.modelId.trim()
      ? body.modelId.trim()
      : category === REALTIME_CATEGORY
        ? 'default'
        : '';
  const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
  const voiceId =
    typeof body.voiceId === 'string' && body.voiceId.trim()
      ? body.voiceId.trim()
      : category === REALTIME_CATEGORY
        ? DEFAULT_REALTIME_VOICE
        : '';

  if (!CATEGORIES.has(category)) {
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
  if (apiKey.length > 4096 || voiceId.length > 256) {
    return NextResponse.json({ error: 'Provider credentials or voice ID are too long.' }, { status: 400 });
  }
  if (body.isDefault !== undefined && typeof body.isDefault !== 'boolean') {
    return NextResponse.json({ error: 'isDefault must be a boolean.' }, { status: 400 });
  }
  if (body.isActive !== undefined && typeof body.isActive !== 'boolean') {
    return NextResponse.json({ error: 'isActive must be a boolean.' }, { status: 400 });
  }

  let encryptedApiKey = '';
  try {
    encryptedApiKey = apiKey ? encryptSecret(apiKey) : '';
  } catch (error) {
    console.error('[Admin Concierge] Could not encrypt provider credentials:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Provider credentials could not be encrypted.' },
      { status: 500 }
    );
  }

  const isActive = body.isActive !== false;
  const isDefault = body.isDefault === true && isActive;
  try {
    const config = await prisma.$transaction(async (transaction) => {
      if (isDefault) {
        await transaction.conciergeProviderConfig.updateMany({
          where: { category, isDefault: true },
          data: { isDefault: false },
        });
      }
      return transaction.conciergeProviderConfig.create({
        data: {
          category,
          providerName,
          baseUrl,
          modelId,
          encryptedApiKey,
          voiceId: voiceId || null,
          isDefault,
          isActive,
        },
      });
    });
    return NextResponse.json(toPublicConfig(config), { status: 201 });
  } catch (error) {
    console.error('[Admin Concierge] Could not save provider:', error);
    return NextResponse.json(
      { error: conciergeDatabaseErrorMessage(error, 'Could not save the concierge provider.') },
      { status: 503 }
    );
  }
}
