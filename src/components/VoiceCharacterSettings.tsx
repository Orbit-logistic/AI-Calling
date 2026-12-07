'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Headphones, LoaderCircle, Search, Volume2 } from 'lucide-react';
import {
  DEFAULT_VOICE_PROFILE,
  normalizeVoiceProfile,
  serializeVoiceProfile,
  VOICE_AUDIO_TAGS,
  VOICE_CHARACTERS,
  type VoiceLibraryVoice,
  type VoiceProfile,
} from '@/lib/ai/voice-profile';

interface VoiceCharacterSettingsProps {
  initialProfile?: unknown;
  organizationId?: string;
  readOnly?: boolean;
}

interface VoiceLibraryResult {
  voices: VoiceLibraryVoice[];
  hasMore: boolean;
}

const VOICE_CATEGORIES = [
  ['conversational', 'Conversational'],
  ['narration', 'Narration'],
  ['characters_animation', 'Characters'],
  ['social_media', 'Social media'],
  ['educational', 'Educational'],
  ['advertisement', 'Advertisement'],
  ['entertainment', 'Entertainment'],
];

export default function VoiceCharacterSettings({
  initialProfile,
  organizationId,
  readOnly = false,
}: VoiceCharacterSettingsProps) {
  const [profile, setProfile] = useState<VoiceProfile>(() =>
    normalizeVoiceProfile(initialProfile ?? DEFAULT_VOICE_PROFILE));
  const [savedProfile, setSavedProfile] = useState<VoiceProfile | null>(() =>
    initialProfile ? normalizeVoiceProfile(initialProfile) : null);
  const [isEditing, setIsEditing] = useState(!initialProfile);
  const [voices, setVoices] = useState<VoiceLibraryVoice[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [gender, setGender] = useState('');
  const [age, setAge] = useState('');
  const [language, setLanguage] = useState('');
  const [noticePeriod, setNoticePeriod] = useState('');
  const [quality, setQuality] = useState('');
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingVoices, setLoadingVoices] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [saved, setSaved] = useState(false);

  const readJsonSafely = async <T,>(response: Response, fallbackError: string): Promise<T & { error?: string }> => {
    const raw = await response.text();
    try {
      return JSON.parse(raw) as T & { error?: string };
    } catch {
      throw new Error(
        response.status === 401 || raw.trim().startsWith('<')
          ? 'Session expired or server returned an HTML response. Refresh the page or sign in again.'
          : fallbackError
      );
    }
  };

  useEffect(() => {
    if (readOnly) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoadingVoices(page === 0);
      setLoadingMore(page > 0);
      setError('');

      const params = new URLSearchParams({ page: String(page) });
      if (organizationId) params.set('organizationId', organizationId);
      if (search.trim()) params.set('search', search.trim());
      if (category) params.set('useCase', category);
      if (gender) params.set('gender', gender);
      if (age) params.set('age', age);
      if (language) params.set('language', language);
      if (noticePeriod) params.set('minNoticePeriodDays', noticePeriod);
      if (quality) params.set('quality', quality);

      try {
        const response = await fetch(`/api/voice-library?${params.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const result = await readJsonSafely<VoiceLibraryResult>(response, 'Could not load voices.');
        if (!response.ok) throw new Error(result.error || 'Could not load voices.');
        setVoices((current) => (page === 0 ? result.voices : [...current, ...result.voices]));
        setHasMore(result.hasMore);
      } catch (fetchError) {
        if (fetchError instanceof Error && fetchError.name !== 'AbortError') {
          setError(fetchError.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingVoices(false);
          setLoadingMore(false);
        }
      }
    }, search.trim() ? 250 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [age, category, gender, language, noticePeriod, organizationId, page, quality, readOnly, search]);

  const updateProfile = (changes: Partial<VoiceProfile>) => {
    setProfile((current) => ({ ...current, ...changes }));
    setSaved(false);
    setActionError('');
  };

  const chooseCharacter = (character: VoiceProfile['character']) => {
    const preset = VOICE_CHARACTERS.find((item) => item.id === character);
    updateProfile({ character, style: preset?.style ?? DEFAULT_VOICE_PROFILE.style });
  };

  const toggleTag = (tag: string) => {
    const audioTags = profile.audioTags.includes(tag)
      ? profile.audioTags.filter((item) => item !== tag)
      : [...profile.audioTags, tag];
    updateProfile({ audioTags });
  };

  const saveProfile = async () => {
    setSaving(true);
    setSaved(false);
    setActionError('');
    try {
      const response = await fetch('/api/voice-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, voiceProfile: serializeVoiceProfile(profile) }),
      });
      const result = await readJsonSafely<{ voiceProfile?: unknown }>(response, 'Could not save voice settings.');
      if (!response.ok) throw new Error(result.error || 'Could not save voice settings.');
      const persistedProfile = normalizeVoiceProfile(result.voiceProfile);
      setProfile(persistedProfile);
      setSavedProfile(persistedProfile);
      setSaved(true);
      setIsEditing(false);
    } catch (saveError) {
      setActionError(saveError instanceof Error ? saveError.message : 'Could not save voice settings.');
    } finally {
      setSaving(false);
    }
  };

  const testVoice = async () => {
    setTesting(true);
    setActionError('');
    try {
      const response = await fetch('/api/voice-profile/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, voiceProfile: serializeVoiceProfile(profile) }),
      });
      if (!response.ok) {
        const result = await readJsonSafely<Record<string, unknown>>(response, 'Could not test this voice.');
        throw new Error(result.error || 'Could not test this voice.');
      }

      const audioUrl = URL.createObjectURL(await response.blob());
      const audio = new Audio(audioUrl);
      const releaseAudioUrl = () => URL.revokeObjectURL(audioUrl);
      audio.addEventListener('ended', releaseAudioUrl, { once: true });
      audio.addEventListener('error', releaseAudioUrl, { once: true });
      try {
        await audio.play();
      } catch (playError) {
        releaseAudioUrl();
        throw playError;
      }
    } catch (testError) {
      setActionError(testError instanceof Error ? testError.message : 'Could not test this voice.');
    } finally {
      setTesting(false);
    }
  };

  const resetToSaved = () => {
    if (!savedProfile) return;
    setProfile(savedProfile);
    setSaved(false);
    setActionError('');
  };

  if (readOnly || (savedProfile && !isEditing)) {
    const savedCharacter = savedProfile
      ? VOICE_CHARACTERS.find((item) => item.id === savedProfile.character)
      : undefined;
    return (
      <section className="crystal-glass-box rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-purple-900/10 pb-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-purple-800">
              <Headphones className="h-4 w-4" /> Voice Profile
            </div>
            <h2 className="mt-1 text-lg font-black text-[#1e1b4b]">
              {savedProfile?.voice?.name || 'Organization voice profile'}
            </h2>
            <p className="mt-1 text-xs font-medium text-purple-950/70">
              {savedProfile
                ? "Used for this organization's AI agent and phone calls."
                : 'No voice profile has been saved for this organization yet.'}
            </p>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="rounded-xl bg-purple-700 px-4 py-2.5 text-xs font-black text-white"
            >
              Edit voice profile
            </button>
          )}
        </div>

        {savedProfile && <dl className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div><dt className="font-bold text-purple-900/65">Gender</dt><dd className="mt-1 font-semibold">{savedProfile.voice?.gender || 'Not specified'}</dd></div>
          <div><dt className="font-bold text-purple-900/65">Language</dt><dd className="mt-1 font-semibold">{savedProfile.voice?.language || 'Not specified'}</dd></div>
          <div><dt className="font-bold text-purple-900/65">Character</dt><dd className="mt-1 font-semibold">{savedCharacter?.label || savedProfile.character}</dd></div>
          <div><dt className="font-bold text-purple-900/65">Model</dt><dd className="mt-1 font-semibold">{savedProfile.modelId}</dd></div>
          <div><dt className="font-bold text-purple-900/65">Stability / Similarity</dt><dd className="mt-1 font-semibold">{savedProfile.stability.toFixed(2)} / {savedProfile.similarityBoost.toFixed(2)}</dd></div>
          <div><dt className="font-bold text-purple-900/65">Style / Speed</dt><dd className="mt-1 font-semibold">{savedProfile.style.toFixed(2)} / {savedProfile.speed.toFixed(2)}</dd></div>
          <div className="sm:col-span-2 lg:col-span-3">
            <dt className="font-bold text-purple-900/65">Enabled audio tags</dt>
            <dd className="mt-1 font-semibold">{savedProfile.expressiveMode && savedProfile.audioTags.length ? savedProfile.audioTags.join(', ') : 'None'}</dd>
          </div>
          <div><dt className="font-bold text-purple-900/65">Updated by</dt><dd className="mt-1 font-semibold">{savedProfile.updatedBy || 'Unknown'}</dd></div>
          <div><dt className="font-bold text-purple-900/65">Updated at</dt><dd className="mt-1 font-semibold">{savedProfile.updatedAt ? new Date(savedProfile.updatedAt).toLocaleString() : 'Not available'}</dd></div>
        </dl>}
      </section>
    );
  }

  return (
    <section className="crystal-glass-box rounded-3xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-purple-900/10 pb-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-purple-800">
            <Headphones className="h-4 w-4" /> Voice library &amp; character
          </div>
          <h2 className="mt-1 text-lg font-black text-[#1e1b4b]">Choose your phone agent&apos;s voice</h2>
          <p className="mt-1 text-xs font-medium text-purple-950/70">
            Select a voice, character and delivery style together. Saved settings are used for organization phone calls.
          </p>
          <p className="mt-1 text-[11px] font-semibold text-purple-900/70">
            To connect your ElevenLabs account: Super Admin → AI Engines → Create Global Node → ElevenLabs TTS. Paste your API key into the API Key field, save it, then assign that TTS node to this organization.
          </p>
        </div>
        {profile.voice && (
          <div className="rounded-xl border border-purple-200 bg-white/80 px-3 py-2 text-right">
            <div className="text-[10px] font-black uppercase text-purple-800">Selected voice</div>
            <div className="text-sm font-bold text-[#1e1b4b]">{profile.voice.name}</div>
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block text-xs font-bold text-purple-950/80">
          Category
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(0);
            }}
            className="mt-1.5 w-full rounded-xl border border-purple-200 bg-white px-3 py-2.5 text-sm"
          >
            <option value="">All categories</option>
            {VOICE_CATEGORIES.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-bold text-purple-950/80">
          Gender
          <select value={gender} onChange={(event) => { setGender(event.target.value); setPage(0); }} className="mt-1.5 w-full rounded-xl border border-purple-200 bg-white px-3 py-2.5 text-sm">
            <option value="">Any gender</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="neutral">Neutral</option>
          </select>
        </label>
        <label className="block text-xs font-bold text-purple-950/80">
          Age
          <select value={age} onChange={(event) => { setAge(event.target.value); setPage(0); }} className="mt-1.5 w-full rounded-xl border border-purple-200 bg-white px-3 py-2.5 text-sm">
            <option value="">Any age</option>
            <option value="young">Young</option>
            <option value="middle_aged">Middle-aged</option>
            <option value="old">Older</option>
          </select>
        </label>
        <label className="block text-xs font-bold text-purple-950/80">
          Language
          <select value={language} onChange={(event) => { setLanguage(event.target.value); setPage(0); }} className="mt-1.5 w-full rounded-xl border border-purple-200 bg-white px-3 py-2.5 text-sm">
            <option value="">Any language</option>
            <option value="en">English</option>
            <option value="ne">Nepali</option>
            <option value="hi">Hindi</option>
            <option value="id">Indonesian</option>
            <option value="es">Spanish</option>
            <option value="fr">French</option>
          </select>
        </label>
        <label className="block text-xs font-bold text-purple-950/80">
          Notice period
          <select value={noticePeriod} onChange={(event) => { setNoticePeriod(event.target.value); setPage(0); }} className="mt-1.5 w-full rounded-xl border border-purple-200 bg-white px-3 py-2.5 text-sm">
            <option value="">Any notice period</option>
            <option value="30">At least 30 days</option>
            <option value="90">At least 90 days</option>
            <option value="365">At least 1 year</option>
          </select>
        </label>
        <label className="block text-xs font-bold text-purple-950/80">
          Quality
          <select value={quality} onChange={(event) => { setQuality(event.target.value); setPage(0); }} className="mt-1.5 w-full rounded-xl border border-purple-200 bg-white px-3 py-2.5 text-sm">
            <option value="">Any quality</option>
            <option value="high_quality">Studio quality</option>
          </select>
        </label>
      </div>

      <label className="relative block">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-purple-700/60" />
        <input
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(0); }}
          placeholder="Search voices and characters..."
          className="w-full rounded-xl border border-purple-200 bg-white py-2.5 pl-9 pr-3 text-sm text-[#1e1b4b] outline-none focus:border-purple-500"
        />
      </label>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">{error}</p>}

      <div className="grid max-h-[460px] gap-3 overflow-y-auto sm:grid-cols-2">
        {loadingVoices ? (
          <div className="col-span-full flex items-center justify-center gap-2 py-10 text-sm font-semibold text-purple-900/70">
            <LoaderCircle className="h-4 w-4 animate-spin" /> Loading voice library...
          </div>
        ) : voices.length === 0 ? (
          <p className="col-span-full py-8 text-center text-sm font-semibold text-purple-900/65">No voices match these filters.</p>
        ) : (
          voices.map((voice) => {
            const selected = profile.voice?.id === voice.id;
            return (
              <article key={voice.id} className={`rounded-2xl border p-3.5 transition-colors ${selected ? 'border-purple-600 bg-purple-50/80 ring-1 ring-purple-400' : 'border-purple-200 bg-white/75'}`}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => updateProfile({ voice })}
                  className="block w-full min-w-0 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600"
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-black text-[#1e1b4b]">{voice.name}</span>
                      <span className="mt-1 block text-[11px] font-semibold text-purple-900/65">
                        {[voice.gender, voice.age, voice.accent, voice.language].filter(Boolean).join(' · ') || 'Voice library'}
                      </span>
                    </span>
                    {selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-purple-700" aria-label="Selected" />}
                  </span>
                  {(voice.descriptive || voice.useCase || voice.category) && (
                    <span className="mt-2 block text-[11px] font-semibold text-purple-900/70">
                      {[voice.descriptive, voice.useCase.replaceAll('_', ' '), voice.category.replaceAll('_', ' ')].filter(Boolean).join(' · ')}
                    </span>
                  )}
                  {voice.description && <span className="mt-1 line-clamp-2 block text-xs text-gray-600">{voice.description}</span>}
                </button>
                {voice.previewUrl && (
                  <div className="mt-2 flex items-center gap-2">
                    <Volume2 className="h-3.5 w-3.5 shrink-0 text-purple-700" />
                    <audio controls preload="none" src={voice.previewUrl} className="h-8 min-w-0 flex-1" aria-label={`Preview ${voice.name}`} />
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
      {hasMore && !loadingVoices && (
        <button type="button" disabled={loadingMore} onClick={() => setPage((current) => current + 1)} className="w-full rounded-xl border border-purple-300 bg-white/70 py-2 text-xs font-black text-purple-900 hover:bg-purple-50 disabled:opacity-60">
          {loadingMore ? 'Loading more...' : 'Load more voices'}
        </button>
      )}

      <div className="grid gap-4 border-t border-purple-900/10 pt-5 lg:grid-cols-2">
        <div className="space-y-4">
          <label className="block text-xs font-bold text-purple-950/80">
            Voice character
            <select value={profile.character} onChange={(event) => chooseCharacter(event.target.value as VoiceProfile['character'])} className="mt-1.5 w-full rounded-xl border border-purple-200 bg-white px-3 py-2.5 text-sm">
              {VOICE_CHARACTERS.map((character) => <option key={character.id} value={character.id}>{character.label}</option>)}
            </select>
          </label>
          <label className="flex items-center justify-between gap-3 rounded-xl border border-purple-200 bg-white/70 px-3 py-3 text-xs font-bold text-purple-950/80">
            <span>Expressive mode</span>
            <input type="checkbox" checked={profile.expressiveMode} onChange={(event) => updateProfile({ expressiveMode: event.target.checked })} className="h-4 w-4 accent-purple-700" />
          </label>
          <div>
            <div className="mb-2 text-xs font-bold text-purple-950/80">Suggested audio tags</div>
            <div className="flex flex-wrap gap-2">
              {VOICE_AUDIO_TAGS.map((tag) => {
                const active = profile.audioTags.includes(tag);
                return (
                  <button key={tag} type="button" aria-pressed={active} onClick={() => toggleTag(tag)} className={`rounded-full border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${active ? 'border-purple-600 bg-purple-700 text-white' : 'border-purple-200 bg-white text-purple-950 hover:bg-purple-50'}`}>
                    {active ? '✓ ' : '+ '}{tag}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[10px] text-purple-950/60">Audio tags are sent only when expressive mode is enabled. Saving expressive mode selects Eleven v3.</p>
          </div>
        </div>

        <div className="space-y-4">
          <label className="block text-xs font-bold text-purple-950/80">
            Stability <span className="float-right font-medium">{profile.stability.toFixed(2)}</span>
            <input type="range" min="0" max="1" step="0.01" value={profile.stability} onChange={(event) => updateProfile({ stability: Number(event.target.value) })} className="mt-2 w-full accent-purple-700" />
            <span className="flex justify-between text-[10px] font-medium text-purple-950/55"><span>More expressive</span><span>More consistent</span></span>
          </label>
          <label className="block text-xs font-bold text-purple-950/80">
            Similarity <span className="float-right font-medium">{profile.similarityBoost.toFixed(2)}</span>
            <input type="range" min="0" max="1" step="0.01" value={profile.similarityBoost} onChange={(event) => updateProfile({ similarityBoost: Number(event.target.value) })} className="mt-2 w-full accent-purple-700" />
            <span className="flex justify-between text-[10px] font-medium text-purple-950/55"><span>Low</span><span>High</span></span>
          </label>
          <label className="block text-xs font-bold text-purple-950/80">
            Style intensity <span className="float-right font-medium">{profile.style.toFixed(2)}</span>
            <input type="range" min="0" max="1" step="0.01" value={profile.style} onChange={(event) => updateProfile({ style: Number(event.target.value) })} className="mt-2 w-full accent-purple-700" />
          </label>
          <label className="block text-xs font-bold text-purple-950/80">
            Speed <span className="float-right font-medium">{profile.speed.toFixed(2)}×</span>
            <input type="range" min="0.7" max="1.2" step="0.01" value={profile.speed} onChange={(event) => updateProfile({ speed: Number(event.target.value) })} className="mt-2 w-full accent-purple-700" />
          </label>
        </div>
      </div>

      {actionError && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
          {actionError}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-purple-900/10 pt-4">
        <p className="text-[11px] font-medium text-purple-950/65">
          {profile.voice
            ? `${profile.voice.name} will be used for this organization's AI agent and phone calls.`
            : 'No library voice selected; the configured TTS voice will remain in use.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {savedProfile && (
            <button type="button" onClick={resetToSaved} disabled={saving || testing} className="rounded-xl border border-purple-300 bg-white px-4 py-2.5 text-xs font-black text-purple-900 disabled:opacity-60">
              Reset to saved
            </button>
          )}
          <button type="button" onClick={() => void testVoice()} disabled={testing || saving || !profile.voice} className="inline-flex items-center gap-2 rounded-xl border border-purple-300 bg-white px-4 py-2.5 text-xs font-black text-purple-900 disabled:opacity-60">
            {testing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Volume2 className="h-4 w-4" />}
            {testing ? 'Testing...' : 'Test voice'}
          </button>
          <button type="button" onClick={() => void saveProfile()} disabled={saving || testing} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-700 to-violet-700 px-5 py-2.5 text-xs font-black text-white shadow-md disabled:opacity-60">
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : saved ? <CheckCircle2 className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
            {saving ? 'Saving...' : saved ? 'Saved' : 'Save voice profile'}
          </button>
        </div>
      </div>
    </section>
  );
}
