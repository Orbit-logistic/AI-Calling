import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireOrganizationMember, AuthorizationError } from '@/lib/authorization';

interface IntentRule {
  id: string;
  spokenPhrase: string;
  targetExtension: string;
  label: string;
}

function extractPublicNumbers(didsJson: unknown): string[] {
  if (!didsJson) return [];
  try {
    const list = Array.isArray(didsJson) ? didsJson : JSON.parse(String(didsJson));
    return Array.isArray(list) ? list.map((x) => String(x || '').trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export async function GET() {
  try {
    const { organizationId } = await requireOrganizationMember();

    const [
      org,
      trunks,
      aiNodesCount,
      extensions,
      flowRecord,
      pbxFeature,
      receptionistFeature,
      crmContactsCount,
      campaignsCount,
    ] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, name: true },
      }),
      // Strict white-label: only expose line active state, public DIDs, and concurrent channel capacity
      prisma.organizationSipTrunk.findMany({
        where: { organizationId, status: 'ACTIVE' },
        select: { id: true, didsJson: true, maxConcurrentCalls: true, status: true },
      }),
      prisma.organizationAiNode.count({ where: { organizationId } }),
      prisma.officeExtension.findMany({
        where: { organizationId },
        orderBy: { extensionNumber: 'asc' },
        select: {
          id: true,
          extensionNumber: true,
          label: true,
          department: true,
          status: true,
          ringStrategy: true,
          allowAiTransfer: true,
        },
      }),
      prisma.voiceCallFlow.findUnique({
        where: { organizationId },
        select: { isActive: true, updatedAt: true },
      }),
      prisma.featureConfiguration.findUnique({
        where: { organizationId_featureKey: { organizationId, featureKey: 'EXTENSIONS' } },
      }),
      prisma.featureConfiguration.findUnique({
        where: { organizationId_featureKey: { organizationId, featureKey: 'TRANSFERS' } },
      }),
      prisma.crmContact.count({ where: { organizationId } }),
      prisma.campaign.count({ where: { organizationId } }),
    ]);

    const assignedNumbers = Array.from(
      new Set(trunks.flatMap((t) => extractPublicNumbers(t.didsJson)))
    );
    const channelCapacity = trunks.reduce((acc, t) => acc + (t.maxConcurrentCalls || 0), 0);

    const savedCfg = (pbxFeature?.configData as {
      conversationalRoutingEnabled?: boolean;
      afterHoursToReceptionist?: boolean;
      recordCallsToCrm?: boolean;
      intentRules?: IntentRule[];
    }) || {};

    const defaultRules: IntentRule[] =
      savedCfg.intentRules && savedCfg.intentRules.length > 0
        ? savedCfg.intentRules
        : [
            {
              id: 'rule-1',
              spokenPhrase: 'Support, complaint, or helpdesk',
              targetExtension: extensions[0]?.extensionNumber || '101',
              label: extensions[0]?.label || 'Support Desk',
            },
            {
              id: 'rule-2',
              spokenPhrase: 'Billing, fee, or payment inquiry',
              targetExtension: extensions[1]?.extensionNumber || extensions[0]?.extensionNumber || '102',
              label: extensions[1]?.label || 'Billing Desk',
            },
          ];

    return NextResponse.json({
      organizationName: org?.name || 'Organization',
      readiness: {
        isLineActive: trunks.length > 0,
        activeLinesCount: trunks.length,
        channelCapacity,
        assignedNumbers,
        isAiReady: aiNodesCount > 0,
        flowActive: Boolean(flowRecord?.isActive),
        receptionistActive: receptionistFeature?.isEnabledByAdmin ?? true,
        extensionsCount: extensions.length,
        crmContactsCount,
        campaignsCount,
      },
      extensions,
      pbxSettings: {
        conversationalRoutingEnabled: savedCfg.conversationalRoutingEnabled ?? true,
        afterHoursToReceptionist: savedCfg.afterHoursToReceptionist ?? true,
        recordCallsToCrm: savedCfg.recordCallsToCrm ?? true,
        intentRules: defaultRules,
      },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('[GET /api/org/ai-pbx]', error);
    return NextResponse.json({ error: 'Failed to load AI PBX workspace' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const body = (await request.json()) as {
      conversationalRoutingEnabled?: boolean;
      afterHoursToReceptionist?: boolean;
      recordCallsToCrm?: boolean;
      intentRules?: IntentRule[];
    };

    const payload = {
      conversationalRoutingEnabled: body.conversationalRoutingEnabled ?? true,
      afterHoursToReceptionist: body.afterHoursToReceptionist ?? true,
      recordCallsToCrm: body.recordCallsToCrm ?? true,
      intentRules: Array.isArray(body.intentRules) ? body.intentRules : [],
    };

    const saved = await prisma.featureConfiguration.upsert({
      where: {
        organizationId_featureKey: {
          organizationId,
          featureKey: 'EXTENSIONS',
        },
      },
      update: {
        isEnabledByAdmin: true,
        configData: payload as object,
      },
      create: {
        organizationId,
        featureKey: 'EXTENSIONS',
        isEnabledByAdmin: true,
        isUnlockedByPayment: true,
        configData: payload as object,
      },
    });

    return NextResponse.json({ ok: true, pbxSettings: saved.configData });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('[POST /api/org/ai-pbx]', error);
    return NextResponse.json({ error: 'Failed to save AI PBX routing rules' }, { status: 500 });
  }
}
