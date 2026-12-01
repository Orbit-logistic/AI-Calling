import { afterEach, describe, expect, it, vi } from 'vitest';

const { getCurrentUserMock, resolveEngineConfigMock } = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
  resolveEngineConfigMock: vi.fn(),
}));

vi.mock('../src/lib/authorization', () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock('../src/lib/ai/resolveEngine', () => ({
  resolveEngineConfig: resolveEngineConfigMock,
}));

import { GET } from '../src/app/api/voice-library/route';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('GET /api/voice-library', () => {
  it('uses the organization ElevenLabs key to load available voices', async () => {
    getCurrentUserMock.mockResolvedValue({
      role: 'ORGANIZATION_ADMIN',
      organizationId: 'org-owned',
    });
    resolveEngineConfigMock.mockResolvedValue({
      provider: 'ElevenLabs TTS',
      baseUrl: 'https://api.elevenlabs.io/v1/text-to-speech',
      apiKey: 'secret-key',
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          voices: [
            {
              voice_id: 'voice_123',
              public_owner_id: 'owner_123',
              name: 'Warm caller',
            },
          ],
          has_more: false,
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET(
      new Request('http://localhost/api/voice-library?organizationId=another-org')
    );
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(resolveEngineConfigMock).toHaveBeenCalledWith('TTS', { organizationId: 'org-owned' });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      headers: expect.objectContaining({ 'xi-api-key': 'secret-key' }),
    });
    expect(result.voices[0]).toMatchObject({ id: 'voice_123', publicOwnerId: 'owner_123' });
  });

  it('explains how to configure ElevenLabs when the organization has another TTS provider', async () => {
    vi.stubEnv('ELEVENLABS_API_KEY', '');
    getCurrentUserMock.mockResolvedValue({
      role: 'ORGANIZATION_ADMIN',
      organizationId: 'org-owned',
    });
    resolveEngineConfigMock.mockResolvedValue({
      provider: 'Google Cloud TTS',
      baseUrl: 'https://texttospeech.googleapis.com/v1/text:synthesize',
      apiKey: 'google-key',
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET(new Request('http://localhost/api/voice-library'));
    const result = await response.json();

    expect(response.status).toBe(400);
    expect(result.error).toContain('assign it to this organization');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
