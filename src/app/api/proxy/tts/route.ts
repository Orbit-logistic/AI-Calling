import { NextResponse } from 'next/server';
import { resolveEngineConfig } from '@/lib/ai/resolveEngine';
import { getGoogleAuthHeaders } from '@/lib/ai/googleAuth';
import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';
import {
  filterVoiceAudioTags,
  stripVoiceAudioTags,
  voiceProfileFromRecord,
} from '@/lib/ai/voice-profile';
import {
  buildVoiceSsml,
  getVoiceTonePreset,
  normalizeSpeechText,
  VOICE_TONE_PRESETS,
} from '@/lib/ai/voice-tone';
import { mulaw } from 'alawmulaw';

function isGoogleTtsEndpoint(url?: string | null, provider?: string | null): boolean {
  const target = `${url || ''} ${provider || ''}`.toLowerCase();
  return target.includes('texttospeech.googleapis.com') || target.includes('google cloud tts');
}

function downsample24kPcmTo8kMulaw(pcmBuffer: ArrayBuffer): Uint8Array {
  const samples24k = new Int16Array(pcmBuffer);
  const outLen = Math.floor(samples24k.length / 3);
  const samples8k = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    samples8k[i] = samples24k[i * 3];
  }
  return mulaw.encode(samples8k);
}

function audioResponse(audio: ArrayBuffer | Buffer | Uint8Array, isSipUlaw: boolean): NextResponse {
  const payload = audio instanceof ArrayBuffer ? audio : Uint8Array.from(audio).buffer;
  return new NextResponse(payload, {
    headers: { 'Content-Type': isSipUlaw ? 'audio/basic' : 'audio/mpeg' },
  });
}

function isElevenV3(modelId: string): boolean {
  return modelId.toLowerCase().includes('eleven_v3');
}

function getLanguageCode(language?: string | null): string | undefined {
  return language && /^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(language) ? language : undefined;
}

function toGoogleTtsLanguageCode(language?: string | null): string {
  const code = getLanguageCode(language);
  if (!code) return 'ne-NP';
  if (code === 'ne') return 'ne-NP';
  if (code === 'en') return 'en-US';
  if (code === 'hi') return 'hi-IN';
  return code;
}

function getElevenLabsErrorMessage(body: string): string {
  try {
    const data = JSON.parse(body);
    return data.detail?.message || data.detail?.status || 'ElevenLabs speech synthesis failed.';
  } catch {
    return 'ElevenLabs speech synthesis failed.';
  }
}

