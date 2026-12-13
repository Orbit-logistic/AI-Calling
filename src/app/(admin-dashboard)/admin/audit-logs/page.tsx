export const dynamic = 'force-dynamic';
export const revalidate = 0;

import { requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { AuditLogsClient, type AuditCallSummaryItem, type AuditLogItem } from './AuditLogsClient';

const OTHER_ORGS_ID = '__OTHER__';

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ organizationId?: string }>;
}) {
  await requireSuperAdmin();
  const resolved = await searchParams;
  const initialOrgId = resolved.organizationId?.trim() || '';

  const [organizations, auditStats, callStats] = await Promise.all([
    prisma.organization.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        commerceMinutes: true,
        organizationBalance: {
          select: { remainingMinutes: true },
        },
      },
    }),
    prisma.auditLog.groupBy({
      by: ['organizationId'],
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    prisma.call.groupBy({
      by: ['organizationId'],
      _count: { _all: true },
      _max: { createdAt: true },
    }),
  ]);

  const knownOrgIds = new Set(organizations.map((org) => org.id));
  const auditStatMap = new Map(
    auditStats.map((s) => [s.organizationId, { count: s._count._all, latest: s._max.createdAt }])
  );
  const callStatMap = new Map(
    callStats.map((s) => [s.organizationId, { count: s._count._all, latest: s._max.createdAt }])
  );

  let unmappedAuditCount = 0;
  let unmappedLatestDate: Date | null = null;
  for (const stat of auditStats) {
    if (!knownOrgIds.has(stat.organizationId)) {
      unmappedAuditCount += stat._count._all;
      if (stat._max.createdAt && (!unmappedLatestDate || stat._max.createdAt > unmappedLatestDate)) {
        unmappedLatestDate = stat._max.createdAt;
      }
    }
  }

  let initialLogs: AuditLogItem[] = [];
  let initialCalls: AuditCallSummaryItem[] = [];

  if (initialOrgId === OTHER_ORGS_ID) {
    const knownIds = organizations.map((o) => o.id);
    const logs = await prisma.auditLog.findMany({
      where: knownIds.length > 0 ? { organizationId: { notIn: knownIds } } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    initialLogs = logs.map((l) => ({
      ...l,
      createdAt: l.createdAt.toISOString(),
    }));
  } else if (initialOrgId && knownOrgIds.has(initialOrgId)) {
    const [logs, calls] = await Promise.all([
      prisma.auditLog.findMany({
        where: { organizationId: initialOrgId },
        orderBy: { createdAt: 'desc' },
        take: 300,
      }),
      prisma.call.findMany({
        where: { organizationId: initialOrgId },
        orderBy: { createdAt: 'desc' },
        take: 200,
        select: {
          id: true,
          organizationId: true,
          fromNumber: true,
          toNumber: true,
          status: true,
          durationSeconds: true,
          summaryText: true,
          transcriptText: true,
          createdAt: true,
        },
      }),
    ]);

    initialLogs = logs.map((l) => ({
      ...l,
      createdAt: l.createdAt.toISOString(),
    }));
    initialCalls = calls.map((c) => ({
      ...c,
      createdAt: c.createdAt.toISOString(),
    }));
  }

  return (
    <AuditLogsClient
      organizations={organizations.map((org) => {
        const aStat = auditStatMap.get(org.id);
        const cStat = callStatMap.get(org.id);
        const latestLog = aStat?.latest ?? null;
        const latestCall = cStat?.latest ?? null;
        const latestActivity =
          latestLog && latestCall
            ? latestLog > latestCall
              ? latestLog
              : latestCall
            : latestLog || latestCall;

        return {
          id: org.id,
          name: org.name,
          voiceBalanceMinutes: org.organizationBalance?.remainingMinutes ?? 0,
          messageCredits: org.commerceMinutes ?? 0,
          auditCount: aStat?.count ?? 0,
          callCount: cStat?.count ?? 0,
          latestActivity: latestActivity ? latestActivity.toISOString() : null,
        };
      })}
      unmappedSummary={{
        auditCount: unmappedAuditCount,
        latestActivity: unmappedLatestDate ? unmappedLatestDate.toISOString() : null,
      }}
      initialLogs={initialLogs}
      initialCalls={initialCalls}
      initialOrgId={initialOrgId && (initialOrgId === OTHER_ORGS_ID || knownOrgIds.has(initialOrgId)) ? initialOrgId : ''}
    />
  );
}
