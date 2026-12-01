import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireOrganizationMember, AuthorizationError } from '@/lib/authorization';
import { getOrganizationEntitlements } from '@/lib/billing/entitlements';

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

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const [
      trunks,
      recentCalls,
      org,
      balance,
      totalCalls,
      completedCalls,
      missedCalls,
      weeklyCalls,
      aiNodesCount,
      flowRecord,
      campaignsCount,
      coldCallLeadsCount,
      crmContactsCount,
      openTicketsCount,
      extensionsCount,
      omnichannelCount,
      featureConfigs,
    ] = await Promise.all([
      prisma.organizationSipTrunk.findMany({
        where: { organizationId, status: 'ACTIVE' },
        select: {
          id: true,
          didsJson: true,
          maxConcurrentCalls: true,
          status: true,
        },
      }),
      prisma.call.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: {
          id: true,
          direction: true,
          durationSeconds: true,
          status: true,
          fromNumber: true,
          toNumber: true,
          summaryText: true,
          createdAt: true,
        },
      }),
      prisma.organization.findUnique({
        where: { id: organizationId },
        select: { name: true, createdAt: true },
      }),
      prisma.organizationBalance.findUnique({
        where: { organizationId },
        select: { remainingMinutes: true },
      }),
      prisma.call.count({ where: { organizationId } }),
      prisma.call.count({
        where: { organizationId, status: { in: ['COMPLETED', 'ANSWERED'] } },
      }),
      prisma.call.count({
        where: { organizationId, status: { in: ['FAILED', 'NO_ANSWER', 'BUSY', 'CANCELLED'] } },
      }),
      prisma.call.findMany({
        where: { organizationId, createdAt: { gte: sevenDaysAgo } },
        select: { createdAt: true, status: true, durationSeconds: true },
      }),
      prisma.organizationAiNode.count({ where: { organizationId } }),
      prisma.voiceCallFlow.findUnique({
        where: { organizationId },
        select: { isActive: true, updatedAt: true },
      }),
      prisma.campaign.count({ where: { organizationId } }),
      prisma.coldCallLead.count({ where: { organizationId, status: 'PENDING' } }),
      prisma.crmContact.count({ where: { organizationId } }),
      prisma.crmTicket.count({ where: { organizationId, status: 'OPEN' } }),
      prisma.officeExtension.count({ where: { organizationId } }),
      prisma.omnichannelIntegration.count({ where: { organizationId, isActive: true } }),
      prisma.featureConfiguration.findMany({
        where: {
          organizationId,
          featureKey: { in: ['TRANSFERS', 'CLICK_TO_CALL', 'EXTENSIONS'] },
        },
        select: { featureKey: true, isEnabledByAdmin: true },
      }),
    ]);

    const dayMap = new Map<string, { label: string; total: number; completed: number; missed: number }>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(sevenDaysAgo);
      d.setDate(sevenDaysAgo.getDate() + i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      dayMap.set(key, { label, total: 0, completed: 0, missed: 0 });
    }
    for (const c of weeklyCalls) {
      const key = new Date(c.createdAt).toISOString().slice(0, 10);
      const bucket = dayMap.get(key);
      if (!bucket) continue;
      bucket.total += 1;
      if (c.status === 'COMPLETED' || c.status === 'ANSWERED') {
        bucket.completed += 1;
      } else if (['FAILED', 'NO_ANSWER', 'BUSY', 'CANCELLED'].includes(c.status)) {
        bucket.missed += 1;
      }
    }

    const assignedNumbers = Array.from(
      new Set(trunks.flatMap((t) => extractPublicNumbers(t.didsJson)))
    );
    const channelCapacity = trunks.reduce((acc, t) => acc + (t.maxConcurrentCalls || 0), 0);

    const recCfg = featureConfigs.find((f) => f.featureKey === 'TRANSFERS');
    const chatCfg = featureConfigs.find((f) => f.featureKey === 'CLICK_TO_CALL');
    const entitlements = await getOrganizationEntitlements(organizationId);

    return NextResponse.json({
      org,
      remainingMinutes: balance?.remainingMinutes ?? 0,
      entitlements,
      voiceService: {
        isLineActive: trunks.length > 0,
        activeLinesCount: trunks.length,
        isAiReady: aiNodesCount > 0,
        hasSavedFlow: Boolean(flowRecord?.isActive),
        assignedNumbers,
        channelCapacity,
      },
      modules: {
        campaignsCount,
        coldCallLeadsCount,
        crmContactsCount,
        openTicketsCount,
        extensionsCount,
        hasSavedFlow: Boolean(flowRecord?.isActive),
        omnichannelCount,
        receptionistActive: recCfg ? recCfg.isEnabledByAdmin : true,
        webChatbotActive: chatCfg ? chatCfg.isEnabledByAdmin : true,
        pbxLinesCount: trunks.length,
        pbxChannels: channelCapacity,
      },
      stats: {
        totalCalls,
        completedCalls,
        missedCalls,
        successRate: totalCalls > 0 ? Math.round((completedCalls / totalCalls) * 1000) / 10 : 0,
        dailyTrend: Array.from(dayMap.values()),
      },
      recentCalls,
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to load dashboard';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
