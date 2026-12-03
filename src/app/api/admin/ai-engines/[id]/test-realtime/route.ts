import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';
import { requireSuperAdmin, withAuth } from '@/lib/authorization';
import { isRealtimeCategory } from '@/lib/ai/voice-engine';
import { testRealtimeConnection } from '../../../../../../../voice-engines/rapidx/connection-test';

/**
 * POST /api/admin/ai-engines/:id/test-realtime
 * Runs a live test of a saved Nexus engine node: opens a real session with its saved key, model and
 * voice, asks for one spoken sentence and reports latency. Never returns the API key.
 */
async function testNexusEngine(_req: Request, ...args: unknown[]) {
  await requireSuperAdmin();
  const { id } = await (args[0] as { params: Promise<{ id: string }> }).params;
  const node = await prisma.aIEngineConfig.findUnique({ where: { id } });
  if (!node) return NextResponse.json({ ok: false, message: 'AI engine source not found.' }, { status: 404 });
  if (!isRealtimeCategory(node.category)) {
    return NextResponse.json({ ok: false, message: 'This node is not a Nexus engine node.' }, { status: 400 });
  }

  let apiKey = '';
  try {
    apiKey = node.apiKey ? decryptSecret(node.apiKey) : '';
  } catch {
    return NextResponse.json({
      ok: false,
      stage: 'config',
      message: 'The saved key cannot be read. Edit the node and enter the API key again.',
    });
  }

  const result = await testRealtimeConnection({
    apiKey,
    model: node.modelId,
    voiceName: node.voiceId || undefined,
  });
  return NextResponse.json(result);
}

export const POST = withAuth(testNexusEngine);
