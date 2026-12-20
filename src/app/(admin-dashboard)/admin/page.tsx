export const dynamic = 'force-dynamic';
import Link from 'next/link';
import { requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { Building2, Activity, Wallet, PhoneCall, Cpu, Network, ShieldCheck } from 'lucide-react';
import {
  AdminDigitalCostMeter,
  AdminOrgConsumptionAccordion,
  UsageMeterProvider,
} from '@/components/admin/AdminDigitalCostMeter';
import { AdminDashboardHub, type AdminDashboardHubData } from '@/components/admin/AdminDashboardHub';
import { isRealtimeCategory, isTaskAiCategory } from '@/lib/ai/voice-engine';

export default async function SuperAdminOverview() {
  await requireSuperAdmin();

  const [
    organizations,
    pkgAssignments,
    billingConfig,
    aiEngines,
    sipTrunks,
    pendingRegistrations,
    approvedAwaitingCount,
    totalUsers,
    omnichannelIntegrations,
    omnichannelConversationsCount,
    packages,
    conciergeKnowledge,
    orgKbCount,
    recentEnquiries,
    openEnquiriesCount,
    totalEnquiriesCount,
    recentCalls,
    totalCallsCount,
    activeCallsCount,
    campaigns,
    totalWebhooksCount,
    failedWebhooksCount,
    recentAuditLogs,
    totalAuditLogsCount,
    enabledFeaturesCount,
  ] = await Promise.all([
    prisma.organization.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        industryType: true,
        isActive: true,
        organizationBalance: { select: { remainingMinutes: true } },
        AiNodes: { select: { nodeType: true, nodeName: true, modelId: true } },
        _count: { select: { SipTrunks: true, calls: true } },
      },
    }),
    prisma.packageAssignment.findMany({
      orderBy: { purchasedAt: 'desc' },
      include: {
        organization: { select: { name: true } },
        package: { select: { name: true } },
      },
    }),
    prisma.billingConfig.findFirst(),
    prisma.aIEngineConfig.findMany({
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        category: true,
        providerName: true,
        baseUrl: true,
        modelId: true,
        voiceId: true,
        status: true,
        isDefault: true,
      },
    }),
    prisma.organizationSipTrunk.findMany({
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        providerLabel: true,
        host: true,
        botProvider: true,
        status: true,
        techPrefix: true,
        organization: { select: { name: true } },
      },
    }),
    prisma.pendingRegistration
      .findMany({
        where: { status: 'PENDING', organizationId: null },
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          companyName: true,
          pbxProfile: true,
          createdAt: true,
        },
      })
      .catch(() => []),
    prisma.pendingRegistration
      .count({ where: { status: 'APPROVED', organizationId: null } })
      .catch(() => 0),
    prisma.user.count(),
    prisma.omnichannelIntegration
      .findMany({
        orderBy: { updatedAt: 'desc' },
        take: 15,
        select: {
          id: true,
          provider: true,
          status: true,
          isActive: true,
          organization: { select: { name: true } },
        },
      })
      .catch(() => []),
    prisma.omnichannelConversation.count().catch(() => 0),
    prisma.package.findMany({ orderBy: { createdAt: 'desc' } }).catch(() => []),
    prisma.conciergeKnowledgeEntry
      .findMany({
        orderBy: { updatedAt: 'desc' },
        take: 10,
        select: { id: true, title: true, sourceType: true, isActive: true, updatedAt: true },
      })
      .catch(() => []),
    prisma.knowledgeBase.count().catch(() => 0),
    prisma.conciergeEnquiry
      .findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: {
          id: true,
          channel: true,
          visitorName: true,
          visitorContact: true,
          question: true,
          status: true,
          engineUsed: true,
          createdAt: true,
        },
      })
      .catch(() => []),
    prisma.conciergeEnquiry.count({ where: { status: 'NEW' } }).catch(() => 0),
    prisma.conciergeEnquiry.count().catch(() => 0),
    prisma.call
      .findMany({
        orderBy: { createdAt: 'desc' },
        take: 12,
        select: {
          id: true,
          direction: true,
          fromNumber: true,
          toNumber: true,
          status: true,
          durationSeconds: true,
          summaryText: true,
          createdAt: true,
          organization: { select: { name: true } },
        },
      })
      .catch(() => []),
    prisma.call.count().catch(() => 0),
    prisma.call
      .count({ where: { status: { in: ['INITIATED', 'RINGING', 'ANSWERED'] } } })
      .catch(() => 0),
    prisma.campaign
      .findMany({
        orderBy: { updatedAt: 'desc' },
        take: 10,
        select: {
          id: true,
          name: true,
          type: true,
          status: true,
          totalContacts: true,
          processedCount: true,
          successCount: true,
          organization: { select: { name: true } },
        },
      })
      .catch(() => []),
    prisma.webhookEvent.count().catch(() => 0),
    prisma.webhookEvent.count({ where: { status: 'FAILED' } }).catch(() => 0),
    prisma.auditLog
      .findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          action: true,
          organizationId: true,
          adjustment: true,
          newBalance: true,
          reason: true,
          createdAt: true,
        },
      })
      .catch(() => []),
    prisma.auditLog.count().catch(() => 0),
    prisma.featureConfiguration
      .count({ where: { isEnabledByAdmin: true } })
      .catch(() => 0),
  ]);

  const orgCount = organizations.length;
  const activeOrgCount = organizations.filter((o) => o.isActive).length;
  const orgNameById = new Map(organizations.map((o) => [o.id, o.name]));

  const totalPurchased = pkgAssignments.reduce((acc, curr) => acc + curr.purchasedMinutes, 0);
  const totalUsed = pkgAssignments.reduce((acc, curr) => acc + curr.usedMinutes, 0);
  const totalRevenue = pkgAssignments.reduce((acc, curr) => acc + curr.packagePrice, 0);

  const activeAiNodes = aiEngines.filter((e) => e.status === 'ACTIVE');
  const aiEngineCount = activeAiNodes.length;
  const realtimeEngineCount = activeAiNodes.filter((e) => isRealtimeCategory(e.category)).length;
  const taskAiEngineCount = activeAiNodes.filter((e) => isTaskAiCategory(e.category)).length;
  const activeTrunkCount = sipTrunks.filter((t) => t.status === 'ACTIVE').length;
  const activeOmnichannelCount = omnichannelIntegrations.filter((i) => i.isActive).length;
  const runningCampaignsCount = campaigns.filter((c) => c.status === 'RUNNING').length;

  const hubData: AdminDashboardHubData = {
    counts: {
      pendingUsers: pendingRegistrations.length,
      approvedAwaitingActivation: approvedAwaitingCount,
      totalUsers,
      organizations: orgCount,
      activeOrganizations: activeOrgCount,
      aiEnginesTotal: aiEngineCount,
      realtimeEngines: realtimeEngineCount,
      taskAiEngines: taskAiEngineCount,
      sipTrunks: activeTrunkCount,
      omnichannelActive: activeOmnichannelCount,
      omnichannelConversations: omnichannelConversationsCount,
      packagesCount: packages.length,
      packageAssignmentsCount: pkgAssignments.length,
      conciergeKbCount: conciergeKnowledge.length,
      orgKbCount,
      openEnquiries: openEnquiriesCount,
      totalEnquiries: totalEnquiriesCount,
      totalCalls: totalCallsCount,
      activeCalls: activeCallsCount,
      runningCampaigns: runningCampaignsCount,
      totalCampaigns: campaigns.length,
      failedWebhooks: failedWebhooksCount,
      totalWebhooks: totalWebhooksCount,
      auditLogsCount: totalAuditLogsCount,
      enabledFeaturesCount,
    },
    organizations: organizations.slice(0, 15).map((o) => ({
      id: o.id,
      name: o.name,
      industryType: o.industryType,
      isActive: o.isActive,
      remainingMinutes: o.organizationBalance?.remainingMinutes ?? 0,
      aiNodes: o.AiNodes,
      trunksCount: o._count.SipTrunks,
      callsCount: o._count.calls,
    })),
    pendingRegistrations: pendingRegistrations.map((u) => ({
      ...u,
      createdAt: u.createdAt.toISOString(),
    })),
    recentEnquiries: recentEnquiries.map((q) => ({
      ...q,
      createdAt: q.createdAt.toISOString(),
    })),
    aiEngines,
    sipTrunks: sipTrunks.map((t) => ({
      id: t.id,
      providerLabel: t.providerLabel,
      host: t.host,
      botProvider: t.botProvider,
      status: t.status,
      techPrefix: t.techPrefix,
      organizationName: t.organization.name,
    })),
    recentCalls: recentCalls.map((c) => ({
      id: c.id,
      organizationName: c.organization.name,
      direction: c.direction,
      fromNumber: c.fromNumber,
      toNumber: c.toNumber,
      status: c.status,
      durationSeconds: c.durationSeconds,
      summaryText: c.summaryText,
      createdAt: c.createdAt.toISOString(),
    })),
    omnichannelIntegrations: omnichannelIntegrations.map((i) => ({
      id: i.id,
      organizationName: i.organization.name,
      provider: i.provider,
      status: i.status,
      isActive: i.isActive,
    })),
    campaigns: campaigns.map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      status: c.status,
      totalContacts: c.totalContacts,
      processedCount: c.processedCount,
      successCount: c.successCount,
      organizationName: c.organization.name,
    })),
    packages: packages.map((p) => ({
      id: p.id,
      name: p.name,
      minutes: p.minutes,
      ratePerMinute: p.ratePerMinute,
      calculatedPrice: p.calculatedPrice,
      isActive: p.isActive,
    })),
    recentAssignments: pkgAssignments.slice(0, 10).map((a) => ({
      id: a.id,
      organizationName: a.organization.name,
      packageName: a.package?.name || 'Custom Package',
      purchasedMinutes: a.purchasedMinutes,
      usedMinutes: a.usedMinutes,
      packagePrice: a.packagePrice,
      status: a.status,
      purchasedAt: a.purchasedAt.toISOString(),
    })),
    conciergeKnowledge: conciergeKnowledge.map((k) => ({
      ...k,
      updatedAt: k.updatedAt.toISOString(),
    })),
    recentAuditLogs: recentAuditLogs.map((l) => ({
      id: l.id,
      action: l.action,
      organizationName: orgNameById.get(l.organizationId) || l.organizationId,
      adjustment: l.adjustment,
      newBalance: l.newBalance,
      reason: l.reason,
      createdAt: l.createdAt.toISOString(),
    })),
  };

  return (
    <UsageMeterProvider>
      <div className="h-full flex flex-col gap-6 pb-10">
      {/* Header */}
      <div className="glass-frosted-card rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-700/12 border border-purple-700/20 text-[11px] font-bold uppercase tracking-wider text-purple-900 mb-2">
            Super Admin Command
          </span>
          <h1 className="text-3xl font-black text-[#1e1b4b] flex items-center gap-2.5 tracking-tight">
            <Activity className="w-7 h-7 text-purple-700" /> Platform Overview
          </h1>
          <p className="text-sm font-medium text-purple-950/65 mt-1">
            Unified Super Admin control center for AI engines, SIP trunks, tenants, approvals, calls, omnichannel &amp; billing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
          <Link
            href="/admin/ai-engines"
            className="px-3.5 py-2 rounded-2xl bg-white/70 hover:bg-white border border-white/90 text-purple-900 transition-colors"
          >
            {aiEngineCount} Active AI Nodes ({realtimeEngineCount} Voice · {taskAiEngineCount} Task)
          </Link>
          <Link
            href="/admin/telephony"
            className="px-3.5 py-2 rounded-2xl bg-white/70 hover:bg-white border border-white/90 text-purple-900 transition-colors"
          >
            {activeTrunkCount} Active SIP Trunks
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        <Link href="/admin/organizations" className="glass-frosted-card rounded-3xl p-6 hover:border-purple-500/40 transition-all">
          <div className="flex items-center gap-3 mb-3">
            <span className="w-9 h-9 rounded-2xl bg-purple-700/12 border border-purple-400/25 flex items-center justify-center text-purple-800">
              <Building2 className="w-4 h-4" />
            </span>
            <h3 className="text-xs font-extrabold text-purple-950/65 uppercase tracking-wider">
              Organizations
            </h3>
          </div>
          <div className="text-3xl font-black text-[#1e1b4b]">
            {orgCount}{' '}
            <span className="text-sm text-purple-700 font-bold">({activeOrgCount} Active)</span>
          </div>
        </Link>

        <Link href="/admin/billing" className="glass-frosted-card rounded-3xl p-6 hover:border-purple-500/40 transition-all">
          <div className="flex items-center gap-3 mb-3">
            <span className="w-9 h-9 rounded-2xl bg-purple-700/12 border border-purple-400/25 flex items-center justify-center text-purple-800">
              <Wallet className="w-4 h-4" />
            </span>
            <h3 className="text-xs font-extrabold text-purple-950/65 uppercase tracking-wider">
              Total Revenue
            </h3>
          </div>
          <div className="text-3xl font-black text-[#1e1b4b]">
            Rs. {totalRevenue.toLocaleString()}
          </div>
        </Link>

        <Link href="/admin/analytics/usage" className="glass-frosted-card rounded-3xl p-6 hover:border-purple-500/40 transition-all">
          <div className="flex items-center gap-3 mb-3">
            <span className="w-9 h-9 rounded-2xl bg-purple-700/12 border border-purple-400/25 flex items-center justify-center text-purple-800">
              <PhoneCall className="w-4 h-4" />
            </span>
            <h3 className="text-xs font-extrabold text-purple-950/65 uppercase tracking-wider">
              Total Minutes
            </h3>
          </div>
          <div className="text-3xl font-black text-[#1e1b4b]">{totalPurchased.toLocaleString()}</div>
          <div className="text-xs font-semibold text-purple-950/65 mt-1">
            {totalUsed.toLocaleString()} min used across network
          </div>
        </Link>

        <Link href="/admin/billing" className="glass-frosted-card rounded-3xl p-6 hover:border-purple-500/40 transition-all">
          <div className="flex items-center gap-3 mb-3">
            <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-orange-500/15 to-rose-500/20 border border-rose-400/35 flex items-center justify-center text-rose-700">
              <Activity className="w-4 h-4" />
            </span>
            <h3 className="text-xs font-extrabold text-purple-950/65 uppercase tracking-wider">
              Rate Card
            </h3>
          </div>
          <div className="text-3xl font-black text-[#1e1b4b]">
            Rs. {billingConfig?.customerPricePerMinute || 8}
            <span className="text-sm text-purple-950/60 font-semibold">/min</span>
          </div>
        </Link>
      </div>

      {/* Live API Cost & Minute Digital Meter (Organization-Wise table moved to bottom collapsible panel) */}
      <AdminDigitalCostMeter showOrgTable={false} />

      {/* Unified Admin Modules & Live Operations */}
      <AdminDashboardHub data={hubData} />

      {/* Global Infrastructure Health */}
      <h2 className="text-xl font-black text-[#1e1b4b] mt-2">Global Infrastructure Health</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="glass-frosted-card rounded-3xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 bg-purple-700/12 border border-purple-400/25 rounded-2xl flex items-center justify-center">
              <Cpu className="w-6 h-6 text-purple-800" />
            </div>
            <div>
              <div className="font-bold text-[#1e1b4b] text-lg">Voice &amp; Task AI Gateway</div>
              <div className="text-xs text-purple-700 font-bold flex items-center gap-1.5 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-purple-700 animate-pulse" /> Active
              </div>
            </div>
          </div>
          <div className="space-y-2 text-xs font-mono bg-white/60 p-3.5 rounded-2xl border border-white/80 text-purple-950/75">
            <div className="flex justify-between">
              <span>Voice / Task Nodes:</span>
              <span className="font-bold text-[#1e1b4b]">{realtimeEngineCount} Voice · {taskAiEngineCount} Task AI</span>
            </div>
            <div className="flex justify-between">
              <span>Total Active Nodes:</span>
              <span className="font-bold text-[#1e1b4b]">{aiEngineCount} Catalog</span>
            </div>
          </div>
        </div>

        <div className="glass-frosted-card rounded-3xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 bg-violet-700/12 border border-violet-400/25 rounded-2xl flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-violet-800" />
            </div>
            <div>
              <div className="font-bold text-[#1e1b4b] text-lg">Knowledge &amp; Webhooks</div>
              <div className="text-xs text-purple-700 font-bold flex items-center gap-1.5 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-purple-700 animate-pulse" /> Active
              </div>
            </div>
          </div>
          <div className="space-y-2 text-xs font-mono bg-white/60 p-3.5 rounded-2xl border border-white/80 text-purple-950/75">
            <div className="flex justify-between">
              <span>KB Documents:</span>
              <span className="font-bold text-[#1e1b4b]">{conciergeKnowledge.length} Global · {orgKbCount} Org</span>
            </div>
            <div className="flex justify-between">
              <span>Webhook Errors:</span>
              <span className="font-bold text-[#1e1b4b]">{failedWebhooksCount} / {totalWebhooksCount}</span>
            </div>
          </div>
        </div>

        <div className="glass-frosted-card rounded-3xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 bg-sky-500/15 border border-sky-400/30 rounded-2xl flex items-center justify-center">
              <Network className="w-6 h-6 text-sky-700" />
            </div>
            <div>
              <div className="font-bold text-[#1e1b4b] text-lg">SIP &amp; Voice Synthesis</div>
              <div className="text-xs text-purple-700 font-bold flex items-center gap-1.5 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-purple-700 animate-pulse" /> Active
              </div>
            </div>
          </div>
          <div className="space-y-2 text-xs font-mono bg-white/60 p-3.5 rounded-2xl border border-white/80 text-purple-950/75">
            <div className="flex justify-between">
              <span>SIP Gateway Port:</span>
              <span className="font-bold text-[#1e1b4b]">UDP 5060</span>
            </div>
            <div className="flex justify-between">
              <span>Active Trunks:</span>
              <span className="font-bold text-[#1e1b4b]">{activeTrunkCount} Provisioned</span>
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible & Scrollable Organization-Wise Consumption Table at the very bottom */}
      <AdminOrgConsumptionAccordion />
      </div>
    </UsageMeterProvider>
  );
}
