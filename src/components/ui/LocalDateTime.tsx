'use client';

import { useSyncExternalStore } from 'react';

const emptySubscribe = () => () => {};

export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export function formatClientDate(iso: string | Date | null | undefined, hydrated: boolean): string {
  if (!iso || !hydrated) return '—';
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString();
}

export function formatClientTime(iso: string | Date | null | undefined, hydrated: boolean): string {
  if (!iso || !hydrated) return '--:--:--';
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  return date.toLocaleTimeString();
}

export function formatClientDateTime(iso: string | Date | null | undefined, hydrated: boolean): string {
  if (!iso || !hydrated) return '—';
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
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
  const hydrated = useIsHydrated();
  const formatted =
    mode === 'date'
      ? formatClientDate(value, hydrated)
      : mode === 'time'
        ? formatClientTime(value, hydrated)
        : formatClientDateTime(value, hydrated);

  return (
    <span className={className} suppressHydrationWarning>
      {formatted}
    </span>
  );
}
