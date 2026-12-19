export const dynamic = 'force-dynamic';
import { requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { getOrganizationEntitlements } from '@/lib/billing/entitlements';
import OmnichannelAdminClient from './OmnichannelAdminClient';

export default async function AdminOmnichannelPage() {
  await requireSuperAdmin();

  const [organizationsRaw, integrations, pendingPlanEvents] = await Promise.all([
    prisma.organization.findMany({
      where: { id: { not: 'nexus-ai-official' } },
      select: { id: true, name: true, isOmnichannelActive: true },
      orderBy: { name: 'asc' },
    }),
    prisma.omnichannelIntegration.findMany({
      select: {
        id: true,
        organizationId: true,
        provider: true,
        status: true,
        isActive: true,
        requestedBy: true,
        createdAt: true,
        organization: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.webhookEvent.findMany({
      where: {
        eventType: 'BILLING_PLAN_REQUEST',
        status: 'PENDING',
      },
      select: {
        id: true,
        organizationId: true,
        payload: true,
        createdAt: true,
        organization: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const organizations = await Promise.all(
    organizationsRaw.map(async (org) => {
      const ent = await getOrganizationEntitlements(org.id);
      const omnichannelUnlocked =
        Boolean(org.isOmnichannelActive) ||
        !ent.strictLock ||
        ent.unlockedModules.includes('omnichannel');

      return {
        id: org.id,
        name: org.name,
        omnichannelUnlocked,
      };
    })
  );

  const pendingBillingRequests = pendingPlanEvents
    .map((ev) => {
      const payload = (ev.payload as Record<string, unknown>) || {};
      const selectedModules = Array.isArray(payload.selectedModules)
        ? payload.selectedModules.map(String)
        : [];
      return {
        id: ev.id,
        organizationId: ev.organizationId,
        organizationName: ev.organization?.name || 'Unknown',
        planName: String(payload.planName || 'Omnichannel Access'),
        requestedBy: String(payload.requestedByEmail || 'Organization User'),
        selectedModules,
        createdAt: ev.createdAt.toISOString(),
      };
    })
    .filter((req) => req.selectedModules.includes('omnichannel'));

  return (
    <div className="p-8 h-full overflow-y-auto">
      <OmnichannelAdminClient
        organizations={organizations}
        initialIntegrations={JSON.parse(JSON.stringify(integrations))}
        pendingBillingRequests={pendingBillingRequests}
      />
    </div>
  );
}
