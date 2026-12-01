export const VOICE_CHARACTERS = [
  { id: 'professional', label: 'Professional', style: 0.2, tag: 'seriously' },
  { id: 'friendly', label: 'Warm & friendly', style: 0.35, tag: 'warmly' },
  { id: 'empathetic', label: 'Empathetic', style: 0.35, tag: 'empathetically' },
  { id: 'confident', label: 'Confident', style: 0.4, tag: 'confidently' },
  { id: 'calm', label: 'Calm & patient', style: 0.15, tag: 'patiently' },
  { id: 'energetic', label: 'Upbeat & energetic', style: 0.6, tag: 'excitedly' },
] as const;

export type VoiceCharacter = (typeof VOICE_CHARACTERS)[number]['id'];

export const VOICE_AUDIO_TAGS = [
  'empathetically',
  'confidently',
  'warmly',
  'excitedly',
  'patiently',
  'enthusiastically',
  'seriously',
  'chuckles',
  'laughing',
  'sighs',
] as const;

export interface VoiceLibraryVoice {
  id: string;
  publicOwnerId: string;
  name: string;
  category: string;
  gender: string;
  age: string;
  accent: string;
  description: string;
  descriptive: string;
  useCase: string;
  language: string;
  noticePeriod: number | null;
  previewUrl: string;
}

export interface VoiceProfile {
  voice: VoiceLibraryVoice | null;
  character: VoiceCharacter;
  expressiveMode: boolean;
  audioTags: string[];
  stability: number;
  similarityBoost: number;
  style: number;
  speed: number;
  modelId: string;
  updatedBy: string | null;
  updatedAt: string | null;
}

