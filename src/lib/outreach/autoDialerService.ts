import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { getFreeBusyAndUpcoming } from '@/lib/googleCalendar';
import type { DateBucket } from './contactSyncService';

export interface QuietHoursConfig {
  start?: string; // e.g. "19:00"
  end?: string; // e.g. "09:30"
  tz?: string; // e.g. "Asia/Kathmandu"
  tzOffsetMinutes?: number;
  holidayDates?: string[];
}

export interface ClaimedOutreachContact {
  id: string;
  organizationId: string;
  fullName: string;
  phone: string;
  category: string;
  dateBucket: string;
  targetStaffId: string | null;
  targetDepartment: string | null;
  attempts: number;
  metadataJson: unknown;
}

const VALID_BUCKETS: DateBucket[] = ['overdue', 'due_today', 'upcoming'];

function parseHmToMinutes(hm: string | undefined, fallbackMinutes: number): number {
  const m = String(hm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallbackMinutes;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return fallbackMinutes;
  return h * 60 + min;
}

export function getOffsetMinutesForTz(tz?: string, explicitOffset?: number): number {
  if (typeof explicitOffset === 'number' && Number.isFinite(explicitOffset)) {
    return explicitOffset;
  }
  const normalized = String(tz || 'Asia/Kathmandu').toLowerCase();
  if (normalized.includes('kathmandu') || normalized.includes('nepal')) return 5 * 60 + 45;
  if (normalized.includes('utc') || normalized === 'gmt') return 0;
  return 5 * 60 + 45;
}

/**
 * Checks whether `now` falls inside configured quiet hours or holiday dates.
 * Default quiet hours: 19:00 to 09:30 Asia/Kathmandu (allows 09:30-19:00).
 */
export function isWithinQuietHours(
  config: QuietHoursConfig | null | undefined,
  now: Date = new Date()
): { isQuiet: boolean; reason?: 'QUIET_HOURS' | 'PUBLIC_HOLIDAY'; localTimeHm: string; localDateYmd: string } {
  const cfg = config || {};
  const offsetMin = getOffsetMinutesForTz(cfg.tz, cfg.tzOffsetMinutes);
  const localDate = new Date(now.getTime() + offsetMin * 60_000);
  const localDateYmd = localDate.toISOString().slice(0, 10);
  const localHours = localDate.getUTCHours();
  const localMins = localDate.getUTCMinutes();
  const nowMinutes = localHours * 60 + localMins;
  const localTimeHm = `${String(localHours).padStart(2, '0')}:${String(localMins).padStart(2, '0')}`;

  if (Array.isArray(cfg.holidayDates) && cfg.holidayDates.includes(localDateYmd)) {
    return { isQuiet: true, reason: 'PUBLIC_HOLIDAY', localTimeHm, localDateYmd };
  }

  const startMin = parseHmToMinutes(cfg.start, 19 * 60); // 19:00
  const endMin = parseHmToMinutes(cfg.end, 9 * 60 + 30); // 09:30

  let isQuiet = false;
  if (startMin > endMin) {
    // Overnight quiet span e.g. 19:00 -> 09:30
    isQuiet = nowMinutes >= startMin || nowMinutes < endMin;
  } else if (startMin < endMin) {
    isQuiet = nowMinutes >= startMin && nowMinutes < endMin;
  }

  return {
    isQuiet,
    ...(isQuiet ? { reason: 'QUIET_HOURS' as const } : {}),
    localTimeHm,
    localDateYmd,
  };
}

export function evaluateCampaignDialEligibility(params: {
  autoColdCallEnabled: boolean;
  campaign: {
    status: string;
    autoDialEnabled: boolean;
    requireApproval: boolean;
    quietHoursJson?: unknown;
  };
  remainingMinutes: number;
  busyIntervals?: Array<{ startMs: number; endMs: number }>;
  now?: Date;
}): {
  eligible: boolean;
  code?:
    | 'ORG_POLICY_DISABLED'
    | 'CAMPAIGN_REQUIRES_APPROVAL_OR_PAUSED'
    | 'INSUFFICIENT_BALANCE'
    | 'QUIET_HOURS'
    | 'PUBLIC_HOLIDAY'
    | 'CALENDAR_BUSY';
  message?: string;
} {
  const now = params.now || new Date();

  if (!params.autoColdCallEnabled) {
    return {
      eligible: false,
      code: 'ORG_POLICY_DISABLED',
      message: 'Organization Auto Cold Calling policy is disabled.',
    };
  }

  if (
    params.campaign.status !== 'active' ||
    params.campaign.requireApproval ||
    !params.campaign.autoDialEnabled
  ) {
    return {
      eligible: false,
      code: 'CAMPAIGN_REQUIRES_APPROVAL_OR_PAUSED',
      message: 'Campaign is either not active, paused, or locked under Manual Approval mode.',
    };
  }

  if (params.remainingMinutes <= 0) {
    return {
      eligible: false,
      code: 'INSUFFICIENT_BALANCE',
      message: 'Insufficient voice minutes balance for auto-dialing.',
    };
  }

  const quietCfg = (params.campaign.quietHoursJson || {}) as QuietHoursConfig;
  const quiet = isWithinQuietHours(quietCfg, now);
  if (quiet.isQuiet) {
    return {
      eligible: false,
      code: quiet.reason || 'QUIET_HOURS',
      message: `Deferred due to ${quiet.reason === 'PUBLIC_HOLIDAY' ? 'public holiday' : 'quiet hours'} (${quiet.localTimeHm} ${quietCfg.tz || 'Asia/Kathmandu'}).`,
    };
  }

  const nowMs = now.getTime();
  const isCalendarBusyNow = (params.busyIntervals || []).some(
    (b) => nowMs >= b.startMs && nowMs < b.endMs
  );
  if (isCalendarBusyNow) {
    return {
      eligible: false,
      code: 'CALENDAR_BUSY',
      message: 'Deferred because target Google Calendar event is currently busy.',
    };
  }

  return { eligible: true };
}

export async function claimEligibleOutreachBatch(params: {
  organizationId: string;
  targetBuckets: string[];
  maxAttempts: number;
  limit: number;
  workerId: string;
  leaseMinutes?: number;
}): Promise<ClaimedOutreachContact[]> {
  const safeBuckets = params.targetBuckets.filter((b): b is DateBucket =>
    VALID_BUCKETS.includes(b as DateBucket)
  );
  if (safeBuckets.length === 0 || params.limit <= 0) {
    return [];
  }

  const safeLimit = Math.min(20, Math.max(1, Math.floor(params.limit)));
  const safeMaxAttempts = Math.min(10, Math.max(1, Math.floor(params.maxAttempts)));
  const leaseMin = Math.max(1, params.leaseMinutes ?? 5);

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.$queryRaw<ClaimedOutreachContact[]>(
      Prisma.sql`
        WITH candidate AS (
          SELECT id
          FROM "OutreachContact"
          WHERE "organizationId" = ${params.organizationId}
            AND "consentStatus" = 'granted'
            AND ("consentExpiresAt" IS NULL OR "consentExpiresAt" > NOW())
            AND "dateBucket" IN (${Prisma.join(safeBuckets)})
            AND "status" IN ('pending', 'missed', 'overdue', 'failed')
            AND "attempts" < ${safeMaxAttempts}
            AND ("nextRetryAt" IS NULL OR "nextRetryAt" <= NOW())
            AND ("claimedAt" IS NULL OR "claimedAt" < NOW() - (${leaseMin} * INTERVAL '1 minute'))
          ORDER BY
            CASE "dateBucket"
              WHEN 'overdue' THEN 0
              WHEN 'due_today' THEN 1
              ELSE 2
            END ASC,
            "dueDate" ASC NULLS LAST,
            "createdAt" ASC
          LIMIT ${safeLimit}
          FOR UPDATE SKIP LOCKED
        )
        UPDATE "OutreachContact" c
        SET
          "claimedBy" = ${params.workerId},
          "claimedAt" = NOW(),
          "status" = 'in_progress',
          "updatedAt" = NOW()
        FROM candidate
        WHERE c.id = candidate.id
        RETURNING
          c.id,
          c."organizationId",
          c."fullName",
          c.phone,
          c.category,
          c."dateBucket",
          c."targetStaffId",
          c."targetDepartment",
          c.attempts,
          c."metadataJson"
      `
    );

    return claimed || [];
  });
}

