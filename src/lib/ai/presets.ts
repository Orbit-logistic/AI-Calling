export type TaskAiProtocol = 'OPENAI_COMPATIBLE' | 'ANTHROPIC' | 'GEMINI';

export interface AiEnginePreset {
  key: string;
  label: string;
  name: string;
  category: 'LLM' | 'STT' | 'TTS' | 'REALTIME' | 'TASK_AI';
  endpoint: string;
  modelId: string;
  protocol?: TaskAiProtocol;
  authType?: 'BEARER_TOKEN' | 'API_KEY_HEADER' | 'NONE';
  authHeaderName?: string;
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
    key: 'task_freeai',
    label: 'FreeAI (OpenAI-compatible, Free)',
    name: 'FreeAI Task AI',
    category: 'TASK_AI',
    endpoint: 'https://www.freeai.com/api/v1',
    modelId: 'auto/chat:free',
    protocol: 'OPENAI_COMPATIBLE',
    authType: 'BEARER_TOKEN',
  },
  {
    key: 'task_openai',
    label: 'OpenAI GPT (Task AI)',
    name: 'OpenAI GPT Task AI',
    category: 'TASK_AI',
    endpoint: 'https://api.openai.com/v1',
    modelId: 'gpt-4o-mini',
    protocol: 'OPENAI_COMPATIBLE',
    authType: 'BEARER_TOKEN',
  },
  {
    key: 'task_claude',
    label: 'Anthropic Claude (Task AI)',
    name: 'Anthropic Claude Task AI',
    category: 'TASK_AI',
    endpoint: 'https://api.anthropic.com/v1',
    modelId: 'claude-3-5-sonnet-latest',
    protocol: 'ANTHROPIC',
    authType: 'API_KEY_HEADER',
    authHeaderName: 'x-api-key',
  },
  {
    key: 'task_grok',
    label: 'xAI Grok (Task AI)',
    name: 'xAI Grok Task AI',
    category: 'TASK_AI',
    endpoint: 'https://api.x.ai/v1',
    modelId: 'grok-3-mini',
    protocol: 'OPENAI_COMPATIBLE',
    authType: 'BEARER_TOKEN',
  },
  {
    key: 'task_groq',
    label: 'Groq (Task AI, Fast)',
    name: 'Groq Task AI',
    category: 'TASK_AI',
    endpoint: 'https://api.groq.com/openai/v1',
    modelId: 'llama-3.3-70b-versatile',
    protocol: 'OPENAI_COMPATIBLE',
    authType: 'BEARER_TOKEN',
  },
  {
    key: 'task_gemini',
    label: 'Google Gemini REST (Task AI)',
    name: 'Gemini REST Task AI',
    category: 'TASK_AI',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta',
    modelId: 'gemini-2.5-flash',
    protocol: 'GEMINI',
    authType: 'API_KEY_HEADER',
    authHeaderName: 'x-goog-api-key',
  },
  {
    key: 'task_deepseek',
    label: 'DeepSeek (Task AI)',
    name: 'DeepSeek Task AI',
    category: 'TASK_AI',
    endpoint: 'https://api.deepseek.com/v1',
    modelId: 'deepseek-chat',
    protocol: 'OPENAI_COMPATIBLE',
    authType: 'BEARER_TOKEN',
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
