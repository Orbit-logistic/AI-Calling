export const BS_MONTHS_NP = [
  'बैशाख',
  'जेठ',
  'असार',
  'साउन',
  'भदौ',
  'असोज',
  'कार्तिक',
  'मंसिर',
  'पुस',
  'माघ',
  'फागुन',
  'चैत',
] as const;

export const AD_MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const WEEKDAYS_NP = ['आइत', 'सोम', 'मंगल', 'बुध', 'बिही', 'शुक्र', 'शनि'] as const;
export const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

// BS month lengths (2080 - 2087 BS)
const BS_MONTH_DAYS: Record<number, number[]> = {
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
  2084: [31, 32, 31, 32, 30, 31, 30, 29, 30, 29, 30, 30],
  2085: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 29, 31],
  2086: [30, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31],
  2087: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
};

// Anchor: 2080-01-01 BS === 2023-04-14 AD
const BS_EPOCH_UTC = Date.UTC(2023, 3, 14);
const MS_PER_DAY = 86_400_000;

export function toNepaliDigits(value: number | string): string {
  const map = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  return String(value).replace(/\d/g, (d) => map[Number(d)] ?? d);
}

export function getBsMonthDays(bsYear: number, bsMonthIndex: number): number {
  const row = BS_MONTH_DAYS[bsYear];
  if (row && bsMonthIndex >= 0 && bsMonthIndex < 12) return row[bsMonthIndex];
  return 30;
}

export function adToBs(adYear: number, adMonthIndex: number, adDay: number): {
  bsYear: number;
  bsMonth: number; // 0-11
  bsDay: number;
} {
  const targetUtc = Date.UTC(adYear, adMonthIndex, adDay);
  let diffDays = Math.floor((targetUtc - BS_EPOCH_UTC) / MS_PER_DAY);

  if (diffDays < 0) {
    return { bsYear: 2080, bsMonth: 0, bsDay: 1 };
  }

  let bsYear = 2080;
  while (BS_MONTH_DAYS[bsYear]) {
    const yearDays = BS_MONTH_DAYS[bsYear].reduce((sum, d) => sum + d, 0);
    if (diffDays < yearDays) break;
    diffDays -= yearDays;
    bsYear += 1;
  }

  const months = BS_MONTH_DAYS[bsYear] || BS_MONTH_DAYS[2083];
  let bsMonth = 0;
  while (bsMonth < 11 && diffDays >= months[bsMonth]) {
    diffDays -= months[bsMonth];
    bsMonth += 1;
  }

  return {
    bsYear,
    bsMonth,
    bsDay: diffDays + 1,
  };
}

export function bsToAd(bsYear: number, bsMonth: number, bsDay: number): {
  adYear: number;
  adMonth: number; // 0-11
  adDay: number;
  isoDate: string;
  weekday: number; // 0=Sun..6=Sat
} {
  let totalDays = 0;
  for (let y = 2080; y < bsYear; y += 1) {
    const row = BS_MONTH_DAYS[y] || BS_MONTH_DAYS[2083];
    totalDays += row.reduce((sum, d) => sum + d, 0);
  }
  const months = BS_MONTH_DAYS[bsYear] || BS_MONTH_DAYS[2083];
  for (let m = 0; m < bsMonth; m += 1) {
    totalDays += months[m] ?? 30;
  }
  totalDays += Math.max(0, bsDay - 1);

  const d = new Date(BS_EPOCH_UTC + totalDays * MS_PER_DAY);
  const adYear = d.getUTCFullYear();
  const adMonth = d.getUTCMonth();
  const adDay = d.getUTCDate();
  const isoDate = `${adYear}-${String(adMonth + 1).padStart(2, '0')}-${String(adDay).padStart(2, '0')}`;
  return {
    adYear,
    adMonth,
    adDay,
    isoDate,
    weekday: d.getUTCDay(),
  };
}

export interface DaySchedule {
  day: 'Sunday' | 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';
  open: boolean;
  openTime: string;
  closeTime: string;
}

export const DEFAULT_OFFICE_HOURS: DaySchedule[] = [
  { day: 'Sunday', open: true, openTime: '10:00', closeTime: '17:00' },
  { day: 'Monday', open: true, openTime: '10:00', closeTime: '17:00' },
  { day: 'Tuesday', open: true, openTime: '10:00', closeTime: '17:00' },
  { day: 'Wednesday', open: true, openTime: '10:00', closeTime: '17:00' },
  { day: 'Thursday', open: true, openTime: '10:00', closeTime: '17:00' },
  { day: 'Friday', open: true, openTime: '10:00', closeTime: '15:00' },
  { day: 'Saturday', open: false, openTime: '10:00', closeTime: '17:00' },
];

export interface CalendarEventItem {
  id: string;
  adDate: string; // YYYY-MM-DD
  bsDateLabel: string;
  title: string;
  type: 'HOLIDAY' | 'EVENT';
  notes?: string;
}

export const OFFICE_HOURS_PREFIX = '[OFFICE_HOURS]';
export const CALENDAR_EVENTS_PREFIX = '[CALENDAR_EVENTS]';

export function buildOfficeHoursKbContent(schedule: DaySchedule[]): string {
  const lines = schedule.map((s) =>
    s.open ? `- ${s.day}: OPEN ${s.openTime} to ${s.closeTime}` : `- ${s.day}: CLOSED`
  );
  return [
    'OFFICIAL OFFICE OPENING & CLOSING HOURS:',
    ...lines,
    `JSON:${JSON.stringify(schedule)}`,
  ].join('\n');
}

export function parseOfficeHoursFromKbContent(content: string | null | undefined): DaySchedule[] {
  if (!content) return DEFAULT_OFFICE_HOURS;
  const idx = content.indexOf('JSON:');
  if (idx !== -1) {
    try {
      const parsed = JSON.parse(content.slice(idx + 5).trim()) as DaySchedule[];
      if (Array.isArray(parsed) && parsed.length === 7) return parsed;
    } catch {
      // fallback to default
    }
  }
  return DEFAULT_OFFICE_HOURS;
}

export function buildCalendarEventsKbContent(events: CalendarEventItem[]): string {
  const sorted = [...events].sort((a, b) => a.adDate.localeCompare(b.adDate));
  const lines =
    sorted.length === 0
      ? ['- No upcoming holidays or special events scheduled.']
      : sorted.map(
          (ev) =>
            `- ${ev.adDate} (${ev.bsDateLabel}) [${ev.type === 'HOLIDAY' ? 'HOLIDAY / OFFICE CLOSED' : 'EVENT'}]: ${ev.title}${ev.notes ? ` — ${ev.notes}` : ''}`
        );
  return [
    'OFFICIAL OFFICE HOLIDAYS & EVENTS CALENDAR (AD & BS):',
    ...lines,
    `JSON:${JSON.stringify(sorted)}`,
  ].join('\n');
}

export function parseCalendarEventsFromKbContent(content: string | null | undefined): CalendarEventItem[] {
  if (!content) return [];
  const idx = content.indexOf('JSON:');
  if (idx !== -1) {
    try {
      const parsed = JSON.parse(content.slice(idx + 5).trim()) as CalendarEventItem[];
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // fallback
    }
  }
  return [];
}
