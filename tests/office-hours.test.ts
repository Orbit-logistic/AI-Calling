import { createRequire } from 'module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const gateway = require('../sip-gateway.js') as {
  isWithinBusinessHours: (
    bh: unknown,
    cal?: string,
    schedule?: unknown
  ) => { isOpen: boolean; reason: string; start: string; end: string };
  spokenTimeNe: (hm: string) => string;
  normalizeHoursPair: (s: string, e: string) => { start: string; end: string } | null;
};

const schedule = [
  { day: 'Sunday', open: false, openTime: '09:00', closeTime: '17:00' },
  { day: 'Monday', open: true, openTime: '09:00', closeTime: '17:00' },
  { day: 'Tuesday', open: true, openTime: '09:00', closeTime: '17:00' },
  { day: 'Wednesday', open: true, openTime: '09:00', closeTime: '17:00' },
  { day: 'Thursday', open: true, openTime: '09:00', closeTime: '17:00' },
  { day: 'Friday', open: true, openTime: '09:00', closeTime: '15:00' },
  { day: 'Saturday', open: false, openTime: '09:00', closeTime: '17:00' },
];

// Nepal is UTC+05:45. 2026-12-14 is a Monday, 2026-12-18 a Friday, 2026-12-19 a Saturday.
function atNepal(ymd: string, hm: string) {
  const [h, m] = hm.split(':').map(Number);
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${ymd}T00:00:00Z`).getTime() + (h * 60 + m - 345) * 60_000);
}

describe('office hours', () => {
  afterEach(() => vi.useRealTimers());

  it('normalizes a bare "04:00" end to 16:00', () => {
    expect(gateway.normalizeHoursPair('09:00', '04:00')).toMatchObject({ start: '09:00', end: '16:00' });
    expect(gateway.normalizeHoursPair('09:00', '5:00 PM')).toMatchObject({ end: '17:00' });
  });

  it('speaks Nepali times naturally', () => {
    expect(gateway.spokenTimeNe('09:00')).toBe('बिहान ९ बजे');
    expect(gateway.spokenTimeNe('17:00')).toBe('बेलुका ५ बजे');
    expect(gateway.spokenTimeNe('15:00')).toBe('दिउँसो ३ बजे');
  });

  it('is open on Monday 10:00 and closed at 18:30', () => {
    atNepal('2026-12-14', '10:00');
    expect(gateway.isWithinBusinessHours({ start: '09:00', end: '04:00' }, '', schedule).isOpen).toBe(true);
    atNepal('2026-12-14', '18:30');
    const r = gateway.isWithinBusinessHours({ start: '09:00', end: '04:00' }, '', schedule);
    expect(r.isOpen).toBe(false);
    expect(r.end).toBe('17:00');
  });

  it('uses the shorter Friday schedule', () => {
    atNepal('2026-12-18', '16:00');
    expect(gateway.isWithinBusinessHours(null, '', schedule).isOpen).toBe(false);
    atNepal('2026-12-18', '14:00');
    expect(gateway.isWithinBusinessHours(null, '', schedule).isOpen).toBe(true);
  });

  it('is closed on Saturday via schedule and via full-name closedDays', () => {
    atNepal('2026-12-19', '11:00');
    expect(gateway.isWithinBusinessHours(null, '', schedule).reason).toBe('WEEKLY_CLOSED');
    expect(
      gateway.isWithinBusinessHours({ start: '09:00', end: '17:00', closedDays: ['Saturday'] }).reason
    ).toBe('WEEKLY_CLOSED');
  });
});
