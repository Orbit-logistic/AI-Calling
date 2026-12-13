import { requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { CallSummaryClient } from './CallSummaryClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function CallSummaryPage({
  searchParams,
}: {
  searchParams: Promise<{ organizationId?: string }>;
}) {
  await requireSuperAdmin();
  const resolved = await searchParams;
  const initialOrgId = resolved.organizationId?.trim() || '';

  const [organizations, calls] = await Promise.all([
    prisma.organization.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
    prisma.call.findMany({
      orderBy: { createdAt: 'desc' },
      include: { organization: { select: { name: true } } },
      take: 200,
    }),
  ]);

  return (
    <CallSummaryClient
      organizations={organizations}
      calls={calls.map((c) => ({
        id: c.id,
        organizationId: c.organizationId,
        organizationName: c.organization?.name || c.organizationId,
        fromNumber: c.fromNumber,
        toNumber: c.toNumber,
        status: c.status,
        durationSeconds: c.durationSeconds,
        summaryText: c.summaryText,
        transcriptText: c.transcriptText,
        createdAt: c.createdAt.toISOString(),
      }))}
      initialOrgId={initialOrgId}
    />
  );
}
