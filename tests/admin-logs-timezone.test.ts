import { describe, expect, it } from 'vitest';
import {
  formatClientDate,
  formatClientDateTime,
  formatClientTime,
} from '@/components/ui/LocalDateTime';

describe('LocalDateTime client timezone helpers', () => {
  it('returns placeholders while not hydrated so SSR never freezes VPS UTC time', () => {
    const sampleUtc = '2026-12-07T14:30:17.000Z';
    expect(formatClientDate(sampleUtc, false)).toBe('—');
    expect(formatClientTime(sampleUtc, false)).toBe('--:--:--');
    expect(formatClientDateTime(sampleUtc, false)).toBe('—');
  });

  it('formats valid timestamps when hydrated and guards empty or invalid values', () => {
    const sampleUtc = '2026-12-07T14:30:17.000Z';
    expect(formatClientDate(sampleUtc, true)).not.toBe('—');
    expect(formatClientTime(sampleUtc, true)).not.toBe('--:--:--');
    expect(formatClientDateTime(sampleUtc, true)).not.toBe('—');

    expect(formatClientDate(null, true)).toBe('—');
    expect(formatClientTime('not-a-date', true)).toBe('--:--:--');
    expect(formatClientDateTime(undefined, true)).toBe('—');
  });
});
