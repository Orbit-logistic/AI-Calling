import { describe, expect, it } from 'vitest';
import { normalizeVoiceProfile } from '../src/lib/ai/voice-profile';

describe('voice profile', () => {
  it('keeps valid voice selections and clamps delivery settings', () => {
    const profile = normalizeVoiceProfile({
      voice: {
        id: 'voice_123',
        publicOwnerId: 'owner_123',
        name: 'Warm caller',
        previewUrl: 'https://example.com/preview.mp3',
      },
      character: 'friendly',
      expressiveMode: true,
      audioTags: ['warmly', 'not-a-supported-tag', 'warmly'],
      stability: 1.4,
      similarityBoost: -0.5,
      style: 0.6,
    });

    expect(profile.voice).toMatchObject({ id: 'voice_123', name: 'Warm caller' });
    expect(profile.character).toBe('friendly');
    expect(profile.audioTags).toEqual(['warmly']);
    expect(profile.stability).toBe(1);
    expect(profile.similarityBoost).toBe(0);
    expect(profile.style).toBe(0.6);
  });

  it('falls back safely when the stored voice selection is malformed', () => {
    const profile = normalizeVoiceProfile({
      voice: { id: 'https://untrusted.example', name: 'Invalid voice' },
      character: 'unrecognized',
      audioTags: ['<script>'],
    });

    expect(profile.voice).toBeNull();
    expect(profile.character).toBe('professional');
    expect(profile.audioTags).toEqual([]);
  });
});
