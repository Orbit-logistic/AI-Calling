export const dynamic = 'force-dynamic';

import { requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { AuditLogsClient } from './AuditLogsClient';

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ organizationId?: string }>;
}) {
  await requireSuperAdmin();
  const resolved = await searchParams;
  const initialOrgId = resolved.organizationId?.trim() || '';

  const [organizations, logs, calls] = await Promise.all([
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
    prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 300,
    }),
    prisma.call.findMany({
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

  return (
    <AuditLogsClient
      organizations={organizations.map((org) => ({
        id: org.id,
        name: org.name,
        voiceBalanceMinutes: org.organizationBalance?.remainingMinutes ?? 0,
        messageCredits: org.commerceMinutes ?? 0,
      }))}
      logs={logs.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      }))}
      calls={calls.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
      }))}
      initialOrgId={initialOrgId}
    />
  );
}
