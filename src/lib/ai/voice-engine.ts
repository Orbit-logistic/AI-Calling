/**
 * Voice engine identifiers shared by the admin UI and the SIP gateway (voice-engines/index.js).
 *
 * The stored trunk.botProvider value for the realtime speech-to-speech engine is an internal
 * code. On screen it is always shown with a product label (see BOT_PROVIDER_LABELS) so the
 * underlying engine and vendor are never displayed.
 */
export const REALTIME_BOT_PROVIDER = 'RAPIDX';

export const REALTIME_ENGINE_LABEL = 'Nexus Realtime Voice';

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
