export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { requireSuperAdmin, withAuth } from '@/lib/authorization';
import { prisma } from '@/lib/db';

const OTHER_ORGS_ID = '__OTHER__';

async function getAdminAuditLogs(request: Request) {
  await requireSuperAdmin();
  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get('organizationId')?.trim() || '';

  if (!organizationId) {
    return NextResponse.json(
      {
        error: 'organizationId is required. Please choose an organization first.',
        organizationId: null,
        logs: [],
        calls: [],
      },
      {
        status: 400,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      }
    );
  }

  if (organizationId === OTHER_ORGS_ID) {
    const knownOrgs = await prisma.organization.findMany({
      select: { id: true },
    });
    const knownIds = knownOrgs.map((org) => org.id);

    const logs = await prisma.auditLog.findMany({
      where: knownIds.length > 0 ? { organizationId: { notIn: knownIds } } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 300,
    });

    return NextResponse.json(
      {
        organizationId,
        logs: logs.map((l) => ({
          ...l,
          createdAt: l.createdAt.toISOString(),
        })),
        calls: [],
      },
      {
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      }
    );
  }

  const [logs, calls] = await Promise.all([
    prisma.auditLog.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 300,
    }),
    prisma.call.findMany({
      where: { organizationId },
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

  return NextResponse.json(
    {
      organizationId,
      logs: logs.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      })),
      calls: calls.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
      })),
    },
    {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    }
  );
}

export const GET = withAuth(getAdminAuditLogs);
