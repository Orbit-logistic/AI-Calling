/**
 * Voice engine identifiers shared by the admin UI, the API routes and the SIP gateway
 * (voice-engines/index.js).
 *
 * "Nexus engine" is the realtime speech-to-speech option: a global AI node of category REALTIME
 * created in Admin > AI Engines, and a BOT Provider choice on SIP trunks. It sits next to the
 * existing LLM / STT / TTS providers, which are unchanged. The model vendor behind it is never
 * shown on screen.
 */
export const REALTIME_BOT_PROVIDER = 'RAPIDX';
export const REALTIME_CATEGORY = 'REALTIME';
export const TASK_AI_CATEGORY = 'TASK_AI';
export const REALTIME_ENGINE_LABEL = 'Nexus engine';
export const TASK_AI_LABEL = 'Task AI';
export const REALTIME_NODE_BASE_URL = 'nexus://realtime';
export const DEFAULT_REALTIME_VOICE = 'Kore';
export const REALTIME_VOICES = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede', 'Leda', 'Zephyr', 'Orus'] as const;

export const BOT_PROVIDER_LABELS: Record<string, string> = {
  [REALTIME_BOT_PROVIDER]: REALTIME_ENGINE_LABEL,
};

/** Display label for a stored trunk.botProvider value. */
export function getBotProviderLabel(botProvider?: string | null): string {
  if (!botProvider) return 'CUSTOM';
  return BOT_PROVIDER_LABELS[botProvider.toUpperCase()] ?? botProvider;
}

export function isRealtimeBotProvider(botProvider?: string | null): boolean {
  return String(botProvider || '').toUpperCase() === REALTIME_BOT_PROVIDER;
}

export function isRealtimeCategory(category?: string | null): boolean {
  return String(category || '').toUpperCase() === REALTIME_CATEGORY;
}

export function isTaskAiCategory(category?: string | null): boolean {
  return String(category || '').toUpperCase() === TASK_AI_CATEGORY;
}

/** Badge text for a global node card, e.g. "LLM ENGINE", "TASK AI", or "NEXUS ENGINE". */
export function getEngineCategoryLabel(category: string): string {
  if (isRealtimeCategory(category)) return 'NEXUS ENGINE';
  if (isTaskAiCategory(category)) return 'TASK AI';
  return `${category} ENGINE`;
}
