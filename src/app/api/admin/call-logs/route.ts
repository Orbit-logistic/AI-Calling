import { NextResponse } from 'next/server';
import { CallStatus, Prisma } from '@prisma/client';
import { requireSuperAdmin, withAuth } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { getControlUrlCandidates } from '@/lib/telephony/sip-probe';

async function fetchGatewaySnapshot(organizationId?: string | null) {
  for (const base of getControlUrlCandidates()) {
    try {
      const qs = organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : '';
      const [healthRes, logsRes, callsRes] = await Promise.all([
        fetch(`${base}/health`, { signal: AbortSignal.timeout(1200) }).catch(() => null),
        fetch(`${base}/logs${qs}`, { signal: AbortSignal.timeout(1200) }).catch(() => null),
        fetch(`${base}/calls${qs}`, { signal: AbortSignal.timeout(1200) }).catch(() => null),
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

const VALID_CALL_STATUSES = new Set<string>(Object.values(CallStatus));

async function getAdminCallLogs(request: Request) {
  await requireSuperAdmin();
  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get('organizationId')?.trim() || '';
  const statusParam = searchParams.get('status')?.trim().toUpperCase() || '';
  const search = searchParams.get('search')?.trim() || '';
  const limitRaw = parseInt(searchParams.get('limit') || '100', 10);
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 250) : 100;

  const where: Prisma.CallWhereInput = {};
  if (organizationId) {
    where.organizationId = organizationId;
  }
  if (statusParam && statusParam !== 'ALL' && VALID_CALL_STATUSES.has(statusParam)) {
    where.status = statusParam as CallStatus;
  }
  if (search) {
    where.OR = [
      { fromNumber: { contains: search, mode: 'insensitive' } },
      { toNumber: { contains: search, mode: 'insensitive' } },
      { failureReason: { contains: search, mode: 'insensitive' } },
      { summaryText: { contains: search, mode: 'insensitive' } },
      { providerCallId: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [organizations, calls, gatewayEvents, liveGateway] = await Promise.all([
    prisma.organization.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
    prisma.call.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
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
    fetchGatewaySnapshot(organizationId || null),
  ]);

  return NextResponse.json({
    organizations,
    calls,
    gatewayEvents,
    liveGateway,
  });
}

export const GET = withAuth(getAdminCallLogs);
