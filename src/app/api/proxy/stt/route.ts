import { NextResponse } from 'next/server';
import { resolveEngineConfig } from '@/lib/ai/resolveEngine';
import { getGoogleAuthHeaders } from '@/lib/ai/googleAuth';

function isGoogleSttEndpoint(url?: string | null, provider?: string | null): boolean {
  const target = `${url || ''} ${provider || ''}`.toLowerCase();
  return target.includes('speech.googleapis.com') || target.includes('google cloud speech');
}

export async function POST(req: Request) {
  try {
    const incoming = await req.formData();
    const audioFile = incoming.get('file');
    const organizationId = incoming.get('organizationId')?.toString() || undefined;

    if (!audioFile || !(audioFile instanceof Blob)) {
      return NextResponse.json({ error: 'No audio file provided' }, { status: 400 });
    }

    const config = await resolveEngineConfig('STT', { organizationId });

    // Google Cloud Speech-to-Text
    if (isGoogleSttEndpoint(config.baseUrl, config.provider)) {
      const googleCred =
        config.apiKey || process.env.GOOGLE_CLOUD_API_KEY || process.env.GEMINI_API_KEY || '';
      const { headers: googleAuthHeaders } = await getGoogleAuthHeaders(googleCred);

      const arrayBuffer = await audioFile.arrayBuffer();
      const base64Audio = Buffer.from(arrayBuffer).toString('base64');
      const mimeType = (audioFile.type || '').toLowerCase();

      const sttConfig: Record<string, unknown> = {
        languageCode: 'ne-NP',
        enableAutomaticPunctuation: true,
      };
      if (mimeType.includes('wav')) {
        sttConfig.encoding = 'LINEAR16';
        sttConfig.sampleRateHertz = 8000;
      } else if (mimeType.includes('webm')) {
        sttConfig.encoding = 'WEBM_OPUS';
        sttConfig.sampleRateHertz = 48000;
      } else if (mimeType.includes('ogg')) {
        sttConfig.encoding = 'OGG_OPUS';
        sttConfig.sampleRateHertz = 48000;
      } else if (mimeType.includes('mp3') || mimeType.includes('mpeg')) {
        sttConfig.encoding = 'MP3';
      }

      const endpoint = config.baseUrl || 'https://speech.googleapis.com/v1/speech:recognize';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...googleAuthHeaders,
        },
        body: JSON.stringify({
          config: sttConfig,
          audio: { content: base64Audio },
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error?.message || 'Failed to transcribe audio via Google Cloud STT');
      }

      const transcript = (data.results || [])
        .map((r: { alternatives?: Array<{ transcript?: string }> }) => r.alternatives?.[0]?.transcript || '')
        .join(' ')
        .trim();

      return new NextResponse(transcript);
    }

    const target = `${config.baseUrl} ${config.provider}`.toLowerCase();
    const useOpenAI =
      target.includes('api.openai.com') ||
      target.includes('openai') ||
      (!config.baseUrl && !!process.env.OPENAI_API_KEY && !process.env.GROQ_API_KEY);

    const endpoint =
      config.baseUrl ||
      (useOpenAI
        ? 'https://api.openai.com/v1/audio/transcriptions'
        : 'https://api.groq.com/openai/v1/audio/transcriptions');

    const apiKey =
      config.apiKey ||
      (useOpenAI ? process.env.OPENAI_API_KEY : process.env.GROQ_API_KEY) ||
      '';

    if (!apiKey) {
      return NextResponse.json(
        { error: `${useOpenAI ? 'OpenAI' : 'Groq'} STT API key is not configured` },
        { status: 500 }
      );
    }

    const model =
      config.modelId && config.modelId !== 'default'
        ? config.modelId
        : useOpenAI
          ? 'whisper-1'
          : 'whisper-large-v3';

    const forwardData = new FormData();
    forwardData.append('file', audioFile);
    forwardData.append('model', model);
    forwardData.append('language', 'ne');

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
      body: forwardData,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error?.message || 'Failed to transcribe audio');
    }

    return new NextResponse(data.text || '');
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to transcribe audio';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
