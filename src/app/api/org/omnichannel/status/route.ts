import { NextResponse } from 'next/server';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { prisma } from '@/lib/db';

export async function GET() {
  try {
    const { organizationId } = await requireOrganizationMember();

    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { commerceMinutes: true }
    });

    const integrations = await prisma.omnichannelIntegration.findMany({
      where: { organizationId },
      select: { provider: true, isActive: true, status: true },
    });

    return NextResponse.json({
      integrations: integrations.map((integration) => ({
        provider: integration.provider,
        isActive: integration.isActive,
        status: integration.status,
        isConfigured: integration.status === 'ACTIVE' && integration.isActive,
      })),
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
