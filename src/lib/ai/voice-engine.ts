/**
 * Voice engine identifiers shared by the admin UI and the SIP gateway (voice-engines/index.js).
 *
 * "RapidX engine" is the realtime speech-to-speech option, offered next to the existing cascade
 * providers. The model vendor behind it (Google / Gemini) is never shown on screen.
 */
export const REALTIME_BOT_PROVIDER = 'RAPIDX';

export const REALTIME_ENGINE_LABEL = 'RapidX engine';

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
