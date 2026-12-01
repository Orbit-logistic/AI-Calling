import { describe, expect, it } from 'vitest';
import { buildVoiceSsml, normalizeSpeechText, VOICE_TONE_PRESETS } from '../src/lib/ai/voice-tone';

describe('voice tone presets', () => {
  it('provides rate, pitch, and pause defaults for each preset', () => {
    expect(VOICE_TONE_PRESETS.neutral).toEqual({ label: 'Neutral', rate: 100, pitch: 0, breakMs: 350 });
    expect(VOICE_TONE_PRESETS.friendly).toEqual({ label: 'Friendly', rate: 104, pitch: 0.5, breakMs: 300 });
    expect(VOICE_TONE_PRESETS.calm).toEqual({ label: 'Calm', rate: 92, pitch: -1, breakMs: 400 });
  });

  it('builds escaped sentence SSML with higher pitch for greetings and questions', () => {
    expect(buildVoiceSsml('Hello there. How can I help?', 'friendly')).toBe(
      '<speak><prosody rate="104%" pitch="+2st">Hello there.</prosody><break time="300ms"/>' +
        '<prosody rate="104%" pitch="+2st">How can I help?</prosody></speak>'
    );
    expect(buildVoiceSsml('We can help <you>.', 'neutral')).toBe(
      '<speak><prosody rate="100%" pitch="-0.5st">We can help &lt;you&gt;.</prosody></speak>'
    );
  });

  it('removes markdown formatting from Nepali speech without removing the words', () => {
    const text = '## नमस्ते ** म चाँगुनारायणको ** यो हो #सहयोग';

    expect(normalizeSpeechText(text)).toBe('नमस्ते म चाँगुनारायणको यो हो सहयोग');
    expect(buildVoiceSsml(text)).toContain('नमस्ते म चाँगुनारायणको यो हो सहयोग');
    expect(buildVoiceSsml(text)).not.toMatch(/[*#]/);
  });
});
