'use client';

let cachedData: Record<string, unknown> | null = null;
let cacheExpiresAt = 0;
let inFlightPromise: Promise<Record<string, unknown> | null> | null = null;

const TTL_MS = 20_000;

export async function fetchOrgPlanRequestCached(forceRefresh = false): Promise<Record<string, unknown> | null> {
  const now = Date.now();
  if (!forceRefresh && cachedData && now < cacheExpiresAt) {
    return cachedData;
  }
  if (!forceRefresh && inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = fetch('/api/org/billing/plan-request', { cache: 'no-store' })
    .then(async (res) => {
      if (!res.ok) return null;
      const json = (await res.json()) as Record<string, unknown>;
      cachedData = json;
      cacheExpiresAt = Date.now() + TTL_MS;
      return json;
    })
    .catch(() => null)
    .finally(() => {
      inFlightPromise = null;
    });

  return inFlightPromise;
}
