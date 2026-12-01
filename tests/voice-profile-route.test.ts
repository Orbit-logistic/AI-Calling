import { afterEach, describe, expect, it, vi } from 'vitest';

const { voiceProfileUpsertMock, resolveEngineConfigMock, ensureSharedVoiceAvailableMock, accessMock } =
  vi.hoisted(() => ({
    voiceProfileUpsertMock: vi.fn(),
    resolveEngineConfigMock: vi.fn(),
    ensureSharedVoiceAvailableMock: vi.fn(),
    accessMock: vi.fn(),
  }));

vi.mock('../src/lib/db', () => ({
  prisma: { voiceProfile: { upsert: voiceProfileUpsertMock } },
}));
vi.mock('../src/lib/ai/resolveEngine', () => ({ resolveEngineConfig: resolveEngineConfigMock }));
vi.mock('../src/lib/ai/voice-library', () => ({
  ensureSharedVoiceAvailable: ensureSharedVoiceAvailableMock,
}));
vi.mock('../src/lib/ai/voice-profile-access', () => ({
  resolveVoiceProfileAccess: accessMock,
}));

import { PUT } from '../src/app/api/voice-profile/route';

const voiceProfile = {
  voice: {
    id: 'monika_voice',
    publicOwnerId: 'owner_123',
    name: 'Monika',
    language: 'hi',
    gender: 'female',
    age: 'young',
    category: 'conversational',
    previewUrl: 'https://example.com/preview.mp3',
  },
  character: 'friendly',
  expressiveMode: true,
  audioTags: ['warmly'],
  stability: 0.4,
  similarityBoost: 0.8,
  style: 0.35,
  speed: 1.1,
  modelId: 'eleven_multilingual_v2',
};

afterEach(() => {
  vi.clearAllMocks();
});

describe('PUT /api/voice-profile', () => {
  it('adds the shared voice before persisting the org profile and updater', async () => {
    accessMock.mockResolvedValue({ user: { id: 'admin-1' }, organizationId: 'org-1' });
    resolveEngineConfigMock.mockResolvedValue({ modelId: 'eleven_multilingual_v2' });
    ensureSharedVoiceAvailableMock.mockResolvedValue({ ok: true, voiceId: 'account_voice_456' });
    voiceProfileUpsertMock.mockResolvedValue({
      voiceId: 'account_voice_456',
      publicOwnerId: 'owner_123',
      voiceName: 'Monika',
      language: 'hi',
      gender: 'female',
      age: 'young',
      category: 'conversational',
      voiceCharacter: 'friendly',
      expressiveMode: true,
      selectedAudioTags: ['warmly'],
      stability: 0.4,
      similarityBoost: 0.8,
      styleIntensity: 0.35,
      speed: 1.1,
      modelId: 'eleven_v3',
      updatedBy: 'admin-1',
      updatedByUser: { name: 'Org Admin', email: 'admin@example.com' },
      updatedAt: new Date('2026-12-01T00:00:00Z'),
    });

    const response = await PUT(
      new Request('http://localhost/api/voice-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voiceProfile }),
      })
    );
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(ensureSharedVoiceAvailableMock).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ id: 'monika_voice' })
    );
    expect(voiceProfileUpsertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'org-1' },
        create: expect.objectContaining({
          organizationId: 'org-1',
          voiceId: 'account_voice_456',
          selectedAudioTags: ['warmly'],
          modelId: 'eleven_v3',
          updatedBy: 'admin-1',
        }),
      })
    );
    expect(ensureSharedVoiceAvailableMock.mock.invocationCallOrder[0]).toBeLessThan(
      voiceProfileUpsertMock.mock.invocationCallOrder[0]
    );
    expect(result.voiceProfile.updatedBy).toBe('Org Admin');
  });

  it('rejects slider values outside the supported range without persisting', async () => {
    accessMock.mockResolvedValue({ user: { id: 'admin-1' }, organizationId: 'org-1' });
    const response = await PUT(
      new Request('http://localhost/api/voice-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voiceProfile: { ...voiceProfile, speed: 1.5 } }),
      })
    );

    expect(response.status).toBe(400);
    expect(voiceProfileUpsertMock).not.toHaveBeenCalled();
  });

  it('does not persist a shared voice that ElevenLabs refused to add', async () => {
    accessMock.mockResolvedValue({ user: { id: 'admin-1' }, organizationId: 'org-1' });
    resolveEngineConfigMock.mockResolvedValue({ modelId: 'eleven_multilingual_v2' });
    ensureSharedVoiceAvailableMock.mockResolvedValue({
      ok: false,
      status: 400,
      error: 'Enable voice management/add-voice permission.',
    });

    const response = await PUT(
      new Request('http://localhost/api/voice-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voiceProfile }),
      })
    );
    const result = await response.json();

    expect(response.status).toBe(400);
    expect(result.error).toContain('voice management/add-voice permission');
    expect(voiceProfileUpsertMock).not.toHaveBeenCalled();
  });
});
