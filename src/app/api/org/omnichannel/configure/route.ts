import { NextResponse } from 'next/server';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { encryptSecret } from '@/lib/encryption';
import {
  isOmnichannelProvider,
  OMNICHANNEL_CREDENTIAL_FIELDS,
} from '@/lib/omnichannel-credentials';

export async function POST(request: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const body = await request.json();
    const provider = body.provider;

    if (!isOmnichannelProvider(provider)) {
      return NextResponse.json({ error: 'A valid provider is required.' }, { status: 400 });
    }

    if (!body.credentials || typeof body.credentials !== 'object' || Array.isArray(body.credentials)) {
      return NextResponse.json({ error: 'Integration credentials are required.' }, { status: 400 });
    }

    const [integration, org, featureConfigs] = await Promise.all([
      prisma.omnichannelIntegration.findUnique({
        where: {
          organizationId_provider: {
            organizationId,
            provider,
          },
        },
      }),
      typeof prisma.organization?.findUnique === 'function'
        ? prisma.organization.findUnique({
            where: { id: organizationId },
            select: { isOmnichannelActive: true },
          })
        : Promise.resolve(null),
      typeof prisma.featureConfiguration?.findMany === 'function'
        ? prisma.featureConfiguration.findMany({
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
        : Promise.resolve([]),
    ]);

    const socialCfg = featureConfigs.find((c) => c.featureKey === 'SOCIAL_INTEGRATIONS');
    const lockCfg = featureConfigs.find((c) => c.featureKey === 'CALL_TAGGING');
    const hasExplicitStrictOff =
      Boolean(lockCfg) &&
      (lockCfg?.configData as { strictLock?: boolean } | null)?.strictLock === false;
    const isModuleUnlocked =
      Boolean(org?.isOmnichannelActive) ||
      Boolean(socialCfg?.isEnabledByAdmin) ||
      Boolean(socialCfg?.isUnlockedByPayment) ||
      hasExplicitStrictOff;

    if (!integration && !isModuleUnlocked) {
      return NextResponse.json({ error: 'Request approval before configuring this integration.' }, { status: 404 });
    }
    if (
      integration &&
      integration.status !== 'APPROVED' &&
      integration.status !== 'ACTIVE' &&
      !isModuleUnlocked
    ) {
      return NextResponse.json({ error: 'This integration has not been approved yet.' }, { status: 403 });
    }

    const credentials: Record<string, string> = {};
    for (const field of OMNICHANNEL_CREDENTIAL_FIELDS[provider]) {
      const value = body.credentials[field.key];
      if (typeof value !== 'string' || !value.trim()) {
        return NextResponse.json({ error: `${field.label} is required.` }, { status: 400 });
      }

      const normalizedValue = value.trim();
      if (field.type === 'url') {
        try {
          const endpoint = new URL(normalizedValue);
          if (endpoint.protocol !== 'https:') throw new Error('HTTPS required');
        } catch {
          return NextResponse.json({ error: 'Webhook URL must be a valid HTTPS URL.' }, { status: 400 });
        }
      }
      credentials[field.key] = normalizedValue;
    }

    const encryptedCredentials = encryptSecret(JSON.stringify(credentials));
    if (integration) {
      await prisma.omnichannelIntegration.update({
        where: { id: integration.id },
        data: {
          credentials: { encrypted: encryptedCredentials },
          isActive: true,
          status: 'ACTIVE',
        },
      });
    } else {
      await prisma.omnichannelIntegration.create({
        data: {
          organizationId,
          provider,
          credentials: { encrypted: encryptedCredentials },
          isActive: true,
          status: 'ACTIVE',
        },
      });
    }

    return NextResponse.json({ success: true, status: 'ACTIVE' });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Configure Omnichannel Integration Error:', error);
    return NextResponse.json({ error: 'Failed to save integration credentials.' }, { status: 500 });
  }
}
