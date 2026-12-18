'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Maximize2,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  AD_MONTHS_EN,
  adToBs,
  BS_MONTHS_NP,
  bsToAd,
  type CalendarEventItem,
  type DaySchedule,
  DEFAULT_OFFICE_HOURS,
  getBsMonthDays,
  toNepaliDigits,
  WEEKDAYS_EN,
  WEEKDAYS_NP,
} from '@/lib/knowledge/nepaliCalendar';

interface OfficeScheduleAndCalendarProps {
  initialHours: DaySchedule[];
  initialEvents: CalendarEventItem[];
  onSynced?: (message: string) => void;
}

export function OfficeScheduleAndCalendar({
  initialHours,
  initialEvents,
  onSynced,
}: OfficeScheduleAndCalendarProps) {
  // 1. Office Hours (Sunday - Saturday)
  const [hours, setHours] = useState<DaySchedule[]>(
    initialHours?.length === 7 ? initialHours : DEFAULT_OFFICE_HOURS
  );
  const [savingHours, setSavingHours] = useState(false);

  const handleApplySameToAll = () => {
    const base = hours[0] || DEFAULT_OFFICE_HOURS[0];
    setHours((prev) =>
      prev.map((d) =>
        d.open ? { ...d, openTime: base.openTime, closeTime: base.closeTime } : d
      )
    );
  };

  const handleSaveHours = async () => {
    setSavingHours(true);
    try {
      const res = await fetch('/api/org/knowledge-base', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'OFFICE_HOURS', schedule: hours }),
      });
      if (res.ok) {
        onSynced?.('Office opening & closing hours synced to AI Knowledge Base!');
      }
    } finally {
      setSavingHours(false);
    }
  };

  // 2. Calendar (AD / BS) + 50% Popup Modal
  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(
    () =>
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`,
    [now]
  );
  const initialBs = useMemo(
    () => adToBs(now.getFullYear(), now.getMonth(), now.getDate()),
    [now]
  );

  const [calMode, setCalMode] = useState<'BS' | 'AD'>('BS');
  const [adYear, setAdYear] = useState(now.getFullYear());
  const [adMonth, setAdMonth] = useState(now.getMonth());
  const [bsYear, setBsYear] = useState(initialBs.bsYear);
  const [bsMonth, setBsMonth] = useState(initialBs.bsMonth);

  const [events, setEvents] = useState<CalendarEventItem[]>(initialEvents || []);
  const [popupOpen, setPopupOpen] = useState(false);
  const [selectedIsoDate, setSelectedIsoDate] = useState(todayIso);
  const [selectedBsLabel, setSelectedBsLabel] = useState(
    `${BS_MONTHS_NP[initialBs.bsMonth]} ${toNepaliDigits(initialBs.bsDay)}, ${toNepaliDigits(
      initialBs.bsYear
    )}`
  );
  const [eventTitle, setEventTitle] = useState('');
  const [eventType, setEventType] = useState<'HOLIDAY' | 'EVENT'>('HOLIDAY');
  const [eventNotes, setEventNotes] = useState('');
  const [savingEvents, setSavingEvents] = useState(false);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of events) {
      const list = map.get(ev.adDate) || [];
      list.push(ev);
      map.set(ev.adDate, list);
    }
    return map;
  }, [events]);

  const sundayOff = !(hours[0]?.open ?? true);
  const saturdayOff = !(hours[6]?.open ?? false);

  useEffect(() => {
    if (!popupOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopupOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [popupOpen]);

  const toggleWeekendDay = async (dayIndex: 0 | 6) => {
    const nextHours = hours.map((d, i) => (i === dayIndex ? { ...d, open: !d.open } : d));
    setHours(nextHours);
    setSavingHours(true);
    try {
      const res = await fetch('/api/org/knowledge-base', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'OFFICE_HOURS', schedule: nextHours }),
      });
      if (res.ok) {
        onSynced?.('Weekly weekend holiday updated & synced to AI Knowledge Base!');
      }
    } finally {
      setSavingHours(false);
    }
  };

  const calendarCells = useMemo(() => {
    const cells: Array<{
      empty?: boolean;
      dayLabel: string;
      isoDate: string;
      bsLabel: string;
      isToday: boolean;
      isWeekendOff: boolean;
    }> = [];

    if (calMode === 'BS') {
      const totalDays = getBsMonthDays(bsYear, bsMonth);
      const firstAd = bsToAd(bsYear, bsMonth, 1);
      for (let i = 0; i < firstAd.weekday; i += 1) {
        cells.push({ empty: true, dayLabel: '', isoDate: '', bsLabel: '', isToday: false, isWeekendOff: false });
      }
      for (let d = 1; d <= totalDays; d += 1) {
        const ad = bsToAd(bsYear, bsMonth, d);
        cells.push({
          dayLabel: toNepaliDigits(d),
          isoDate: ad.isoDate,
          bsLabel: `${BS_MONTHS_NP[bsMonth]} ${toNepaliDigits(d)}, ${toNepaliDigits(bsYear)}`,
          isToday: ad.isoDate === todayIso,
          isWeekendOff: (ad.weekday === 0 && sundayOff) || (ad.weekday === 6 && saturdayOff),
        });
      }
    } else {
      const firstDay = new Date(adYear, adMonth, 1).getDay();
      const totalDays = new Date(adYear, adMonth + 1, 0).getDate();
      for (let i = 0; i < firstDay; i += 1) {
        cells.push({ empty: true, dayLabel: '', isoDate: '', bsLabel: '', isToday: false, isWeekendOff: false });
      }
      for (let d = 1; d <= totalDays; d += 1) {
        const isoDate = `${adYear}-${String(adMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const bs = adToBs(adYear, adMonth, d);
        const weekday = new Date(adYear, adMonth, d).getDay();
        cells.push({
          dayLabel: String(d),
          isoDate,
          bsLabel: `${BS_MONTHS_NP[bs.bsMonth]} ${toNepaliDigits(bs.bsDay)}, ${toNepaliDigits(bs.bsYear)}`,
          isToday: isoDate === todayIso,
          isWeekendOff: (weekday === 0 && sundayOff) || (weekday === 6 && saturdayOff),
        });
      }
    }
    return cells;
  }, [calMode, bsYear, bsMonth, adYear, adMonth, todayIso, sundayOff, saturdayOff]);

  const handlePrevMonth = () => {
    if (calMode === 'BS') {
      if (bsMonth === 0) {
        setBsMonth(11);
        setBsYear((y) => Math.max(2080, y - 1));
      } else {
        setBsMonth((m) => m - 1);
      }
    } else {
      if (adMonth === 0) {
        setAdMonth(11);
        setAdYear((y) => y - 1);
      } else {
        setAdMonth((m) => m - 1);
      }
    }
  };

  const handleNextMonth = () => {
    if (calMode === 'BS') {
      if (bsMonth === 11) {
        setBsMonth(0);
        setBsYear((y) => Math.min(2087, y + 1));
      } else {
        setBsMonth((m) => m + 1);
      }
    } else {
      if (adMonth === 11) {
        setAdMonth(0);
        setAdYear((y) => y + 1);
      } else {
        setAdMonth((m) => m + 1);
      }
    }
  };

  const persistCalendarEvents = async (nextEvents: CalendarEventItem[], toastMsg: string) => {
    setSavingEvents(true);
    try {
      const res = await fetch('/api/org/knowledge-base', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'CALENDAR_EVENTS', events: nextEvents }),
      });
      if (res.ok) {
        setEvents(nextEvents);
        onSynced?.(toastMsg);
      }
    } finally {
      setSavingEvents(false);
    }
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim()) return;
    const item: CalendarEventItem = {
      id: `ev-${Date.now()}`,
      adDate: selectedIsoDate,
      bsDateLabel: selectedBsLabel,
      title: eventTitle.trim(),
      type: eventType,
      notes: eventNotes.trim() || undefined,
    };
    await persistCalendarEvents([...events, item], 'Holiday / Event saved and synced to AI Knowledge Base!');
    setEventTitle('');
    setEventNotes('');
  };

  const handleDeleteEvent = async (id: string) => {
    await persistCalendarEvents(
      events.filter((ev) => ev.id !== id),
      'Calendar event removed and synced with AI Knowledge Base.'
    );
  };

  const monthHeading =
    calMode === 'BS'
      ? `${BS_MONTHS_NP[bsMonth]} ${toNepaliDigits(bsYear)}`
      : `${AD_MONTHS_EN[adMonth]} ${adYear}`;

  const weekdayHeaders = calMode === 'BS' ? WEEKDAYS_NP : WEEKDAYS_EN;
  const selectedDayEvents = eventsByDate.get(selectedIsoDate) || [];

  return (
    <>
      {/* 1. Office Open & Close Hours (Sunday - Saturday) */}
      <div className="w-full crystal-glass-box rounded-3xl p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-[#1e1b4b] flex items-center gap-2">
            <Clock className="w-4 h-4 text-purple-700" /> Office Open &amp; Close Hours
          </h3>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
            AI Synced
          </span>
        </div>

        <div className="max-h-[210px] overflow-y-auto pr-1 space-y-1.5">
          {hours.map((item, idx) => (
            <div
              key={item.day}
              className="flex items-center justify-between gap-1.5 bg-white/85 border border-purple-200/70 rounded-xl px-2.5 py-1.5 text-xs"
            >
              <label className="flex items-center gap-1.5 min-w-[82px] font-bold text-[#1e1b4b] cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.open}
                  onChange={(e) =>
                    setHours((prev) =>
                      prev.map((d, i) => (i === idx ? { ...d, open: e.target.checked } : d))
                    )
                  }
                  className="rounded border-purple-300 text-purple-700 focus:ring-purple-500"
                />
                <span className="truncate">{item.day.slice(0, 3)}</span>
              </label>

              {item.open ? (
                <div className="flex items-center gap-1">
                  <input
                    type="time"
                    value={item.openTime}
                    onChange={(e) =>
                      setHours((prev) =>
                        prev.map((d, i) => (i === idx ? { ...d, openTime: e.target.value } : d))
                      )
                    }
                    className="bg-purple-50/70 border border-purple-200 rounded-lg px-1.5 py-0.5 text-[11px] font-semibold text-[#1e1b4b]"
                  />
                  <span className="text-[10px] text-purple-900/60">-</span>
                  <input
                    type="time"
                    value={item.closeTime}
                    onChange={(e) =>
                      setHours((prev) =>
                        prev.map((d, i) => (i === idx ? { ...d, closeTime: e.target.value } : d))
                      )
                    }
                    className="bg-purple-50/70 border border-purple-200 rounded-lg px-1.5 py-0.5 text-[11px] font-semibold text-[#1e1b4b]"
                  />
                </div>
              ) : (
                <span className="text-[11px] font-bold text-rose-600 px-2">Closed</span>
              )}
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleApplySameToAll}
            className="px-2.5 py-1.5 rounded-xl bg-white/90 border border-purple-200 text-[11px] font-bold text-purple-900 hover:bg-purple-50 inline-flex items-center gap-1"
          >
            <Check className="w-3.5 h-3.5" /> Same time for all
          </button>
          <button
            type="button"
            disabled={savingHours}
            onClick={() => void handleSaveHours()}
            className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-[11px] font-bold hover:opacity-95 disabled:opacity-60 inline-flex items-center gap-1 shadow-sm"
          >
            <Save className="w-3.5 h-3.5" /> {savingHours ? 'Saving...' : 'Save Hours'}
          </button>
        </div>
      </div>

      {/* 2. Compact AD / BS Calendar Card (Chatbot Size) */}
      <div className="w-full crystal-glass-box rounded-3xl p-4 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-[#1e1b4b] flex items-center gap-1.5">
            <CalendarIcon className="w-4 h-4 text-purple-700" />
            {calMode === 'BS' ? 'कार्यालय पात्रो (BS)' : 'Office Calendar (AD)'}
          </h3>
          <div className="flex items-center gap-1 bg-white/80 border border-purple-200 rounded-lg p-0.5 text-[10px] font-black">
            <button
              type="button"
              onClick={() => setCalMode('BS')}
              className={`px-2 py-0.5 rounded-md transition-colors ${
                calMode === 'BS' ? 'bg-purple-700 text-white' : 'text-purple-900'
              }`}
            >
              BS (नेपाली)
            </button>
            <button
              type="button"
              onClick={() => setCalMode('AD')}
              className={`px-2 py-0.5 rounded-md transition-colors ${
                calMode === 'AD' ? 'bg-purple-700 text-white' : 'text-purple-900'
              }`}
            >
              AD (EN)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 bg-white/75 border border-purple-200/70 rounded-xl px-2.5 py-1.5 text-[10px]">
          <span className="font-bold text-purple-950/75">
            {calMode === 'BS' ? 'साप्ताहिक बिदा:' : 'Weekly Off:'}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={savingHours}
              onClick={() => void toggleWeekendDay(0)}
              className={`px-2 py-0.5 rounded-md font-bold border transition-colors ${
                sundayOff
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-rose-50'
              }`}
            >
              {calMode === 'BS' ? 'आइतबार बिदा' : 'Sun Off'}
            </button>
            <button
              type="button"
              disabled={savingHours}
              onClick={() => void toggleWeekendDay(6)}
              className={`px-2 py-0.5 rounded-md font-bold border transition-colors ${
                saturdayOff
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-rose-50'
              }`}
            >
              {calMode === 'BS' ? 'शनिबार बिदा' : 'Sat Off'}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs font-black text-[#1e1b4b] px-1">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="p-1 rounded-lg hover:bg-white/80 text-purple-800"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span>{monthHeading}</span>
          <button
            type="button"
            onClick={handleNextMonth}
            className="p-1 rounded-lg hover:bg-white/80 text-purple-800"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-purple-900/70">
          {weekdayHeaders.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {calendarCells.map((cell, idx) =>
            cell.empty ? (
              <div key={`empty-${idx}`} />
            ) : (
              <button
                key={cell.isoDate}
                type="button"
                onClick={() => {
                  setSelectedIsoDate(cell.isoDate);
                  setSelectedBsLabel(cell.bsLabel);
                  setPopupOpen(true);
                }}
                className={`relative py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  cell.isToday
                    ? 'bg-purple-700 text-white shadow-sm'
                    : cell.isWeekendOff
                      ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                      : 'bg-white/80 text-[#1e1b4b] hover:bg-purple-100'
                }`}
              >
                {cell.dayLabel}
                {eventsByDate.has(cell.isoDate) && (
                  <span
                    className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full ${
                      eventsByDate.get(cell.isoDate)?.some((e) => e.type === 'HOLIDAY')
                        ? 'bg-rose-500'
                        : 'bg-indigo-500'
                    }`}
                  />
                )}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          onClick={() => setPopupOpen(true)}
          className="w-full py-1.5 rounded-xl bg-white/90 border border-purple-200 text-[11px] font-bold text-purple-900 hover:bg-purple-50 inline-flex items-center justify-center gap-1.5"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          {calMode === 'BS' ? 'बिदा / कार्यक्रम थप्नुहोस् (Popup)' : 'Add Holiday / Event (50% View)'}
        </button>
      </div>

      {/* 3. 50% Screen Size Calendar & Holiday/Event Popup Modal */}
      {popupOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPopupOpen(false);
          }}
        >
          <div className="w-[95vw] md:w-[50vw] max-w-[780px] max-h-[88vh] overflow-y-auto rounded-3xl bg-white border border-purple-200 shadow-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-purple-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-[#1e1b4b] flex items-center gap-2">
                  <CalendarIcon className="w-5 h-5 text-purple-700" />
                  {calMode === 'BS'
                    ? 'कार्यालय पात्रो तथा बिदा / कार्यक्रम व्यवस्थापन'
                    : 'Office Calendar, Holidays & Events'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {calMode === 'BS'
                    ? 'यहाँ थपिएको बिदा वा कार्यक्रम सिधै AI Knowledge Base मा सिंक हुन्छ।'
                    : 'All holidays and events added here are synced live to your AI Knowledge Base.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 bg-purple-50 border border-purple-200 rounded-lg p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setCalMode('BS')}
                    className={`px-2.5 py-1 rounded-md ${
                      calMode === 'BS' ? 'bg-purple-700 text-white' : 'text-purple-900'
                    }`}
                  >
                    BS (नेपाली)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalMode('AD')}
                    className={`px-2.5 py-1 rounded-md ${
                      calMode === 'AD' ? 'bg-purple-700 text-white' : 'text-purple-900'
                    }`}
                  >
                    AD (English)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setPopupOpen(false)}
                  className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
                  aria-label="Close calendar modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-purple-50/70 border border-purple-100 rounded-2xl px-4 py-2.5 text-xs">
              <span className="font-bold text-purple-950">
                {calMode === 'BS' ? 'साप्ताहिक बिदा (Weekly Weekend):' : 'Weekly Weekend Holidays:'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingHours}
                  onClick={() => void toggleWeekendDay(0)}
                  className={`px-3 py-1 rounded-lg font-bold border transition-colors ${
                    sundayOff
                      ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
                  }`}
                >
                  {calMode === 'BS' ? `आइतबार: ${sundayOff ? 'बिदा (ON)' : 'खुला (OFF)'}` : `Sunday: ${sundayOff ? 'Holiday (ON)' : 'Open (OFF)'}`}
                </button>
                <button
                  type="button"
                  disabled={savingHours}
                  onClick={() => void toggleWeekendDay(6)}
                  className={`px-3 py-1 rounded-lg font-bold border transition-colors ${
                    saturdayOff
                      ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
                  }`}
                >
                  {calMode === 'BS' ? `शनिबार: ${saturdayOff ? 'बिदा (ON)' : 'खुला (OFF)'}` : `Saturday: ${saturdayOff ? 'Holiday (ON)' : 'Open (OFF)'}`}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Left: Interactive Calendar Grid */}
              <div className="bg-purple-50/50 border border-purple-100 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between font-black text-sm text-[#1e1b4b]">
                  <button type="button" onClick={handlePrevMonth} className="p-1.5 rounded-lg hover:bg-white">
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span>{monthHeading}</span>
                  <button type="button" onClick={handleNextMonth} className="p-1.5 rounded-lg hover:bg-white">
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-purple-900/70">
                  {weekdayHeaders.map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1 text-center">
                  {calendarCells.map((cell, idx) =>
                    cell.empty ? (
                      <div key={`pop-empty-${idx}`} />
                    ) : (
                      <button
                        key={`pop-${cell.isoDate}`}
                        type="button"
                        onClick={() => {
                          setSelectedIsoDate(cell.isoDate);
                          setSelectedBsLabel(cell.bsLabel);
                        }}
                        className={`relative py-2 rounded-xl text-xs font-bold transition-colors ${
                          cell.isoDate === selectedIsoDate
                            ? 'bg-purple-700 text-white shadow'
                            : cell.isToday
                              ? 'bg-indigo-100 text-indigo-900 border border-indigo-300'
                              : cell.isWeekendOff
                                ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                                : 'bg-white text-[#1e1b4b] hover:bg-purple-100'
                        }`}
                      >
                        {cell.dayLabel}
                        {eventsByDate.has(cell.isoDate) && (
                          <span
                            className={`absolute bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full ${
                              eventsByDate.get(cell.isoDate)?.some((e) => e.type === 'HOLIDAY')
                                ? 'bg-rose-500'
                                : 'bg-emerald-500'
                            }`}
                          />
                        )}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Right: Add Holiday/Event for Selected Date */}
              <div className="space-y-4">
                <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 px-3.5 py-2.5 text-xs">
                  <div className="font-bold text-indigo-900">
                    {calMode === 'BS' ? 'छानिएको मिति:' : 'Selected Date:'}{' '}
                    {calMode === 'BS' ? selectedBsLabel : selectedIsoDate}
                  </div>
                  <div className="text-[11px] text-indigo-700 mt-0.5">
                    AD: {selectedIsoDate} | BS: {selectedBsLabel}
                  </div>
                </div>

                <form onSubmit={(e) => void handleAddEvent(e)} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {calMode === 'BS' ? 'प्रकार छान्नुहोस्' : 'Entry Type'}
                    </label>
                    <select
                      value={eventType}
                      onChange={(e) => setEventType(e.target.value as 'HOLIDAY' | 'EVENT')}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800"
                    >
                      <option value="HOLIDAY">
                        {calMode === 'BS' ? 'सार्वजनिक बिदा (Office Closed)' : 'Public Holiday (Office Closed)'}
                      </option>
                      <option value="EVENT">
                        {calMode === 'BS' ? 'कार्यालय कार्यक्रम / सूचना (Event)' : 'Special Event / Program'}
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {calMode === 'BS' ? 'बिदा वा कार्यक्रमको नाम *' : 'Holiday / Event Title *'}
                    </label>
                    <input
                      required
                      type="text"
                      value={eventTitle}
                      onChange={(e) => setEventTitle(e.target.value)}
                      placeholder={
                        calMode === 'BS' ? 'जस्तै: उधौली पर्व बिदा / वडा शिविर' : 'e.g. Public Holiday / Ward Camp'
                      }
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {calMode === 'BS' ? 'थप विवरण (वैकल्पिक)' : 'Notes for AI (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={eventNotes}
                      onChange={(e) => setEventNotes(e.target.value)}
                      placeholder={
                        calMode === 'BS' ? 'जस्तै: आकस्मिक सेवा मात्र खुला' : 'e.g. Emergency desk open 10am-2pm'
                      }
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingEvents}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-bold hover:opacity-95 disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    {savingEvents
                      ? 'Syncing...'
                      : calMode === 'BS'
                        ? 'सेभ गरी AI मा सिंक गर्नुहोस्'
                        : 'Save & Sync to AI Knowledge Base'}
                  </button>
                </form>

                {selectedDayEvents.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <div className="text-[11px] font-bold text-slate-500 uppercase">
                      {calMode === 'BS' ? 'यस मितिका विवरणहरू' : 'Scheduled on this date'}
                    </div>
                    {selectedDayEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                      >
                        <div>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded mr-1.5 ${
                              ev.type === 'HOLIDAY'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-indigo-100 text-indigo-700'
                            }`}
                          >
                            {ev.type}
                          </span>
                          <span className="font-bold text-slate-800">{ev.title}</span>
                          {ev.notes && <div className="text-[11px] text-slate-500 mt-0.5">{ev.notes}</div>}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteEvent(ev.id)}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
