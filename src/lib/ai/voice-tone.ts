export type VoiceTonePreset = 'neutral' | 'friendly' | 'calm';

export type VoiceToneSettings = {
  label: string;
  rate: number;
  pitch: number;
  breakMs: number;
};

export const VOICE_TONE_PRESETS: Record<VoiceTonePreset, VoiceToneSettings> = {
  neutral: { label: 'Neutral', rate: 100, pitch: 0, breakMs: 350 },
  friendly: { label: 'Friendly', rate: 104, pitch: 0.5, breakMs: 300 },
  calm: { label: 'Calm', rate: 92, pitch: -1, breakMs: 400 },
};

export function getVoiceTonePreset(value: unknown): VoiceTonePreset {
  return typeof value === 'string' && value in VOICE_TONE_PRESETS
    ? (value as VoiceTonePreset)
    : 'neutral';
}

export function normalizeSpeechText(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)|\[([^\]]*)\]\([^)]*\)/g, (_match, alt: string, label: string) =>
      alt || label || ''
    )
    .replace(/(^|\s)(#{1,6})(?=\s|[^\s])/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(?<!\w)[*_~`]+|[*_~`]+(?!\w)/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^\s+|\s+$/g, '');
}

function escapeSsml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatPitch(pitch: number): string {
  if (pitch > 0) return `+${pitch}st`;
  if (pitch < 0) return `${pitch}st`;
  return '0st';
}

export function buildVoiceSsml(text: string, preset: VoiceTonePreset = 'neutral'): string {
  const speechText = normalizeSpeechText(text);
  if (!speechText) return '<speak></speak>';

  const settings = VOICE_TONE_PRESETS[getVoiceTonePreset(preset)];
  const basePitch = settings.pitch === 0 ? -0.5 : settings.pitch;
  const sentences = speechText
    .split(/(?<=[.!?\u0964])\s+/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  const ssml = sentences
    .map((sentence, index) => {
      const hasQuestionMark = sentence.includes('?') || sentence.includes('\u0964');
      const isGreeting =
        /^(hello|hi|hey|good\s+(morning|afternoon|evening)|namaste|नमस्ते)\b/i.test(sentence);
      const pitch = preset === 'friendly' && (isGreeting || hasQuestionMark)
        ? 2
        : basePitch;
      const escaped = escapeSsml(sentence);
      const prosody = `<prosody rate="${settings.rate}%" pitch="${formatPitch(pitch)}">${escaped}</prosody>`;
      return index < sentences.length - 1
        ? `${prosody}<break time="${settings.breakMs}ms"/>`
        : prosody;
    })
    .join('');

  return `<speak>${ssml}</speak>`;
}
