import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';
import { requireSuperAdmin, withAuth } from '@/lib/authorization';
import { resolveNexusForOrganization } from '../../../../../../voice-engines';
import { runRealtimeTurn } from '../../../../../../voice-engines/rapidx/turn';

/**
 * Nexus engine turns for the Voice Agent Call Simulator, so a browser test is spoken by the live
 * model's own voice (not the classic STT -> LLM -> TTS pipeline).
 *
 * GET  ?organizationId=  -> { available }: whether that client's calls would run on a Nexus engine key.
 * POST { organizationId?, greeting? | audioPcm16kBase64?, history?, knowledgeContext? }
 *      -> { ok, audioWavBase64, userText, agentText, message? }
 */

function safeDecrypt(payload: string): string {
  try {
    return decryptSecret(payload);
  } catch {
    return '';
  }
}

const quiet = { log() {}, warn() {}, error() {} } as unknown as Console;

async function resolveFor(organizationId: string | null) {
  return resolveNexusForOrganization({ prisma, organizationId, decrypt: safeDecrypt, logger: quiet });
}

async function getAvailability(req: Request) {
  await requireSuperAdmin();
  const organizationId = new URL(req.url).searchParams.get('organizationId') || null;
  const { available } = await resolveFor(organizationId);
  return NextResponse.json({ available });
}

type HistoryItem = { role: string; text: string };

async function runTurn(req: Request) {
  await requireSuperAdmin();
  const body = (await req.json().catch(() => null)) as {
    organizationId?: string;
    greeting?: string;
    audioPcm16kBase64?: string;
    history?: HistoryItem[];
    knowledgeContext?: string;
  } | null;
  if (!body) return NextResponse.json({ ok: false, message: 'Invalid request.' }, { status: 400 });

  const organizationId = body.organizationId || null;
  const { available, config } = await resolveFor(organizationId);
  if (!available || !config) {
    return NextResponse.json(
      { ok: false, message: 'No Nexus engine is set up for this client. Add a Nexus engine node in AI Engines.' },
      { status: 409 }
    );
  }

  const organization = organizationId
    ? await prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true } })
    : null;

  let pcm16k: Int16Array | undefined;
  if (body.audioPcm16kBase64) {
    const bytes = Buffer.from(body.audioPcm16kBase64, 'base64');
    pcm16k = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.length / 2));
  }
  const greeting = String(body.greeting || '').trim();
  const text = greeting
    ? `The call has just connected. Greet the caller by saying exactly this, word for word, and nothing else: "${greeting}"`
    : undefined;

  const history = Array.isArray(body.history)
    ? body.history
        .filter((h) => h && typeof h.text === 'string')
        .map((h) => ({ role: h.role === 'user' ? 'user' : 'agent', text: h.text }))
    : [];

  const result = await runRealtimeTurn({
    apiKey: config.apiKey,
    model: config.model,
    voiceName: config.voiceName,
    endpoint: config.endpoint,
    organizationName: organization?.name,
    knowledgeContext: String(body.knowledgeContext || '').slice(0, 20000),
    history,
    text,
    pcm16k,
  });

  if (!result.ok) return NextResponse.json({ ok: false, message: result.message }, { status: 502 });
  return NextResponse.json({
    ok: true,
    audioWavBase64: result.wav!.toString('base64'),
    userText: result.userText,
    agentText: result.agentText,
    audioSeconds: result.audioSeconds,
    firstAudioMs: result.firstAudioMs,
  });
}

export const GET = withAuth(getAvailability);
export const POST = withAuth(runTurn);
