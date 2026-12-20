'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  Cpu,
  CreditCard,
  FileText,
  Layers,
  MessageSquare,
  Network,
  Package,
  Phone,
  Radio,
  Settings2,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';

export interface AdminDashboardHubData {
  counts: {
    pendingUsers: number;
    approvedAwaitingActivation: number;
    totalUsers: number;
    organizations: number;
    activeOrganizations: number;
    aiEnginesTotal: number;
    realtimeEngines: number;
    taskAiEngines: number;
    sipTrunks: number;
    omnichannelActive: number;
    omnichannelConversations: number;
    packagesCount: number;
    packageAssignmentsCount: number;
    conciergeKbCount: number;
    orgKbCount: number;
    openEnquiries: number;
    totalEnquiries: number;
    totalCalls: number;
    activeCalls: number;
    runningCampaigns: number;
    totalCampaigns: number;
    failedWebhooks: number;
    totalWebhooks: number;
    auditLogsCount: number;
    enabledFeaturesCount: number;
  };
  organizations: Array<{
    id: string;
    name: string;
    industryType: string;
    isActive: boolean;
    remainingMinutes: number;
    aiNodes: Array<{ nodeType: string; nodeName: string; modelId: string | null }>;
    trunksCount: number;
    callsCount: number;
  }>;
  pendingRegistrations: Array<{
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    companyName: string;
    pbxProfile: string;
    createdAt: string;
  }>;
  recentEnquiries: Array<{
    id: string;
    channel: string;
    visitorName: string | null;
    visitorContact: string | null;
    question: string;
    status: string;
    engineUsed: string | null;
    createdAt: string;
  }>;
  aiEngines: Array<{
    id: string;
    category: string;
    providerName: string;
    baseUrl: string;
    modelId: string;
    voiceId: string | null;
    status: string;
    isDefault: boolean;
  }>;
  sipTrunks: Array<{
    id: string;
    providerLabel: string;
    host: string;
    botProvider: string | null;
    status: string;
    techPrefix: string | null;
    organizationName: string;
  }>;
  recentCalls: Array<{
    id: string;
    organizationName: string;
    direction: string;
    fromNumber: string | null;
    toNumber: string | null;
    status: string;
    durationSeconds: number;
    summaryText: string | null;
    createdAt: string;
  }>;
  omnichannelIntegrations: Array<{
    id: string;
    organizationName: string;
    provider: string;
    status: string;
    isActive: boolean;
  }>;
  campaigns: Array<{
    id: string;
    name: string;
    type: string;
    status: string;
    totalContacts: number;
    processedCount: number;
    successCount: number;
    organizationName: string;
  }>;
  packages: Array<{
    id: string;
    name: string;
    minutes: number;
    ratePerMinute: number;
    calculatedPrice: number;
    isActive: boolean;
  }>;
  recentAssignments: Array<{
    id: string;
    organizationName: string;
    packageName: string;
    purchasedMinutes: number;
    usedMinutes: number;
    packagePrice: number;
    status: string;
    purchasedAt: string;
  }>;
  conciergeKnowledge: Array<{
    id: string;
    title: string;
    sourceType: string;
    isActive: boolean;
    updatedAt: string;
  }>;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    organizationName: string;
    adjustment: number;
    newBalance: number;
    reason: string;
    createdAt: string;
  }>;
}

type HubTab = 'all' | 'ai-telephony' | 'operations' | 'billing-logs';

function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function statusPillClass(status: string): string {
  const s = status.toUpperCase();
  if (['ACTIVE', 'COMPLETED', 'ONLINE', 'RUNNING', 'APPROVED', 'RESOLVED'].includes(s)) {
    return 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30';
  }
  if (['NEW', 'PENDING', 'INITIATED', 'RINGING', 'ANSWERED'].includes(s)) {
    return 'bg-amber-500/15 text-amber-800 border-amber-500/30';
  }
  if (['FAILED', 'INACTIVE', 'EXPIRED'].includes(s)) {
    return 'bg-rose-500/15 text-rose-700 border-rose-500/30';
  }
  return 'bg-purple-500/12 text-purple-800 border-purple-400/30';
}

