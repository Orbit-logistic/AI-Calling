import { describe, expect, it } from 'vitest';
import {
  NEPAL_TIME_ZONE,
  formatClientDate,
  formatClientDateTime,
  formatClientTime,
  formatNepalDate,
  formatNepalDateTime,
  formatNepalTime,
} from '@/components/ui/LocalDateTime';

describe('LocalDateTime Nepal timezone (Asia/Kathmandu, UTC+5:45) helpers', () => {
  it('uses Asia/Kathmandu timezone', () => {
    expect(NEPAL_TIME_ZONE).toBe('Asia/Kathmandu');
  });

  it('converts UTC 14:30:17 on 2026-12-07 to Nepal Time 8:15:17 PM on 12/7/2026 deterministically for SSR and client', () => {
    const sampleUtc = '2026-12-07T14:30:17.000Z';
    expect(formatNepalDate(sampleUtc)).toBe('12/7/2026');
    expect(formatNepalTime(sampleUtc)).toBe('8:15:17 PM');
    expect(formatNepalDateTime(sampleUtc)).toBe('12/7/2026, 8:15:17 PM');

    // SSR (hydrated=false) and client (hydrated=true) produce identical output (no hydration mismatch)
    expect(formatClientDate(sampleUtc, false)).toBe('12/7/2026');
    expect(formatClientDate(sampleUtc, true)).toBe('12/7/2026');
    expect(formatClientTime(sampleUtc, false)).toBe('8:15:17 PM');
    expect(formatClientTime(sampleUtc, true)).toBe('8:15:17 PM');
    expect(formatClientDateTime(sampleUtc, false)).toBe('12/7/2026, 8:15:17 PM');
    expect(formatClientDateTime(sampleUtc, true)).toBe('12/7/2026, 8:15:17 PM');
  });

  it('handles UTC-to-NPT midnight date rollover correctly', () => {
    // 2026-12-07 19:00:00 UTC + 5:45 = 2026-12-08 00:45:00 NPT
    const rolloverUtc = '2026-12-07T19:00:00.000Z';
    expect(formatNepalDate(rolloverUtc)).toBe('12/8/2026');
    expect(formatNepalTime(rolloverUtc)).toBe('12:45:00 AM');
  });

  it('guards empty or invalid timestamps', () => {
    expect(formatNepalDate(null)).toBe('—');
    expect(formatNepalTime('not-a-date')).toBe('--:--:--');
    expect(formatNepalDateTime(undefined)).toBe('—');
  });
});
