export const dynamic = 'force-dynamic';
import { CallStatus } from '@prisma/client';
import { requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { getControlUrlCandidates } from '@/lib/telephony/sip-probe';
import { CallLogsClient } from './CallLogsClient';

async function loadInitialGateway() {
  for (const base of getControlUrlCandidates()) {
    try {
      const [healthRes, logsRes, callsRes] = await Promise.all([
        fetch(`${base}/health`, { signal: AbortSignal.timeout(1200) }).catch(() => null),
        fetch(`${base}/logs`, { signal: AbortSignal.timeout(1200) }).catch(() => null),
        fetch(`${base}/calls`, { signal: AbortSignal.timeout(1200) }).catch(() => null),
      ]);
      if (healthRes?.ok) {
        const health = (await healthRes.json()) as Record<string, unknown>;
        const logsData = logsRes?.ok ? ((await logsRes.json()) as { logs?: unknown[] }) : { logs: [] };
        const callsData = callsRes?.ok ? ((await callsRes.json()) as { calls?: unknown[] }) : { calls: [] };
        return {
          online: true,
          health,
          liveLogs: Array.isArray(logsData.logs) ? logsData.logs : [],
          activeCalls: Array.isArray(callsData.calls) ? callsData.calls : [],
        };
      }
    } catch {
      // try next loopback URL
    }
  }
  return { online: false, health: null, liveLogs: [], activeCalls: [] };
}

export default async function AdminCallLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ organizationId?: string; status?: string }>;
}) {
  await requireSuperAdmin();
  const resolvedParams = await searchParams;
  const organizationId = resolvedParams.organizationId?.trim() || '';
  const statusParam = resolvedParams.status?.trim().toUpperCase() || 'ALL';
  const validStatus =
    statusParam !== 'ALL' && Object.values(CallStatus).includes(statusParam as CallStatus)
      ? (statusParam as CallStatus)
      : undefined;

  const [organizations, calls, gatewayEvents, liveGateway] = await Promise.all([
    prisma.organization.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
    prisma.call.findMany({
      where: {
        ...(organizationId ? { organizationId } : {}),
        ...(validStatus ? { status: validStatus } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        organization: { select: { id: true, name: true } },
      },
    }),
    prisma.webhookEvent.findMany({
      where: {
        eventType: 'SIP_GATEWAY_EVENT',
        ...(organizationId ? { OR: [{ organizationId }, { organizationId: null }] } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
    }),
    loadInitialGateway(),
  ]);

  return (
    <div className="p-6 md:p-8 h-full overflow-y-auto">
      <CallLogsClient
        initialOrganizations={JSON.parse(JSON.stringify(organizations))}
        initialCalls={JSON.parse(JSON.stringify(calls))}
        initialGatewayEvents={JSON.parse(JSON.stringify(gatewayEvents))}
        initialLiveGateway={JSON.parse(JSON.stringify(liveGateway))}
        initialOrgId={organizationId}
        initialStatus={statusParam}
      />
    </div>
  );
}
