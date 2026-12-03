export const dynamic = 'force-dynamic';
import { requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { getPublicGatewaySettings } from '@/lib/billing/paymentGateways';
import { getOrganizationEntitlements, NEXUS_MODULES } from '@/lib/billing/entitlements';
import BillingListClient from './BillingListClient';

export default async function BillingConfigPage() {
  await requireSuperAdmin();

  const [orgs, packages, gatewayConfig] = await Promise.all([
    prisma.organization.findMany({
      include: {
        organizationBalance: true,
        billingTransactions: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        webhookEvents: {
          where: {
            eventType: { in: ['BILLING_PLAN_REQUEST', 'PAYMENT_PAYPAL', 'PAYMENT_FONEPAY'] },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.package.findMany({
      where: { isActive: true },
      orderBy: { calculatedPrice: 'asc' },
    }),
    getPublicGatewaySettings(),
  ]);

  const orgsWithEntitlements = await Promise.all(
    orgs.map(async (org) => {
      const entitlements = await getOrganizationEntitlements(org.id);
      return {
        ...org,
        entitlements,
      };
    })
  );

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-black text-[#1e1b4b]">Billing, Gateways &amp; Service Unlocks</h1>
        <p className="text-sm text-purple-950/70 mt-1">
          Configure PayPal (outside Nepal) &amp; Fonepay (Nepal), verify payment requests, and auto/manually lock or unlock Nexus services per organization.
        </p>
      </div>

      <BillingListClient
        orgs={orgsWithEntitlements}
        packages={packages}
        initialGateways={gatewayConfig}
        modulesCatalog={NEXUS_MODULES}
      />
    </div>
  );
}
