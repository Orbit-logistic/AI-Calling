import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Resolves the assigned AI pipeline for a given organization (tenant).
 * If the tenant has assigned nodes, those are used.
 * Otherwise, it falls back to a global default or throws an error.
 */
export async function resolveVoicePipeline(organizationId: string) {
  // Fetch AI Nodes specifically assigned to this tenant
  const orgNodes = await prisma.organizationAiNode.findMany({
    where: { organizationId }
  });

  const llmNode = orgNodes.find(n => n.nodeType === 'LLM');
  const sttNode = orgNodes.find(n => n.nodeType === 'STT');
  const ttsNode = orgNodes.find(n => n.nodeType === 'TTS');

  const realtimeNode = orgNodes.find(n => n.nodeType === 'REALTIME');

  if (!realtimeNode && (!llmNode || !sttNode || !ttsNode)) {
    throw new Error(`Incomplete AI Pipeline configured for Organization: ${organizationId}. Please contact Super Admin.`);
  }

  // Return the resolved pipeline connection details.
  // The actual voice engine (FreeSWITCH/Asterisk via WebRTC) will use these credentials.
  const pick = (n: typeof llmNode) =>
    n ? { provider: n.nodeName, baseUrl: n.baseUrl, modelId: n.modelId } : null;

  return {
    // Set when the client has a Nexus engine assigned; the SIP gateway then runs calls on it.
    realtime: pick(realtimeNode),
    llm: pick(llmNode),
    stt: pick(sttNode),
    tts: pick(ttsNode),
  };
}
