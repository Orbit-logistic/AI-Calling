import { afterEach, describe, expect, it, vi } from 'vitest';

const { resolveEngineConfigMock } = vi.hoisted(() => ({
  resolveEngineConfigMock: vi.fn(),
}));

vi.mock('../src/lib/ai/resolveEngine', () => ({
  resolveEngineConfig: resolveEngineConfigMock,
}));

import { ensureSharedVoiceAvailable } from '../src/lib/ai/voice-library';

const voice = {
  id: 'voice_123',
  publicOwnerId: 'owner_123',
  name: 'Warm caller',
  category: 'professional',
  gender: 'female',
  age: 'young',
  accent: 'american',
  description: '',
  descriptive: 'warm',
  useCase: 'conversational',
  language: 'en',
  noticePeriod: 30,
  previewUrl: 'https://example.com/preview.mp3',
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('shared voice registration', () => {
  it('does not re-add a voice that is already in the ElevenLabs account', async () => {
    resolveEngineConfigMock.mockResolvedValue({
      provider: 'ElevenLabs',
      baseUrl: '',
      apiKey: 'secret-key',
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ voices: [{ voice_id: voice.id }] }), { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(ensureSharedVoiceAvailable('org-1', voice)).resolves.toEqual({
      ok: true,
      voiceId: voice.id,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('adds a new library voice using the organization TTS key', async () => {
    resolveEngineConfigMock.mockResolvedValue({
      provider: 'ElevenLabs',
      baseUrl: '',
      apiKey: 'secret-key',
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ voices: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ voice_id: 'account_voice_456' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(ensureSharedVoiceAvailable('org-1', voice)).resolves.toEqual({
      ok: true,
      voiceId: 'account_voice_456',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'POST',
      headers: expect.objectContaining({ 'xi-api-key': 'secret-key' }),
    });
  });

  it('explains that adding a shared voice requires voice-management permission', async () => {
    resolveEngineConfigMock.mockResolvedValue({
      provider: 'ElevenLabs',
      baseUrl: '',
      apiKey: 'secret-key',
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ voices: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'unauthorized' }), { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(ensureSharedVoiceAvailable('org-1', voice)).resolves.toMatchObject({
      ok: false,
      status: 400,
      error: expect.stringContaining('voice management/add-voice permission'),
    });
  });
});