export async function recordDialAttemptOutcome(params: {
  organizationId: string;
  contactId: string;
  outcome: 'completed' | 'no_answer' | 'busy' | 'failed' | 'dnc_requested';
  callId: string;
  cooldownMinutes?: number;
}) {
  const cooldownMs = Math.max(5, params.cooldownMinutes ?? 120) * 60_000;
  const isRetryable =
    params.outcome === 'no_answer' || params.outcome === 'busy' || params.outcome === 'failed';

  return prisma.outreachContact.updateMany({
    where: { id: params.contactId, organizationId: params.organizationId },
    data: {
      attempts: { increment: 1 },
      lastCallId: params.callId,
      claimedBy: null,
      claimedAt: null,
      ...(params.outcome === 'dnc_requested'
        ? {
            consentStatus: 'dnc',
            status: 'dnc',
            nextRetryAt: null,
          }
        : isRetryable
          ? {
              status: 'failed',
              nextRetryAt: new Date(Date.now() + cooldownMs),
            }
          : {
              status: 'dialed',
              nextRetryAt: null,
            }),
    },
  });
}

export async function runAutoDialCampaignCycle(params: {
  organizationId: string;
  campaignId: string;
  workerId: string;
  dispatchCall: (item: {
    contact: ClaimedOutreachContact;
    callId: string;
    script: string;
    language: string;
  }) => Promise<void>;
  now?: Date;
}) {
  const now = params.now || new Date();
  const [org, campaign, balance, trunks] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: params.organizationId },
      select: { id: true, autoColdCallEnabled: true },
    }),
    prisma.coldCampaign.findFirst({
      where: { id: params.campaignId, organizationId: params.organizationId },
    }),
    prisma.organizationBalance.findUnique({
      where: { organizationId: params.organizationId },
      select: { remainingMinutes: true },
    }),
    prisma.organizationSipTrunk.findMany({
      where: { organizationId: params.organizationId, status: 'ACTIVE' },
      select: { maxConcurrentCalls: true },
    }),
  ]);

  if (!org || !campaign) {
    return { ok: false, skipped: true, code: 'NOT_FOUND', claimed: 0, dialed: 0 };
  }

  const cal = await getFreeBusyAndUpcoming(params.organizationId, campaign.targetStaffId, {
    timeMinIso: now.toISOString(),
    timeMaxIso: new Date(now.getTime() + 60 * 60_000).toISOString(),
    maxResults: 5,
  }).catch(() => ({ busyIntervals: [] as Array<{ startMs: number; endMs: number }> }));

  const gate = evaluateCampaignDialEligibility({
    autoColdCallEnabled: org.autoColdCallEnabled,
    campaign,
    remainingMinutes: balance?.remainingMinutes ?? 0,
    busyIntervals: cal.busyIntervals,
    now,
  });

  if (!gate.eligible) {
    return {
      ok: true,
      skipped: true,
      code: gate.code,
      message: gate.message,
      claimed: 0,
      dialed: 0,
    };
  }

  const sipCapacity = trunks.reduce((acc, t) => acc + Math.max(0, t.maxConcurrentCalls || 0), 0);
  const effectiveLimit = sipCapacity > 0 ? Math.min(campaign.concurrencyCap, sipCapacity) : campaign.concurrencyCap;
  const targetBuckets = Array.isArray(campaign.targetBuckets)
    ? (campaign.targetBuckets as string[])
    : ['overdue', 'due_today'];

  const batch = await claimEligibleOutreachBatch({
    organizationId: params.organizationId,
    targetBuckets,
    maxAttempts: campaign.maxAttempts,
    limit: effectiveLimit,
    workerId: params.workerId,
  });

  let dialed = 0;
  let failed = 0;
  for (const contact of batch) {
    const callId = `cold-${campaign.id}-${contact.id}-a${contact.attempts + 1}`;
    const script = (campaign.pitchScript || 'नमस्ते {{name}} ज्यू, तपाईंको बाँकी सेवा/अपोइन्टमेन्ट सम्बन्धी जानकारीका लागि फोन गरिएको हो।').replace(
      /\{\{name\}\}/g,
      contact.fullName
    );
    try {
      await params.dispatchCall({
        contact,
        callId,
        script,
        language: campaign.language || 'ne-NP',
      });
      await prisma.outreachContact.updateMany({
        where: { id: contact.id, organizationId: params.organizationId },
        data: {
          attempts: { increment: 1 },
          lastCallId: callId,
          status: 'dialed',
          claimedBy: null,
          claimedAt: null,
        },
      });
      dialed += 1;
    } catch {
      await recordDialAttemptOutcome({
        organizationId: params.organizationId,
        contactId: contact.id,
        outcome: 'failed',
        callId,
        cooldownMinutes: campaign.cooldownMinutes,
      });
      failed += 1;
    }
  }

  return {
    ok: true,
    skipped: false,
    claimed: batch.length,
    dialed,
    failed,
  };
}
