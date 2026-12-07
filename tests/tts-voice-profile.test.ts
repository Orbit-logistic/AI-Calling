import { afterEach, describe, expect, it, vi } from 'vitest';

const { voiceProfileFindUniqueMock, resolveEngineConfigMock } = vi.hoisted(() => ({
  voiceProfileFindUniqueMock: vi.fn(),
  resolveEngineConfigMock: vi.fn(),
}));

vi.mock('../src/lib/db', () => ({
  prisma: {
    voiceProfile: {
      findUnique: voiceProfileFindUniqueMock,
    },
  },
}));

vi.mock('../src/lib/ai/resolveEngine', () => ({
  resolveEngineConfig: resolveEngineConfigMock,
}));

import { POST } from '../src/app/api/proxy/tts/route';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('POST /api/proxy/tts', () => {
  it('uses the configured TTS voice when the organization has no saved voice profile', async () => {
    voiceProfileFindUniqueMock.mockResolvedValue(null);
    resolveEngineConfigMock.mockResolvedValue({
      provider: 'ElevenLabs TTS',
      baseUrl: 'https://api.elevenlabs.io/v1/text-to-speech',
      modelId: 'eleven_multilingual_v2',
      voiceId: 'configured-voice-id',
      apiKey: 'test-key',
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal('fetch', fetchMock);

    const response = await POST(
      new Request('http://localhost/api/proxy/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'Hello there.', organizationId: 'org-1' }),
      })
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.elevenlabs.io/v1/text-to-speech/configured-voice-id',
      expect.any(Object)
    );
  });

  it('explains how to configure a voice when neither a profile nor TTS voice ID exists', async () => {
    voiceProfileFindUniqueMock.mockResolvedValue(null);
    resolveEngineConfigMock.mockResolvedValue({
      provider: 'ElevenLabs TTS',
      baseUrl: 'https://api.elevenlabs.io/v1/text-to-speech',
      modelId: 'eleven_multilingual_v2',
      apiKey: 'test-key',
    });

    const response = await POST(
      new Request('http://localhost/api/proxy/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'Hello there.', organizationId: 'org-1' }),
      })
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: expect.stringContaining('click Save voice profile'),
    });
  });

  it('uses the organization-selected voice and audio tags for AI agent speech', async () => {
    voiceProfileFindUniqueMock.mockResolvedValue({
      voiceId: 'monika_voice',
      publicOwnerId: 'voice_owner',
      voiceName: 'Monika',
      language: 'hi',
      voiceCharacter: 'friendly',
      expressiveMode: true,
      selectedAudioTags: ['warmly', 'chuckles'],
      stability: 0.4,
      similarityBoost: 0.8,
      styleIntensity: 0.35,
      speed: 1.1,
      modelId: 'eleven_v3',
    });
    resolveEngineConfigMock.mockResolvedValue({
      provider: 'ElevenLabs TTS',
      baseUrl: 'https://api.elevenlabs.io/v1/text-to-speech',
      modelId: 'eleven_v3',
      apiKey: 'test-key',
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal('fetch', fetchMock);

    const response = await POST(
      new Request('http://localhost/api/proxy/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: '[warmly] [chuckles] Hello there.',
          organizationId: 'org-1',
          voice: 'agent-default-voice',
        }),
      })
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.elevenlabs.io/v1/text-to-speech/monika_voice',
      expect.objectContaining({
        body: expect.stringContaining('"text":"[warmly] Hello there."'),
      })
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toMatchObject({
      model_id: 'eleven_v3',
      language_code: 'hi',
      voice_settings: {
        stability: 0.4,
        similarity_boost: 0.8,
        style: 0.35,
        speed: 1.1,
        use_speaker_boost: true,
      },
    });
  });

  it('strips audio tags for a model that does not support them', async () => {
      voiceProfileFindUniqueMock.mockResolvedValue({
        voiceId: 'monika_voice',
        publicOwnerId: 'owner_123',
        voiceName: 'Monika',
        voiceCharacter: 'friendly',
        expressiveMode: true,
        selectedAudioTags: ['warmly'],
        stability: 0.4,
        similarityBoost: 0.8,
        styleIntensity: 0.35,
        speed: 1,
        modelId: 'eleven_multilingual_v2',
      });
      resolveEngineConfigMock.mockResolvedValue({
        provider: 'ElevenLabs TTS',
        baseUrl: 'https://api.elevenlabs.io/v1/text-to-speech',
        modelId: 'eleven_multilingual_v2',
        apiKey: 'test-key',
      });
      const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3])));
      vi.stubGlobal('fetch', fetchMock);

      await POST(
        new Request('http://localhost/api/proxy/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: '[warmly] Hello there.',
            organizationId: 'org-1',
          }),
        })
      );

      expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).text).toBe('Hello there.');
  });

  it('falls back to the configured previous voice after selected voice errors', async () => {
      voiceProfileFindUniqueMock.mockResolvedValue({
        voiceId: 'monika_voice',
        publicOwnerId: 'owner_123',
        voiceName: 'Monika',
        expressiveMode: false,
        selectedAudioTags: [],
        stability: 0.5,
        similarityBoost: 0.75,
        styleIntensity: 0.2,
        speed: 1,
        modelId: 'eleven_multilingual_v2',
      });
      resolveEngineConfigMock.mockResolvedValue({
        provider: 'ElevenLabs TTS',
        baseUrl: 'https://api.elevenlabs.io/v1/text-to-speech',
        modelId: 'eleven_multilingual_v2',
        voiceId: 'previous_voice',
        apiKey: 'test-key',
      });
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ detail: { message: 'Voice not found' } }), { status: 404 })
        )
        .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3])));
      vi.stubGlobal('fetch', fetchMock);
      vi.spyOn(console, 'error').mockImplementation(() => {});

      const response = await POST(
        new Request('http://localhost/api/proxy/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: 'Hello there.', organizationId: 'org-1' }),
        })
      );

      expect(response.status).toBe(200);
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        'https://api.elevenlabs.io/v1/text-to-speech/previous_voice',
        expect.any(Object)
      );
  });

  it('uses Google Cloud TTS with ne-NP normalization even when an organization VoiceProfile exists', async () => {
    voiceProfileFindUniqueMock.mockResolvedValue({
      voiceId: 'monika_voice',
      publicOwnerId: 'owner_123',
      voiceName: 'Monika',
      voiceCharacter: 'friendly',
      language: 'ne',
      gender: 'female',
      expressiveMode: false,
      selectedAudioTags: [],
      stability: 0.5,
      similarityBoost: 0.75,
      styleIntensity: 0.2,
      speed: 1,
      modelId: 'eleven_multilingual_v2',
    });
    resolveEngineConfigMock.mockResolvedValue({
      provider: 'Google Cloud TTS',
      baseUrl: 'https://texttospeech.googleapis.com/v1/text:synthesize',
      modelId: 'default',
      apiKey: 'google-api-key',
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ audioContent: Buffer.from([0x7f, 0xff]).toString('base64') }), { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);

    const response = await POST(
      new Request('http://localhost/api/proxy/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'नमस्ते', organizationId: 'org-1', format: 'ulaw_8000' }),
      })
    );

    expect(response.status).toBe(200);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.voice.languageCode).toBe('ne-NP');
    expect(body.audioConfig.audioEncoding).toBe('MULAW');
  });
});
