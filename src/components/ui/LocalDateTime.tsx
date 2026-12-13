'use client';

import { useSyncExternalStore } from 'react';

export const NEPAL_TIME_ZONE = 'Asia/Kathmandu';
const NEPAL_LOCALE = 'en-US';

const nepalDateFormatter = new Intl.DateTimeFormat(NEPAL_LOCALE, {
  timeZone: NEPAL_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

const nepalTimeFormatter = new Intl.DateTimeFormat(NEPAL_LOCALE, {
  timeZone: NEPAL_TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

const nepalDateTimeFormatter = new Intl.DateTimeFormat(NEPAL_LOCALE, {
  timeZone: NEPAL_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

const emptySubscribe = () => () => {};

export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

function parseTimestamp(iso: string | Date | null | undefined): Date | null {
  if (!iso) return null;
  const date = iso instanceof Date ? iso : new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatNepalDate(iso: string | Date | null | undefined): string {
  const date = parseTimestamp(iso);
  if (!date) return '—';
  return nepalDateFormatter.format(date);
}

export function formatNepalTime(iso: string | Date | null | undefined): string {
  const date = parseTimestamp(iso);
  if (!date) return '--:--:--';
  return nepalTimeFormatter.format(date);
}

export function formatNepalDateTime(iso: string | Date | null | undefined): string {
  const date = parseTimestamp(iso);
  if (!date) return '—';
  return nepalDateTimeFormatter.format(date);
}

export function formatClientDate(iso: string | Date | null | undefined, _hydrated = true): string {
  return formatNepalDate(iso);
}

export function formatClientTime(iso: string | Date | null | undefined, _hydrated = true): string {
  return formatNepalTime(iso);
}

export function formatClientDateTime(iso: string | Date | null | undefined, _hydrated = true): string {
  return formatNepalDateTime(iso);
}

export function LocalDateTime({
  value,
  mode = 'datetime',
  className,
}: {
  value: string | Date | null | undefined;
  mode?: 'date' | 'time' | 'datetime';
  className?: string;
}) {
  const formatted =
    mode === 'date'
      ? formatNepalDate(value)
      : mode === 'time'
        ? formatNepalTime(value)
        : formatNepalDateTime(value);

  return (
    <span className={className} suppressHydrationWarning>
      {formatted}
    </span>
  );
}