async function synthesizeGoogleSpeech({
  text,
  organizationId,
  config,
  isSipUlaw,
  tonePreset,
  language,
  speed,
  gender,
}: {
  text: string;
  organizationId?: string;
  config: Awaited<ReturnType<typeof resolveEngineConfig>>;
  isSipUlaw: boolean;
  tonePreset: ReturnType<typeof getVoiceTonePreset>;
  language?: string;
  speed?: number;
  gender?: string;
}): Promise<NextResponse> {
  let googleCred =
    (isGoogleTtsEndpoint(config.baseUrl, config.provider) ? config.apiKey : '') ||
    process.env.GOOGLE_CLOUD_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    '';
  if (!googleCred) {
    const aiNodes = await prisma.aIEngineConfig.findMany({
      where: { status: 'ACTIVE', category: { in: ['REALTIME', 'LLM'] }, apiKey: { not: '' } },
      select: { apiKey: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      take: 5,
    });
    for (const node of aiNodes) {
      if (!node.apiKey) continue;
      try {
        const dec = decryptSecret(node.apiKey).trim();
        if (dec.startsWith('AIza')) {
          googleCred = dec;
          break;
        }
      } catch {
        // ignore unreadable key
      }
    }
  }
  if (!googleCred) throw new Error('Google Cloud TTS credentials are not configured for fallback.');

  const { headers: googleAuthHeaders } = await getGoogleAuthHeaders(googleCred);
  const endpoint = isGoogleTtsEndpoint(config.baseUrl, config.provider)
    ? config.baseUrl || 'https://texttospeech.googleapis.com/v1/text:synthesize'
    : 'https://texttospeech.googleapis.com/v1/text:synthesize';
  const languageCode = toGoogleTtsLanguageCode(language);
  const voicePayload = {
    languageCode,
    ssmlGender:
      gender?.toLowerCase() === 'female'
        ? 'FEMALE'
        : gender?.toLowerCase() === 'male'
          ? 'MALE'
          : 'SSML_VOICE_GENDER_UNSPECIFIED',
  };
  const audioConfigPayload = isSipUlaw
    ? {
        audioEncoding: 'MULAW',
        sampleRateHertz: 8000,
        speakingRate: speed ?? VOICE_TONE_PRESETS[tonePreset].rate / 100,
      }
    : {
        audioEncoding: 'MP3',
        speakingRate: speed ?? VOICE_TONE_PRESETS[tonePreset].rate / 100,
      };

  let response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...googleAuthHeaders },
    body: JSON.stringify({
      input: { ssml: buildVoiceSsml(text, tonePreset) },
      voice: voicePayload,
      audioConfig: audioConfigPayload,
    }),
  });

  let data = await response.json();
  if (!response.ok && response.status === 400) {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...googleAuthHeaders },
      body: JSON.stringify({
        input: { text: normalizeSpeechText(text) || text },
        voice: voicePayload,
        audioConfig: audioConfigPayload,
      }),
    });
    data = await response.json();
  }

  if (!response.ok || !data.audioContent) {
    console.error('[TTS] Google fallback returned status', response.status, { organizationId });
    throw new Error(data.error?.message || 'Google Cloud TTS fallback failed.');
  }

  const audioBuffer = Buffer.from(data.audioContent, 'base64');
  if (!isSipUlaw) return audioResponse(audioBuffer, false);
  return audioResponse(audioBuffer, true);
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      text?: unknown;
      organizationId?: unknown;
      voice?: unknown;
      format?: unknown;
      voiceTonePreset?: unknown;
    };
    if (typeof body.text !== 'string' || !body.text.trim()) {
      return NextResponse.json({ error: 'No text provided' }, { status: 400 });
    }

    const organizationId =
      typeof body.organizationId === 'string' ? body.organizationId : undefined;
    const isSipUlaw = body.format === 'ulaw_8000';
    const config = await resolveEngineConfig('TTS', { organizationId });
    const savedProfileRecord = organizationId
      ? await prisma.voiceProfile.findUnique({ where: { organizationId } })
      : null;
    const savedProfile = voiceProfileFromRecord(savedProfileRecord);
    const hasSavedProfile = savedProfile !== null;
    const tonePreset = getVoiceTonePreset(body.voiceTonePreset);
    const normalizedText = normalizeSpeechText(body.text);
    if (!normalizedText) {
      return NextResponse.json({ error: 'No text provided' }, { status: 400 });
    }

    if (isGoogleTtsEndpoint(config.baseUrl, config.provider)) {
      try {
        return await synthesizeGoogleSpeech({
          text: stripVoiceAudioTags(normalizedText),
          organizationId,
          config,
          isSipUlaw,
          tonePreset,
          language: savedProfile?.voice?.language,
          speed: savedProfile?.speed,
          gender: savedProfile?.voice?.gender,
        });
      } catch (googleErr) {
        if (!isSipUlaw) throw googleErr;
        console.error('[TTS] Google Cloud TTS failed on live SIP call; checking fallback:', googleErr);
        if (!process.env.OPENAI_API_KEY && !process.env.ELEVENLABS_API_KEY) {
          throw googleErr;
        }
      }
    }

    const target = `${config.baseUrl} ${config.provider}`.toLowerCase();
    const useOpenAI =
      target.includes('api.openai.com') ||
      target.includes('openai') ||
      (!config.baseUrl && !!process.env.OPENAI_API_KEY && !process.env.ELEVENLABS_API_KEY);
    if (useOpenAI) {
      if (savedProfile?.voice) {
        return NextResponse.json(
          { error: 'This saved Voice Library profile requires ElevenLabs as the organization TTS provider.' },
          { status: 409 }
        );
      }
      const apiKey = config.apiKey || process.env.OPENAI_API_KEY || '';
      if (!apiKey) {
        return NextResponse.json({ error: 'OpenAI TTS API key is not configured' }, { status: 500 });
      }
      const voiceId = typeof body.voice === 'string' ? body.voice : config.voiceId;
      if (!voiceId) {
        return NextResponse.json({ error: 'No OpenAI TTS voice is configured.' }, { status: 400 });
      }
      const endpoint = config.baseUrl || 'https://api.openai.com/v1/audio/speech';
      const model =
        config.modelId && config.modelId !== 'default' ? config.modelId : 'gpt-4o-mini-tts';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          input: stripVoiceAudioTags(normalizedText),
          voice: voiceId,
          response_format: isSipUlaw ? 'pcm' : 'mp3',
          speed:
            savedProfile?.speed ??
            Math.max(0.7, Math.min(1.2, VOICE_TONE_PRESETS[tonePreset].rate / 100)),
        }),
      });
      if (!response.ok) {
        const errorText = await response.text();
        console.error('[TTS] OpenAI returned status', response.status, { organizationId });
        return NextResponse.json(
          { error: getElevenLabsErrorMessage(errorText) },
          { status: response.status }
        );
      }
      const audioBuffer = await response.arrayBuffer();
      if (isSipUlaw) return audioResponse(downsample24kPcmTo8kMulaw(audioBuffer), true);
      return audioResponse(audioBuffer, false);
    }

    const voiceId =
      savedProfile?.voice?.id || (typeof body.voice === 'string' ? body.voice : '') || config.voiceId;
    if (!voiceId) {
      if (isSipUlaw || !String(config.provider || '').toLowerCase().includes('elevenlabs')) {
        return await synthesizeGoogleSpeech({
          text: stripVoiceAudioTags(normalizedText),
          organizationId,
          config,
          isSipUlaw,
          tonePreset,
          language: savedProfile?.voice?.language,
          speed: savedProfile?.speed,
          gender: savedProfile?.voice?.gender,
        });
      }
      return NextResponse.json(
        {
          error:
            'No ElevenLabs voice is selected for this organization. Open Knowledge Base → Voice Profile, choose a voice, and click Save voice profile. An ElevenLabs API key alone is not enough to synthesize speech.',
        },
        { status: 400 }
      );
    }
    const modelId =
      savedProfile?.modelId ||
      (config.modelId && config.modelId !== 'default' ? config.modelId : 'eleven_multilingual_v2');
    const apiKey = config.apiKey || process.env.ELEVENLABS_API_KEY || '';
    if (!apiKey) {
      return NextResponse.json({ error: 'ElevenLabs API key is not configured' }, { status: 500 });
    }

    const canUseTags = hasSavedProfile && savedProfile.expressiveMode && isElevenV3(modelId);
    const ttsText = canUseTags
      ? filterVoiceAudioTags(normalizedText, savedProfile.audioTags, true)
      : stripVoiceAudioTags(normalizedText);
    const languageCode = isElevenV3(modelId)
      ? getLanguageCode(savedProfile?.voice?.language)
      : undefined;
    const baseUrl = config.baseUrl
      ? `${config.baseUrl.replace(/\/$/, '')}/${encodeURIComponent(voiceId)}`
      : `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`;
    const finalUrl = isSipUlaw ? `${baseUrl}?output_format=ulaw_8000` : baseUrl;
    const voiceSettings = {
      stability: savedProfile?.stability ?? 0.5,
      similarity_boost: savedProfile?.similarityBoost ?? 0.75,
      style: savedProfile?.style ?? 0.2,
      speed: savedProfile?.speed ?? 1,
      use_speaker_boost: true,
    };
    const requestBody = JSON.stringify({
      text: ttsText,
      model_id: modelId,
      ...(languageCode ? { language_code: languageCode } : {}),
      voice_settings: voiceSettings,
    });
    const requestHeaders = {
      Accept: isSipUlaw ? 'audio/basic' : 'audio/mpeg',
      'Content-Type': 'application/json',
      'xi-api-key': apiKey,
    };
    const response = await fetch(finalUrl, {
      method: 'POST',
      headers: requestHeaders,
      body: requestBody,
    });
    let errorMessage = '';

    if (!response.ok) {
      const failedStatus = response.status;
      errorMessage = getElevenLabsErrorMessage(await response.text());
      console.error('[TTS] ElevenLabs returned status', failedStatus, {
        organizationId,
        voiceId,
      });
      if ([401, 402, 404, 429].includes(failedStatus)) {
        const previousVoiceId = config.voiceId;
        if (previousVoiceId && previousVoiceId !== voiceId) {
          const previousVoiceUrl = config.baseUrl
            ? `${config.baseUrl.replace(/\/$/, '')}/${encodeURIComponent(previousVoiceId)}`
            : `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(previousVoiceId)}`;
          const previousResponse = await fetch(
            isSipUlaw ? `${previousVoiceUrl}?output_format=ulaw_8000` : previousVoiceUrl,
            { method: 'POST', headers: requestHeaders, body: requestBody }
          );
          if (previousResponse.ok) return audioResponse(await previousResponse.arrayBuffer(), isSipUlaw);
          console.error('[TTS] Previous ElevenLabs voice returned status', previousResponse.status, {
            organizationId,
          });
        }

        try {
          return await synthesizeGoogleSpeech({
            text: stripVoiceAudioTags(normalizedText),
            organizationId,
            config,
            isSipUlaw,
            tonePreset,
            language: savedProfile?.voice?.language,
            speed: savedProfile?.speed,
            gender: savedProfile?.voice?.gender,
          });
        } catch (fallbackError) {
          console.error('[TTS] Google fallback unavailable', fallbackError);
        }
      }

      return NextResponse.json({ error: errorMessage }, { status: failedStatus });
    }

    return audioResponse(await response.arrayBuffer(), isSipUlaw);
  } catch (error: unknown) {
    console.error('[POST /api/proxy/tts] Synthesis failed', error);
    const message = error instanceof Error ? error.message : 'Failed to synthesize speech';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