export function AdminDashboardHub({ data }: { data: AdminDashboardHubData }) {
  const [activeTab, setActiveTab] = useState<HubTab>('all');
  const { counts } = data;

  const allModules = [
    {
      href: '/admin/new-users',
      title: 'New Users & Approvals',
      desc: 'Pending signups, SMTP activation & active users',
      stat: `${counts.pendingUsers} Pending · ${counts.totalUsers} Users`,
      alert: counts.pendingUsers > 0,
      icon: Users,
    },
    {
      href: '/admin/organizations',
      title: 'Organizations & Tenants',
      desc: 'Tenant workspaces, balances, widget & access',
      stat: `${counts.activeOrganizations}/${counts.organizations} Active`,
      icon: Building2,
    },
    {
      href: '/admin/ai-engines',
      title: 'AI Engines (Voice & Task AI)',
      desc: 'Nexus engine (Voice) + Task AI (FreeAI, GPT, Claude, Grok)',
      stat: `${counts.realtimeEngines} Voice · ${counts.taskAiEngines} Task AI`,
      icon: Cpu,
    },
    {
      href: '/admin/telephony',
      title: 'Telephony & SIP Trunks',
      desc: 'SIP registers, RTP ranges, tech prefix & routing',
      stat: `${counts.sipTrunks} Active Trunks`,
      icon: Settings2,
    },
    {
      href: '/admin/omnichannel',
      title: 'Omnichannel Integrations',
      desc: 'WhatsApp, Messenger, Instagram, Telegram & TikTok',
      stat: `${counts.omnichannelActive} Active · ${counts.omnichannelConversations} Chats`,
      icon: Layers,
    },
    {
      href: '/admin/ai-agent',
      title: 'AI Agent & Client Enquiries',
      desc: 'Public AI Concierge & live visitor enquiries',
      stat: `${counts.openEnquiries} New · ${counts.totalEnquiries} Total`,
      alert: counts.openEnquiries > 0,
      icon: Bot,
    },
    {
      href: '/admin/knowledge-base',
      title: 'Global Knowledge Base',
      desc: 'Concierge docs, URLs & org KB entries',
      stat: `${counts.conciergeKbCount} Global · ${counts.orgKbCount} Org Docs`,
      icon: BookOpen,
    },
    {
      href: '/admin/services-master',
      title: 'Services Master Center',
      desc: 'Capabilities, feature unlocks & tenant modules',
      stat: `${counts.enabledFeaturesCount} Unlocked Features`,
      icon: Sparkles,
    },
    {
      href: '/admin/billing',
      title: 'Billing & Rate Config',
      desc: 'Rate cards, revenue & package assignments',
      stat: `${counts.packageAssignmentsCount} Assignments`,
      icon: CreditCard,
    },
    {
      href: '/admin/packages',
      title: 'Package Management',
      desc: 'Create & sync Nexus voice minute packages',
      stat: `${counts.packagesCount} Packages`,
      icon: Package,
    },
    {
      href: '/admin/packages/assign',
      title: 'Assign Package to Client',
      desc: 'Provision minute bundles directly to tenants',
      stat: 'Quick Provision',
      icon: Radio,
    },
    {
      href: '/admin/monitoring',
      title: '360° Live Monitoring',
      desc: 'Active calls, campaigns, IVR tree & webhook health',
      stat: `${counts.activeCalls} Live · ${counts.runningCampaigns} Campaigns`,
      icon: Activity,
    },
    {
      href: '/admin/call-logs',
      title: 'Global Call Logs',
      desc: 'Full call records & live SIP gateway stream',
      stat: `${counts.totalCalls.toLocaleString()} Total Calls`,
      icon: Phone,
    },
    {
      href: '/admin/call-summary',
      title: 'Call Summaries',
      desc: 'AI call transcripts, outcomes & sentiment',
      stat: 'Transcripts & Notes',
      icon: FileText,
    },
    {
      href: '/admin/analytics/usage',
      title: 'Usage Analytics',
      desc: 'Per-tenant minutes, spend & volume trends',
      stat: 'Network Metrics',
      icon: BarChart3,
    },
    {
      href: '/admin/audit-logs',
      title: 'System Audit Logs',
      desc: 'Balance adjustments & admin actions history',
      stat: `${counts.auditLogsCount} Audit Events`,
      icon: ShieldAlert,
    },
  ];

  const tabs: Array<{ id: HubTab; label: string }> = [
    { id: 'all', label: 'All Admin Modules & Live Queue' },
    { id: 'ai-telephony', label: 'AI Engines, SIP & Orgs' },
    { id: 'operations', label: 'Calls, Omnichannel & Campaigns' },
    { id: 'billing-logs', label: 'Packages, Knowledge & Audit Logs' },
  ];

  return (
    <div className="space-y-6">
      {/* Operational Pulse Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/admin/new-users"
          className="glass-frosted-card rounded-2xl p-4 hover:border-purple-500/50 transition-all flex items-center justify-between"
        >
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-purple-950/60">
              Pending Approvals
            </div>
            <div className="text-2xl font-black text-[#1e1b4b] mt-0.5">{counts.pendingUsers}</div>
            <div className="text-[11px] font-semibold text-purple-800/70">
              {counts.approvedAwaitingActivation} awaiting activation · {counts.totalUsers} users
            </div>
          </div>
          <Users className="w-6 h-6 text-purple-700 shrink-0" />
        </Link>

        <Link
          href="/admin/ai-agent"
          className="glass-frosted-card rounded-2xl p-4 hover:border-purple-500/50 transition-all flex items-center justify-between"
        >
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-purple-950/60">
              AI Enquiries
            </div>
            <div className="text-2xl font-black text-[#1e1b4b] mt-0.5">{counts.openEnquiries}</div>
            <div className="text-[11px] font-semibold text-purple-800/70">
              {counts.totalEnquiries} total visitor enquiries
            </div>
          </div>
          <MessageSquare className="w-6 h-6 text-indigo-700 shrink-0" />
        </Link>

        <Link
          href="/admin/omnichannel"
          className="glass-frosted-card rounded-2xl p-4 hover:border-purple-500/50 transition-all flex items-center justify-between"
        >
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-purple-950/60">
              Omnichannel &amp; Campaigns
            </div>
            <div className="text-2xl font-black text-[#1e1b4b] mt-0.5">
              {counts.omnichannelActive} <span className="text-sm font-bold text-purple-700">/ {counts.runningCampaigns} Live</span>
            </div>
            <div className="text-[11px] font-semibold text-purple-800/70">
              {counts.omnichannelConversations} social threads · {counts.totalCampaigns} campaigns
            </div>
          </div>
          <Layers className="w-6 h-6 text-violet-700 shrink-0" />
        </Link>

        <Link
          href="/admin/monitoring"
          className="glass-frosted-card rounded-2xl p-4 hover:border-purple-500/50 transition-all flex items-center justify-between"
        >
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-purple-950/60">
              360° Calls &amp; Webhooks
            </div>
            <div className="text-2xl font-black text-[#1e1b4b] mt-0.5">
              {counts.totalCalls.toLocaleString()}
            </div>
            <div className="text-[11px] font-semibold text-purple-800/70">
              {counts.activeCalls} active · {counts.failedWebhooks}/{counts.totalWebhooks} webhook errors
            </div>
          </div>
          <Network className="w-6 h-6 text-sky-700 shrink-0" />
        </Link>
      </div>

      {/* Unified Command Center Tabs */}
      <div className="glass-frosted-card rounded-3xl p-5 md:p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-purple-900/10 pb-4">
          <div>
            <h2 className="text-xl font-black text-[#1e1b4b]">Admin Unified Control Center</h2>
            <p className="text-xs font-medium text-purple-950/65 mt-0.5">
              All admin modules, live tenant status, approvals, enquiries, calls, packages &amp; audit logs in one place.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  activeTab === tab.id
                    ? 'bg-purple-700 text-white shadow-sm'
                    : 'bg-white/70 text-purple-950/75 hover:bg-white border border-purple-900/10'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* TAB 1: All Modules Directory + Pending Approvals & Enquiries */}
        {activeTab === 'all' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {allModules.map((mod) => {
                const Icon = mod.icon;
                return (
                  <Link
                    key={mod.href}
                    href={mod.href}
                    className="group rounded-2xl bg-white/65 hover:bg-white border border-white/90 hover:border-purple-400/50 p-4 transition-all flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="w-9 h-9 rounded-xl bg-purple-700/10 text-purple-800 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </span>
                      <ArrowUpRight className="w-4 h-4 text-purple-400 group-hover:text-purple-700 transition-colors" />
                    </div>
                    <div>
                      <div className="font-bold text-sm text-[#1e1b4b]">{mod.title}</div>
                      <div className="text-[11px] text-purple-950/60 mt-0.5 line-clamp-2">{mod.desc}</div>
                    </div>
                    <div
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-lg w-fit border ${
                        mod.alert
                          ? 'bg-amber-500/15 text-amber-800 border-amber-500/30'
                          : 'bg-purple-500/10 text-purple-800 border-purple-300/40'
                      }`}
                    >
                      {mod.stat}
                    </div>
                  </Link>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Pending User Approvals */}
              <div className="rounded-2xl bg-white/70 border border-white/90 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-sm text-[#1e1b4b] flex items-center gap-2">
                    <Users className="w-4 h-4 text-purple-700" /> Pending User Approvals
                  </h3>
                  <Link href="/admin/new-users" className="text-xs font-bold text-purple-700 hover:underline">
                    Manage all →
                  </Link>
                </div>
                {data.pendingRegistrations.length === 0 ? (
                  <p className="text-xs text-purple-950/55 py-4">No pending registration requests.</p>
                ) : (
                  <div className="space-y-2">
                    {data.pendingRegistrations.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-white/80 border border-purple-900/10 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1e1b4b] truncate">
                            {u.firstName} {u.lastName} · {u.companyName}
                          </div>
                          <div className="text-[11px] text-purple-950/60 truncate">
                            {u.email} · {u.pbxProfile}
                          </div>
                        </div>
                        <Link
                          href="/admin/new-users"
                          className="shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-purple-700 text-white hover:bg-purple-600"
                        >
                          Review
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Latest Client Enquiries */}
              <div className="rounded-2xl bg-white/70 border border-white/90 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-sm text-[#1e1b4b] flex items-center gap-2">
                    <Bot className="w-4 h-4 text-indigo-700" /> Recent AI Agent Enquiries
                  </h3>
                  <Link href="/admin/ai-agent" className="text-xs font-bold text-purple-700 hover:underline">
                    Open AI Agent →
                  </Link>
                </div>
                {data.recentEnquiries.length === 0 ? (
                  <p className="text-xs text-purple-950/55 py-4">No visitor enquiries logged yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.recentEnquiries.map((q) => (
                      <div
                        key={q.id}
                        className="flex items-start justify-between gap-3 rounded-xl bg-white/80 border border-purple-900/10 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1e1b4b] truncate">
                            {q.visitorName || q.visitorContact || 'Website Visitor'} ({q.channel})
                          </div>
                          <div className="text-[11px] text-purple-950/65 line-clamp-1">{q.question}</div>
                        </div>
                        <span
                          className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusPillClass(q.status)}`}
                        >
                          {q.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: AI Engines, SIP Trunks & Organizations */}
        {activeTab === 'ai-telephony' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Global AI Engines */}
              <div className="rounded-2xl bg-white/70 border border-white/90 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-sm text-[#1e1b4b] flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-purple-700" /> AI Engines (Voice &amp; Task AI)
                  </h3>
                  <Link href="/admin/ai-engines" className="text-xs font-bold text-purple-700 hover:underline">
                    Manage AI Gateway →
                  </Link>
                </div>
                {data.aiEngines.length === 0 ? (
                  <p className="text-xs text-purple-950/55 py-3">No AI engine nodes configured yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.aiEngines.map((eng) => (
                      <div
                        key={eng.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-white/85 border border-purple-900/10 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1e1b4b] truncate">
                            {eng.providerName}{' '}
                            <span className="font-mono text-[10px] text-purple-700">[{eng.category}]</span>
                          </div>
                          <div className="text-[11px] font-mono text-purple-950/60 truncate">
                            Model: {eng.modelId}
                            {eng.voiceId ? ` · Voice: ${eng.voiceId}` : ''}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusPillClass(eng.status)}`}
                        >
                          {eng.isDefault ? 'DEFAULT' : eng.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Telephony & SIP Trunks */}
              <div className="rounded-2xl bg-white/70 border border-white/90 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-sm text-[#1e1b4b] flex items-center gap-2">
                    <Settings2 className="w-4 h-4 text-sky-700" /> Telephony &amp; SIP Trunks
                  </h3>
                  <Link href="/admin/telephony" className="text-xs font-bold text-purple-700 hover:underline">
                    Manage Telephony →
                  </Link>
                </div>
                {data.sipTrunks.length === 0 ? (
                  <p className="text-xs text-purple-950/55 py-3">No SIP trunks provisioned yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.sipTrunks.map((trunk) => (
                      <div
                        key={trunk.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-white/85 border border-purple-900/10 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1e1b4b] truncate">
                            {trunk.organizationName} · {trunk.providerLabel}
                          </div>
                          <div className="text-[11px] font-mono text-purple-950/60 truncate">
                            {trunk.host} · Prefix {trunk.techPrefix || '45454'} · {trunk.botProvider || 'CUSTOM'}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusPillClass(trunk.status)}`}
                        >
                          {trunk.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Organizations Roster */}
            <div className="rounded-2xl bg-white/70 border border-white/90 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-sm text-[#1e1b4b] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-purple-700" /> Organizations Overview
                </h3>
                <Link href="/admin/organizations" className="text-xs font-bold text-purple-700 hover:underline">
                  All Organizations →
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[11px] uppercase text-purple-950/60 border-b border-purple-900/10">
                    <tr>
                      <th className="py-2 pr-3">Organization</th>
                      <th className="py-2 pr-3">Minutes Left</th>
                      <th className="py-2 pr-3">Assigned AI Nodes</th>
                      <th className="py-2 pr-3">Calls / Trunks</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-purple-900/10">
                    {data.organizations.map((org) => (
                      <tr key={org.id}>
                        <td className="py-2.5 pr-3 font-bold text-[#1e1b4b]">
                          {org.name}{' '}
                          <span
                            className={`ml-1 text-[10px] px-1.5 py-0.5 rounded border ${statusPillClass(org.isActive ? 'ACTIVE' : 'INACTIVE')}`}
                          >
                            {org.isActive ? 'Active' : 'Paused'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-mono font-bold text-purple-900">
                          {org.remainingMinutes.toLocaleString()} min
                        </td>
                        <td className="py-2.5 pr-3">
                          {org.aiNodes.length === 0 ? (
                            <span className="text-purple-950/45">Global Default</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {org.aiNodes.map((n, idx) => (
                                <span
                                  key={`${n.nodeType}-${idx}`}
                                  className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-900 text-[10px] font-semibold"
                                >
                                  {n.nodeType}: {n.nodeName}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-purple-950/70">
                          {org.callsCount} calls · {org.trunksCount} trunks
                        </td>
                        <td className="py-2.5">
                          <Link
                            href={`/admin/organizations/${org.id}`}
                            className="font-bold text-purple-700 hover:underline"
                          >
                            Open →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Calls, Omnichannel & Campaigns */}
        {activeTab === 'operations' && (
          <div className="space-y-5">
            <div className="rounded-2xl bg-white/70 border border-white/90 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-sm text-[#1e1b4b] flex items-center gap-2">
                  <Phone className="w-4 h-4 text-purple-700" /> Recent Platform Calls
                </h3>
                <div className="flex items-center gap-3 text-xs font-bold">
                  <Link href="/admin/call-summary" className="text-indigo-700 hover:underline">
                    Call Summaries
                  </Link>
                  <Link href="/admin/call-logs" className="text-purple-700 hover:underline">
                    Full Call Logs →
                  </Link>
                </div>
              </div>
              {data.recentCalls.length === 0 ? (
                <p className="text-xs text-purple-950/55 py-3">No calls recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[11px] uppercase text-purple-950/60 border-b border-purple-900/10">
                      <tr>
                        <th className="py-2 pr-3">Organization</th>
                        <th className="py-2 pr-3">Direction / Numbers</th>
                        <th className="py-2 pr-3">Duration</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-purple-900/10">
                      {data.recentCalls.map((c) => (
                        <tr key={c.id}>
                          <td className="py-2 pr-3 font-bold text-[#1e1b4b]">{c.organizationName}</td>
                          <td className="py-2 pr-3 font-mono text-[11px]">
                            {c.direction} · {c.fromNumber || '-'} → {c.toNumber || '-'}
                          </td>
                          <td className="py-2 pr-3">{c.durationSeconds}s</td>
                          <td className="py-2 pr-3">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusPillClass(c.status)}`}>
                              {c.status}
                            </span>
                          </td>
                          <td className="py-2 text-purple-950/60">{formatTimeShort(c.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Omnichannel Integrations */}
              <div className="rounded-2xl bg-white/70 border border-white/90 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-sm text-[#1e1b4b] flex items-center gap-2">
                    <Layers className="w-4 h-4 text-violet-700" /> Omnichannel Integrations
                  </h3>
                  <Link href="/admin/omnichannel" className="text-xs font-bold text-purple-700 hover:underline">
                    Manage Channels →
                  </Link>
                </div>
                {data.omnichannelIntegrations.length === 0 ? (
                  <p className="text-xs text-purple-950/55 py-3">No omnichannel integrations configured yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.omnichannelIntegrations.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded-xl bg-white/85 border border-purple-900/10 px-3.5 py-2"
                      >
                        <div className="text-xs font-bold text-[#1e1b4b]">
                          {item.organizationName} · <span className="text-purple-700">{item.provider}</span>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusPillClass(item.isActive ? item.status : 'INACTIVE')}`}
                        >
                          {item.isActive ? item.status : 'INACTIVE'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Campaigns Monitor */}
              <div className="rounded-2xl bg-white/70 border border-white/90 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-sm text-[#1e1b4b] flex items-center gap-2">
                    <Radio className="w-4 h-4 text-emerald-700" /> Campaigns &amp; Cold Calling
                  </h3>
                  <Link href="/admin/monitoring" className="text-xs font-bold text-purple-700 hover:underline">
                    360° Monitoring →
                  </Link>
                </div>
                {data.campaigns.length === 0 ? (
                  <p className="text-xs text-purple-950/55 py-3">No campaigns created yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.campaigns.map((camp) => (
                      <div
                        key={camp.id}
                        className="flex items-center justify-between rounded-xl bg-white/85 border border-purple-900/10 px-3.5 py-2"
                      >
                        <div>
                          <div className="text-xs font-bold text-[#1e1b4b]">
                            {camp.name} ({camp.organizationName})
                          </div>
                          <div className="text-[11px] text-purple-950/60">
                            {camp.processedCount}/{camp.totalContacts} processed · {camp.successCount} succeeded
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusPillClass(camp.status)}`}
                        >
                          {camp.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: Packages, Knowledge Base & Audit Logs */}
        {activeTab === 'billing-logs' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Packages */}
              <div className="rounded-2xl bg-white/70 border border-white/90 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-sm text-[#1e1b4b] flex items-center gap-2">
                    <Package className="w-4 h-4 text-purple-700" /> Voice &amp; SaaS Packages
                  </h3>
                  <div className="flex gap-3 text-xs font-bold">
                    <Link href="/admin/packages/assign" className="text-indigo-700 hover:underline">
                      Assign
                    </Link>
                    <Link href="/admin/packages" className="text-purple-700 hover:underline">
                      Manage Packages →
                    </Link>
                  </div>
                </div>
                {data.packages.length === 0 ? (
                  <p className="text-xs text-purple-950/55 py-3">No packages created yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.packages.map((pkg) => (
                      <div
                        key={pkg.id}
                        className="flex items-center justify-between rounded-xl bg-white/85 border border-purple-900/10 px-3.5 py-2"
                      >
                        <div>
                          <div className="text-xs font-bold text-[#1e1b4b]">{pkg.name}</div>
                          <div className="text-[11px] text-purple-950/60">
                            {pkg.minutes.toLocaleString()} min · Rs. {pkg.ratePerMinute}/min
                          </div>
                        </div>
                        <div className="text-xs font-black text-emerald-700">
                          Rs. {pkg.calculatedPrice.toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Global Knowledge Base */}
              <div className="rounded-2xl bg-white/70 border border-white/90 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-sm text-[#1e1b4b] flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-indigo-700" /> Global Knowledge Base
                  </h3>
                  <Link href="/admin/knowledge-base" className="text-xs font-bold text-purple-700 hover:underline">
                    Manage KB →
                  </Link>
                </div>
                {data.conciergeKnowledge.length === 0 ? (
                  <p className="text-xs text-purple-950/55 py-3">No global knowledge entries yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.conciergeKnowledge.map((kb) => (
                      <div
                        key={kb.id}
                        className="flex items-center justify-between rounded-xl bg-white/85 border border-purple-900/10 px-3.5 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1e1b4b] truncate">{kb.title}</div>
                          <div className="text-[11px] text-purple-950/60">
                            Source: {kb.sourceType} · Updated {formatTimeShort(kb.updatedAt)}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusPillClass(kb.isActive ? 'ACTIVE' : 'INACTIVE')}`}
                        >
                          {kb.isActive ? 'ACTIVE' : 'INACTIVE'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Recent Package Assignments */}
              <div className="rounded-2xl bg-white/70 border border-white/90 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-sm text-[#1e1b4b] flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-emerald-700" /> Recent Billing Assignments
                  </h3>
                  <Link href="/admin/billing" className="text-xs font-bold text-purple-700 hover:underline">
                    Open Billing →
                  </Link>
                </div>
                {data.recentAssignments.length === 0 ? (
                  <p className="text-xs text-purple-950/55 py-3">No package assignments yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.recentAssignments.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between rounded-xl bg-white/85 border border-purple-900/10 px-3.5 py-2"
                      >
                        <div>
                          <div className="text-xs font-bold text-[#1e1b4b]">
                            {a.organizationName} · {a.packageName}
                          </div>
                          <div className="text-[11px] text-purple-950/60">
                            {a.usedMinutes}/{a.purchasedMinutes} min used · {formatTimeShort(a.purchasedAt)}
                          </div>
                        </div>
                        <div className="text-xs font-bold text-[#1e1b4b]">
                          Rs. {a.packagePrice.toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* System Audit Logs */}
              <div className="rounded-2xl bg-white/70 border border-white/90 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-sm text-[#1e1b4b] flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-700" /> Recent Audit Logs
                  </h3>
                  <Link href="/admin/audit-logs" className="text-xs font-bold text-purple-700 hover:underline">
                    View All Logs →
                  </Link>
                </div>
                {data.recentAuditLogs.length === 0 ? (
                  <p className="text-xs text-purple-950/55 py-3">No audit events recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.recentAuditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-white/85 border border-purple-900/10 px-3.5 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1e1b4b] truncate">
                            {log.action} · {log.organizationName}
                          </div>
                          <div className="text-[11px] text-purple-950/60 truncate">{log.reason}</div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-xs font-mono font-bold text-purple-900">
                            {log.adjustment >= 0 ? `+${log.adjustment}` : log.adjustment} min
                          </div>
                          <div className="text-[10px] text-purple-950/50">{formatTimeShort(log.createdAt)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
