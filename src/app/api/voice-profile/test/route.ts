import { NextResponse } from 'next/server';
import { resolveEngineConfig } from '@/lib/ai/resolveEngine';
import { ensureSharedVoiceAvailable } from '@/lib/ai/voice-library';
import { resolveVoiceProfileAccess } from '@/lib/ai/voice-profile-access';
import {
  normalizeVoiceProfile,
  validateVoiceProfileInput,
} from '@/lib/ai/voice-profile';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { organizationId?: unknown; voiceProfile?: unknown };
    const requestedOrganizationId =
      typeof body.organizationId === 'string' ? body.organizationId : undefined;
    const access = await resolveVoiceProfileAccess(requestedOrganizationId);
    if ('error' in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const validationError = validateVoiceProfileInput(body.voiceProfile);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }
    const profile = normalizeVoiceProfile(body.voiceProfile);
    if (!profile.voice) {
      return NextResponse.json({ error: 'Select a Voice Library voice before testing.' }, { status: 400 });
    }

    const registration = await ensureSharedVoiceAvailable(access.organizationId, profile.voice);
    if (!registration.ok) {
      return NextResponse.json({ error: registration.error }, { status: registration.status });
    }

    const config = await resolveEngineConfig('TTS', { organizationId: access.organizationId });
    const apiKey = config.apiKey || process.env.ELEVENLABS_API_KEY || '';
    if (!apiKey) {
      return NextResponse.json({ error: 'ElevenLabs TTS API key is not configured.' }, { status: 400 });
    }

    const modelId = profile.expressiveMode ? 'eleven_v3' : profile.modelId;
    const endpoint = config.baseUrl
      ? `${config.baseUrl.replace(/\/$/, '')}/${encodeURIComponent(profile.voice.id)}`
      : `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(registration.voiceId)}`;
    const sampleText = 'Hello, this is a preview of your selected phone agent voice.';
    const text =
      profile.expressiveMode && profile.audioTags[0]
        ? `[${profile.audioTags[0]}] ${sampleText}`
        : sampleText;
    const languageCode =
      modelId.toLowerCase().includes('eleven_v3') &&
      /^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(profile.voice.language)
      ? profile.voice.language
      : undefined;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Accept: 'audio/mpeg',
        'Content-Type': 'application/json',
        'xi-api-key': apiKey,
      },
      body: JSON.stringify({
        text,
        model_id: modelId,
        ...(languageCode ? { language_code: languageCode } : {}),
        voice_settings: {
          stability: profile.stability,
          similarity_boost: profile.similarityBoost,
          style: profile.style,
          speed: profile.speed,
          use_speaker_boost: true,
        },
      }),
    });

    if (!response.ok) {
      console.error('[POST /api/voice-profile/test] ElevenLabs returned status', response.status);
      return NextResponse.json(
        { error: 'ElevenLabs could not synthesize the voice preview.' },
        { status: response.status }
      );
    }

    return new NextResponse(await response.arrayBuffer(), {
      headers: {
        'Content-Type': response.headers.get('content-type') || 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('[POST /api/voice-profile/test] Failed to synthesize preview', error);
    return NextResponse.json({ error: 'Could not test the current voice settings.' }, { status: 500 });
  }
}
