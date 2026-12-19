import { NextResponse } from 'next/server';
import { AuthorizationError, requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import {
  ensureNexusOfficialOrg,
  NEXUS_OFFICIAL_ORG_ID,
} from '@/lib/ai/omnichannel-ai-reply';

export async function GET() {
  try {
    await requireSuperAdmin();
    await ensureNexusOfficialOrg();

    const integrations = await prisma.omnichannelIntegration.findMany({
      where: { organizationId: NEXUS_OFFICIAL_ORG_ID },
      select: {
        provider: true,
        status: true,
        isActive: true,
        credentials: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({
      organizationId: NEXUS_OFFICIAL_ORG_ID,
      integrations: integrations.map((row) => ({
        provider: row.provider,
        status: row.status,
        isActive: row.isActive,
        isConfigured: Boolean((row.credentials as { encrypted?: string } | null)?.encrypted),
        updatedAt: row.updatedAt,
      })),
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Nexus Omnichannel Status Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