export const DEFAULT_VOICE_PROFILE: VoiceProfile = {
  voice: null,
  character: 'professional',
  expressiveMode: false,
  audioTags: [],
  stability: 0.5,
  similarityBoost: 0.75,
  style: 0.2,
  speed: 1,
  modelId: 'eleven_multilingual_v2',
  updatedBy: null,
  updatedAt: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown, maxLength = 200): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function clampNumber(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

function normalizeVoice(value: unknown): VoiceLibraryVoice | null {
  if (!isRecord(value)) return null;
  const id = cleanText(value.id, 128);
  const publicOwnerId = cleanText(value.publicOwnerId, 128);
  const name = cleanText(value.name, 120);
  if (!/^[\w-]+$/.test(id) || !/^[\w-]+$/.test(publicOwnerId) || !name) return null;

  const previewUrl = cleanText(value.previewUrl, 2048);
  const safePreviewUrl = previewUrl.startsWith('https://') ? previewUrl : '';
  const noticePeriod =
    typeof value.noticePeriod === 'number' && Number.isFinite(value.noticePeriod)
      ? Math.max(0, Math.floor(value.noticePeriod))
      : null;

  return {
    id,
    publicOwnerId,
    name,
    category: cleanText(value.category, 60),
    gender: cleanText(value.gender, 40),
    age: cleanText(value.age, 40),
    accent: cleanText(value.accent, 80),
    description: cleanText(value.description, 500),
    descriptive: cleanText(value.descriptive, 120),
    useCase: cleanText(value.useCase, 100),
    language: cleanText(value.language, 40),
    noticePeriod,
    previewUrl: safePreviewUrl,
  };
}

export function normalizeVoiceProfile(value: unknown): VoiceProfile {
  if (!isRecord(value)) return { ...DEFAULT_VOICE_PROFILE, audioTags: [] };
  const character = VOICE_CHARACTERS.some((item) => item.id === value.character)
    ? (value.character as VoiceCharacter)
    : DEFAULT_VOICE_PROFILE.character;
  const audioTags = Array.isArray(value.audioTags)
    ? [...new Set(value.audioTags.filter((tag): tag is string =>
        typeof tag === 'string' && (VOICE_AUDIO_TAGS as readonly string[]).includes(tag)
      ))]
    : [];

  return {
    voice: normalizeVoice(value.voice),
    character,
    expressiveMode: value.expressiveMode === true,
    audioTags,
    stability: clampNumber(value.stability, DEFAULT_VOICE_PROFILE.stability),
    similarityBoost: clampNumber(value.similarityBoost, DEFAULT_VOICE_PROFILE.similarityBoost),
    style: clampNumber(value.styleIntensity ?? value.style, DEFAULT_VOICE_PROFILE.style),
    speed:
      typeof value.speed === 'number' && Number.isFinite(value.speed)
        ? Math.min(1.2, Math.max(0.7, value.speed))
        : DEFAULT_VOICE_PROFILE.speed,
    modelId: cleanText(value.modelId, 120) || DEFAULT_VOICE_PROFILE.modelId,
    updatedBy: cleanText(value.updatedByLabel ?? value.updatedBy, 200) || null,
    updatedAt: cleanText(value.updatedAt, 40) || null,
  };
}

export function validateVoiceProfileInput(value: unknown): string | null {
  if (!isRecord(value)) return 'Voice profile must be an object.';
  if (
    !VOICE_CHARACTERS.some((character) => character.id === value.character) ||
    typeof value.expressiveMode !== 'boolean'
  ) {
    return 'Choose a valid voice character and expressive mode.';
  }
  if (
    !['stability', 'similarityBoost', 'style', 'speed'].every((field) => {
      const number = value[field];
      return (
        typeof number === 'number' &&
        Number.isFinite(number) &&
        (field === 'speed' ? number >= 0.7 && number <= 1.2 : number >= 0 && number <= 1)
      );
    })
  ) {
    return 'Voice sliders are outside the allowed ranges.';
  }
  if (
    !Array.isArray(value.audioTags) ||
    value.audioTags.some(
      (tag) => typeof tag !== 'string' || !(VOICE_AUDIO_TAGS as readonly string[]).includes(tag)
    )
  ) {
    return 'One or more audio tags are invalid.';
  }
  if (
    typeof value.modelId !== 'string' ||
    value.modelId.length > 120 ||
    (value.modelId.length > 0 && !/^[\w.-]+$/.test(value.modelId))
  ) {
    return 'The selected voice model is invalid.';
  }
  if (value.voice !== null && normalizeVoice(value.voice) === null) {
    return 'Choose a valid voice from the Voice Library.';
  }
  return null;
}

export function serializeVoiceProfile(profile: VoiceProfile) {
  return {
    voice: profile.voice ? { ...profile.voice } : null,
    character: profile.character,
    expressiveMode: profile.expressiveMode,
    audioTags: [...profile.audioTags],
    stability: profile.stability,
    similarityBoost: profile.similarityBoost,
    style: profile.style,
    speed: profile.speed,
    modelId: profile.modelId,
  };
}

export function voiceProfileFromRecord(value: unknown): VoiceProfile | null {
  if (!isRecord(value)) return null;

  const voice =
    typeof value.voiceId === 'string' && value.voiceId
      ? {
          id: value.voiceId,
          publicOwnerId: typeof value.publicOwnerId === 'string' ? value.publicOwnerId : '',
          name: typeof value.voiceName === 'string' ? value.voiceName : '',
          category: typeof value.category === 'string' ? value.category : '',
          gender: typeof value.gender === 'string' ? value.gender : '',
          age: typeof value.age === 'string' ? value.age : '',
          accent: '',
          description: '',
          descriptive: '',
          useCase: '',
          language: typeof value.language === 'string' ? value.language : '',
          noticePeriod: null,
          previewUrl: typeof value.previewUrl === 'string' ? value.previewUrl : '',
        }
      : null;
  const updatedAt =
    value.updatedAt instanceof Date
      ? value.updatedAt.toISOString()
      : typeof value.updatedAt === 'string'
        ? value.updatedAt
        : null;
  const updatedByUser = isRecord(value.updatedByUser) ? value.updatedByUser : null;
  const updatedBy =
    (updatedByUser && (cleanText(updatedByUser.name, 200) || cleanText(updatedByUser.email, 200))) ||
    (typeof value.updatedBy === 'string' ? value.updatedBy : null);

  return normalizeVoiceProfile({
    voice,
    character: value.voiceCharacter,
    expressiveMode: value.expressiveMode,
    audioTags: value.selectedAudioTags,
    stability: value.stability,
    similarityBoost: value.similarityBoost,
    styleIntensity: value.styleIntensity,
    speed: value.speed,
    modelId: value.modelId,
    updatedByLabel: updatedBy,
    updatedAt,
  });
}

export function stripVoiceAudioTags(text: string): string {
  const tagPattern = new RegExp(`\\[(?:${VOICE_AUDIO_TAGS.join('|')})\\]`, 'gi');
  return text.replace(tagPattern, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').trim();
}

export function filterVoiceAudioTags(
  text: string,
  allowedTags: string[],
  expressiveMode: boolean
): string {
  let retainedTag = false;
  const allowed = new Set(allowedTags);
  const tagPattern = new RegExp(`\\[(${VOICE_AUDIO_TAGS.join('|')})\\]`, 'gi');
  return text
    .replace(tagPattern, (tag) => {
      const name = tag.slice(1, -1).toLowerCase();
      if (!expressiveMode || !allowed.has(name) || retainedTag) return '';
      retainedTag = true;
      return `[${name}]`;
    })
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.!?])/g, '$1')
    .trim();
}
