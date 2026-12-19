import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { GATEWAY_TOKEN_HEADER, isTrustedGatewayRequest } from '@/lib/internal-gateway-auth';
import { initiateOutgoingNepalCall } from '@/lib/telephony/nepalDial';
import { runAutoDialCampaignCycle } from '@/lib/outreach/autoDialerService';

const RunAutoDialSchema = z.object({
  organizationId: z.string().trim().optional(),
  campaignId: z.string().trim().optional(),
  workerId: z.string().trim().max(80).optional(),
});

export async function POST(req: Request) {
  try {
    const gatewayHeader = req.headers.get(GATEWAY_TOKEN_HEADER);
    const trustedGateway =
      gatewayHeader !== null &&
      (await isTrustedGatewayRequest('/api/outreach/auto-dial/run', gatewayHeader));

    let sessionOrgId = '';
    if (!trustedGateway) {
      const auth = await requireOrganizationMember();
      sessionOrgId = auth.organizationId;
    }

    const body: unknown = await req.json().catch(() => ({}));
    const parsed = RunAutoDialSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid auto-dial request' }, { status: 400 });
    }

    const workerId = parsed.data.workerId || (trustedGateway ? 'pm2-sip-worker' : 'dashboard-manual');

    // Resolve target campaigns
    const targetOrgId = trustedGateway ? parsed.data.organizationId || undefined : sessionOrgId;
    const campaigns = await prisma.coldCampaign.findMany({
      where: {
        ...(targetOrgId ? { organizationId: targetOrgId } : {}),
        ...(parsed.data.campaignId ? { id: parsed.data.campaignId } : { status: 'active' }),
      },
      select: { id: true, organizationId: true },
      take: 20,
    });

    if (campaigns.length === 0) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        code: 'NO_ACTIVE_CAMPAIGNS',
        message: 'No matching active Cold Campaigns found.',
        results: [],
      });
    }

    const results = [];
    for (const c of campaigns) {
      const trunk = await prisma.organizationSipTrunk.findFirst({
        where: { organizationId: c.organizationId, status: 'ACTIVE' },
        select: { techPrefix: true },
      });

      const cycle = await runAutoDialCampaignCycle({
        organizationId: c.organizationId,
        campaignId: c.id,
        workerId,
        dispatchCall: async ({ contact, script }) => {
          await initiateOutgoingNepalCall({
            rawMobileNumber: contact.phone,
            organizationId: contact.organizationId,
            techPrefix: trunk?.techPrefix || '45454',
            script,
            campaignId: c.id,
            systemContext: `Outreach bucket: ${contact.dateBucket} | Category: ${contact.category} | Caller consent: granted`,
          });
        },
      });
      results.push({ campaignId: c.id, organizationId: c.organizationId, ...cycle });
    }

    return NextResponse.json({ ok: true, results });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Auto-dial run failed' },
      { status: 500 }
    );
  }
}
