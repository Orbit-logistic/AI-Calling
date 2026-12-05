import { NextResponse } from 'next/server';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { prisma } from '@/lib/db';

export async function GET() {
  try {
    const { organizationId } = await requireOrganizationMember();

    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { commerceMinutes: true, isOmnichannelActive: true },
    });

    const featureConfigs =
      typeof prisma.featureConfiguration?.findMany === 'function'
        ? await prisma.featureConfiguration.findMany({
            where: {
              organizationId,
              featureKey: { in: ['SOCIAL_INTEGRATIONS', 'CALL_TAGGING'] },
            },
            select: {
              featureKey: true,
              isEnabledByAdmin: true,
              isUnlockedByPayment: true,
              configData: true,
            },
          })
        : [];

    const socialCfg = featureConfigs.find((c) => c.featureKey === 'SOCIAL_INTEGRATIONS');
    const lockCfg = featureConfigs.find((c) => c.featureKey === 'CALL_TAGGING');
    const hasExplicitStrictOff =
      Boolean(lockCfg) &&
      (lockCfg?.configData as { strictLock?: boolean } | null)?.strictLock === false;

    const isOmnichannelUnlocked =
      Boolean(org?.isOmnichannelActive) ||
      Boolean(socialCfg?.isEnabledByAdmin) ||
      Boolean(socialCfg?.isUnlockedByPayment) ||
      hasExplicitStrictOff;

    const integrations = await prisma.omnichannelIntegration.findMany({
      where: { organizationId },
      select: { provider: true, isActive: true, status: true },
    });

    return NextResponse.json({
      integrations: integrations.map((integration) => {
        const effectiveStatus =
          isOmnichannelUnlocked && integration.status === 'PENDING'
            ? 'APPROVED'
            : integration.status;

        return {
          provider: integration.provider,
          isActive: integration.isActive,
          status: effectiveStatus,
          isConfigured: effectiveStatus === 'ACTIVE' && integration.isActive,
        };
      }),
      isOmnichannelUnlocked,
      commerceMinutes: org?.commerceMinutes || 0,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Fetch Integrations Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
