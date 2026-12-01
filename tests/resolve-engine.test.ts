import { afterEach, describe, expect, it, vi } from 'vitest';

const { organizationAiNodeFindFirstMock, engineFindFirstMock, sipTrunkFindFirstMock, decryptSecretMock } =
  vi.hoisted(() => ({
    organizationAiNodeFindFirstMock: vi.fn(),
    engineFindFirstMock: vi.fn(),
    sipTrunkFindFirstMock: vi.fn(),
    decryptSecretMock: vi.fn(),
  }));

vi.mock('../src/lib/db', () => ({
  prisma: {
    organizationAiNode: { findFirst: organizationAiNodeFindFirstMock },
    aIEngineConfig: { findFirst: engineFindFirstMock },
    organizationSipTrunk: { findFirst: sipTrunkFindFirstMock },
  },
}));

vi.mock('../src/lib/encryption', () => ({
  decryptSecret: decryptSecretMock,
}));

import { resolveEngineConfig } from '../src/lib/ai/resolveEngine';

afterEach(() => {
  vi.clearAllMocks();
});

describe('resolveEngineConfig', () => {
  it('hydrates the global TTS voice ID when the organization node has its own API key', async () => {
    organizationAiNodeFindFirstMock.mockResolvedValue({
      nodeName: 'ElevenLabs TTS',
      baseUrl: 'https://api.elevenlabs.io/v1/text-to-speech',
      modelId: 'eleven_multilingual_v2',
      encryptedAuthToken: 'organization-token',
    });
    engineFindFirstMock.mockResolvedValue({
      apiKey: 'global-token',
      voiceId: 'configured-voice-id',
    });
    decryptSecretMock.mockReturnValue('organization-api-key');

    const config = await resolveEngineConfig('TTS', { organizationId: 'org-1' });

    expect(config).toMatchObject({
      baseUrl: 'https://api.elevenlabs.io/v1/text-to-speech',
      modelId: 'eleven_multilingual_v2',
      apiKey: 'organization-api-key',
      provider: 'ElevenLabs TTS',
      voiceId: 'configured-voice-id',
    });
    expect(engineFindFirstMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          category: 'TTS',
          OR: [
            { providerName: 'ElevenLabs TTS' },
            { baseUrl: 'https://api.elevenlabs.io/v1/text-to-speech' },
          ],
        },
      })
    );
    expect(decryptSecretMock).toHaveBeenCalledWith('organization-token');
    expect(sipTrunkFindFirstMock).not.toHaveBeenCalled();
  });
});
