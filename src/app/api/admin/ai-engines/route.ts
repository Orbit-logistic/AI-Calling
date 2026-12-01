import { requireSuperAdmin, withAuth } from '@/lib/authorization';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { encryptSecret } from '@/lib/encryption';

export async function GET() {
  await requireSuperAdmin();
  const engines = await prisma.aIEngineConfig.findMany({
    orderBy: { createdAt: 'desc' },
  });

  // Mask API keys before sending to client
  const maskedEngines = engines.map((engine) => ({
    ...engine,
    apiKey: engine.apiKey ? '********' : '',
  }));

  return NextResponse.json(maskedEngines);
}

async function createEngine(req: Request) {
  await requireSuperAdmin();
  const data = await req.json();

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
