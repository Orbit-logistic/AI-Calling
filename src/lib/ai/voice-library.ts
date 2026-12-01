import { resolveEngineConfig } from '@/lib/ai/resolveEngine';
import type { VoiceLibraryVoice } from '@/lib/ai/voice-profile';

const ELEVENLABS_API_URL = 'https://api.elevenlabs.io';

export async function ensureSharedVoiceAvailable(
  organizationId: string,
  voice: VoiceLibraryVoice
): Promise<{ ok: true; voiceId: string } | { ok: false; error: string; status: number }> {
  const config = await resolveEngineConfig('TTS', { organizationId });
  const provider = `${config.provider} ${config.baseUrl}`.toLowerCase().replace(/[\s_-]/g, '');
  const apiKey = config.apiKey || process.env.ELEVENLABS_API_KEY || '';
  const isElevenLabs =
    provider.includes('elevenlabs') ||
    (provider.trim() === '' && Boolean(process.env.ELEVENLABS_API_KEY));

  if (!isElevenLabs) {
    return {
      ok: false,
      status: 400,
      error: 'Set ElevenLabs as this organization’s TTS provider before selecting a library voice.',
    };
  }
  if (!apiKey) {
    return {
      ok: false,
      status: 400,
      error: 'The ElevenLabs TTS API key is not configured for this organization.',
    };
  }

  try {
    const voiceLookup = new URLSearchParams({
      voice_ids: voice.id,
      page_size: '1',
      include_total_count: 'false',
    });
    const existingResponse = await fetch(`${ELEVENLABS_API_URL}/v2/voices?${voiceLookup}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
      headers: { 'xi-api-key': apiKey, Accept: 'application/json' },
    });
    if (!existingResponse.ok) {
      console.error('[voice-library] ElevenLabs voice lookup returned', existingResponse.status);
      return {
        ok: false,
        status: existingResponse.status === 401 ? 400 : 502,
        error:
          existingResponse.status === 401
            ? 'The configured ElevenLabs API key is invalid.'
            : 'Could not verify the selected voice with ElevenLabs.',
      };
    }

    const existingData = (await existingResponse.json()) as {
      voices?: Array<{ voice_id?: string }>;
    };
    if (existingData.voices?.some((item) => item.voice_id === voice.id)) {
      return { ok: true, voiceId: voice.id };
    }

    const addResponse = await fetch(
      `${ELEVENLABS_API_URL}/v1/voices/add/${encodeURIComponent(voice.publicOwnerId)}/${encodeURIComponent(voice.id)}`,
      {
        method: 'POST',
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ new_name: voice.name, bookmarked: true }),
      }
    );
    if (!addResponse.ok) {
      console.error('[voice-library] ElevenLabs add voice returned', addResponse.status);
      const permissionDenied = addResponse.status === 401 || addResponse.status === 403;
      return {
        ok: false,
        status: permissionDenied ? 400 : 502,
        error: permissionDenied
          ? `ElevenLabs returned HTTP ${addResponse.status} while adding this shared voice. Enable voice management/add-voice permission for the organization’s ElevenLabs TTS API key, or choose a voice already in that account. The profile was not saved.`
          : 'ElevenLabs could not add this shared voice to the organization account.',
      };
    }

    const addedVoice = (await addResponse.json()) as { voice_id?: unknown };
    if (
      typeof addedVoice.voice_id !== 'string' ||
      !/^[\w-]+$/.test(addedVoice.voice_id)
    ) {
      return {
        ok: false,
        status: 502,
        error: 'ElevenLabs did not return the registered voice ID.',
      };
    }
    return { ok: true, voiceId: addedVoice.voice_id };
  } catch (error) {
    console.error('[voice-library] Failed to register shared voice', error);
    return {
      ok: false,
      status: 502,
      error: 'Could not connect to ElevenLabs to add the selected voice.',
    };
  }
}
