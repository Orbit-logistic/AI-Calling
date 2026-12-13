export interface PlanRequestPayload {
  entitlements?: { strictLock?: boolean; unlockedModules?: string[] };
  userAccess?: { role?: string; restrictModules?: boolean; allowedModules?: string[] };
  remainingMinutes?: number;
  [key: string]: unknown;
}

const TTL_MS = 20_000;
let cachedPayload: { data: PlanRequestPayload; expiresAt: number } | null = null;
let inFlightPromise: Promise<PlanRequestPayload | null> | null = null;

/**
 * Deduplicates concurrent /api/org/billing/plan-request calls from DualSidebar & ClientModuleGate
 * and caches the result briefly so route transitions don't double-hit Postgres.
 */
export async function fetchPlanRequestCached(force = false): Promise<PlanRequestPayload | null> {
  const now = Date.now();
  if (!force && cachedPayload && now < cachedPayload.expiresAt) {
    return cachedPayload.data;
  }
  if (!force && inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = fetch('/api/org/billing/plan-request', { cache: 'no-store' })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as PlanRequestPayload;
      cachedPayload = { data, expiresAt: Date.now() + TTL_MS };
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inFlightPromise = null;
    });

  return inFlightPromise;
}

export function invalidatePlanRequestCache(): void {
  cachedPayload = null;
}
