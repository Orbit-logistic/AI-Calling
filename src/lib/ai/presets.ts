export interface AiEnginePreset {
  key: string;
  label: string;
  name: string;
  category: 'LLM' | 'STT' | 'TTS' | 'REALTIME';
  endpoint: string;
  modelId: string;
}

export const AI_ENGINE_PRESETS: AiEnginePreset[] = [
  {
    key: 'nexus_engine',
    label: 'Nexus engine (realtime, best quality)',
    name: 'Nexus engine',
    category: 'REALTIME',
    endpoint: 'nexus://realtime',
    modelId: 'default',
  },
  {
    key: 'gemini_llm',
    label: 'Google Gemini (LLM)',
    name: 'Google Gemini (LLM)',
    category: 'LLM',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.0-flash:generateContent',
    modelId: 'gemini-3.0-flash',
  },
  {
    key: 'dialogflow_bot',
    label: 'Google Dialogflow (Bot / CX / ES)',
    name: 'Google Dialogflow',
    category: 'LLM',
    endpoint: 'https://dialogflow.googleapis.com/v2',
    modelId: 'ne',
  },
  {
    key: 'google_stt',
    label: 'Google Cloud Speech-to-Text (STT)',
    name: 'Google Cloud Speech-to-Text (STT)',
    category: 'STT',
    endpoint: 'https://speech.googleapis.com/v1/speech:recognize',
    modelId: 'default',
  },
  {
    key: 'google_tts',
    label: 'Google Cloud Text-to-Speech (TTS)',
    name: 'Google Cloud TTS',
    category: 'TTS',
    endpoint: 'https://texttospeech.googleapis.com/v1/text:synthesize',
    modelId: 'ne-NP',
  },
  {
    key: 'elevenlabs_tts',
    label: 'ElevenLabs Text-to-Speech (TTS)',
    name: 'ElevenLabs TTS',
    category: 'TTS',
    endpoint: 'https://api.elevenlabs.io/v1/text-to-speech',
    modelId: 'eleven_multilingual_v2',
  },
];

export function getPresetByKey(key: string): AiEnginePreset | undefined {
  return AI_ENGINE_PRESETS.find((p) => p.key === key);
}

export interface SavedGlobalNodeSummary {
  id: string;
  category: string;
  providerName: string;
  baseUrl: string;
  modelId: string;
}

export interface AssignedOrgNodeSummary {
  nodeType: string;
  nodeName: string;
  baseUrl: string;
  modelId?: string | null;
}

/**
 * Finds the matching Global Node ID or `preset:<key>` string for an assigned OrganizationAiNode.
 */
export function resolveSelectValueForAssignedNode(
  assigned: AssignedOrgNodeSummary | undefined,
  globalNodes: SavedGlobalNodeSummary[]
): string {
  if (!assigned) return '';
  // Prefer the node with the same name: several nodes of one type can share a base URL
  // (every Nexus engine node uses the same internal address).
  const sameType = globalNodes.filter((g) => g.category === assigned.nodeType);
  const globalMatch =
    sameType.find((g) => g.providerName === assigned.nodeName) ||
    sameType.find((g) => g.baseUrl === assigned.baseUrl);
  if (globalMatch) return globalMatch.id;

  const presetMatch = AI_ENGINE_PRESETS.find(
    (p) =>
      p.category === assigned.nodeType &&
      (p.name === assigned.nodeName || p.endpoint === assigned.baseUrl)
  );
  return presetMatch ? `preset:${presetMatch.key}` : '';
}

export function inferBotProviderFromAssignedNodes(nodes: AssignedOrgNodeSummary[]): string {
  if (nodes.some((n) => n.nodeType === 'REALTIME')) return 'RAPIDX';
  const combined = nodes.map((n) => `${n.nodeName} ${n.baseUrl}`).join(' ').toLowerCase();
  if (combined.includes('dialogflow')) return 'DIALOGFLOW';
  if (combined.includes('googleapis.com') || combined.includes('google') || combined.includes('gemini')) {
    return 'GOOGLE_CLOUD';
  }
  if (combined.includes('openai')) return 'OPENAI';
  if (combined.includes('elevenlabs')) return 'ELEVENLABS';
  if (combined.includes('retell')) return 'RETELL';
  return nodes.length > 0 ? 'CUSTOM' : '';
}
