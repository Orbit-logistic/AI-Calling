'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  PhoneCall,
  PhoneOutgoing,
  Activity,
  AlertTriangle,
  Megaphone,
  CheckCircle2,
  TrendingUp,
  ArrowUpRight,
  Radio,
  Workflow,
  Users,
  Headphones,
  PhoneIncoming,
  Globe,
  Bot,
  Lock,
} from 'lucide-react';
import { ImportantTasksWidget } from '@/components/dashboard/ImportantTasksWidget';
import { DashboardActionRow } from '@/components/dashboard/DashboardActionRow';
import { GovernmentOpsSection } from '@/components/dashboard/GovernmentOpsSection';

interface DashboardPayload {
  org?: { name: string };
  remainingMinutes?: number;
  entitlements?: {
    strictLock: boolean;
    unlockedModules: string[];
  };
  voiceService?: {
    isLineActive: boolean;
    activeLinesCount: number;
    isAiReady: boolean;
    hasSavedFlow: boolean;
    assignedNumbers: string[];
    channelCapacity: number;
  };
  modules?: {
    campaignsCount: number;
    coldCallLeadsCount: number;
    crmContactsCount: number;
    openTicketsCount: number;
    extensionsCount: number;
    hasSavedFlow: boolean;
    omnichannelCount: number;
    receptionistActive: boolean;
    webChatbotActive: boolean;
    pbxLinesCount: number;
    pbxChannels: number;
  };
  stats?: {
    totalCalls: number;
    completedCalls: number;
    missedCalls: number;
    successRate: number;
    dailyTrend: Array<{
      label: string;
      total: number;
      completed: number;
      missed: number;
    }>;
  };
  recentCalls?: Array<{
    id: string;
    direction: string;
    durationSeconds: number;
    status: string;
    fromNumber: string | null;
    toNumber: string | null;
    summaryText: string | null;
    createdAt: string;
  }>;
  error?: string;
}

function buildSparklinePoints(values: number[], width: number, height: number): string {
  if (values.length === 0) return `0,${height - 6} ${width},${height - 6}`;
  const max = Math.max(...values, 1);
  return values
    .map((val, idx) => {
      const x = values.length === 1 ? width / 2 : (idx / (values.length - 1)) * width;
      const y = height - 8 - (val / max) * (height - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export default function WorkspaceDashboard() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [detectedIndustry, setDetectedIndustry] = useState<string>('others');
  const [govTasks, setGovTasks] = useState<Array<{
    id: string;
    title: string;
    stage: string;
    priority: 'low' | 'medium' | 'high' | 'urgent';
    assignedDept: string;
    slaDueAt?: string | null;
    isSlaBreached?: boolean;
    isSlaDueSoon?: boolean;
    metadataJson?: Record<string, unknown> | null;
  }>>([]);

  const handleIndustryDetected = useCallback(
    (info: { industryType: string; tasks: typeof govTasks }) => {
      setDetectedIndustry(info.industryType);
      setGovTasks(info.tasks);
    },
    []
  );

  useEffect(() => {
    fetch('/api/org/dashboard')
      .then((res) => res.json())
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="p-12 flex justify-center items-center h-full">
        <div className="animate-spin rounded-full h-9 w-9 border-2 border-purple-700 border-t-transparent" />
      </div>
    );
  }

  if (!data || data.error) {
    return (
      <div className="glass-frosted-card rounded-3xl p-8 text-rose-700 dark:text-rose-300 font-semibold">
        {data?.error || 'Failed to load workspace analytics.'}
      </div>
    );
  }

  const orgName = data.org?.name || 'Organization';
  const voiceService = data.voiceService || {
    isLineActive: false,
    activeLinesCount: 0,
    isAiReady: false,
    hasSavedFlow: false,
    assignedNumbers: [],
    channelCapacity: 0,
  };
  const stats = data.stats || {
    totalCalls: 0,
    completedCalls: 0,
    missedCalls: 0,
    successRate: 0,
    dailyTrend: [],
  };
  const recentCalls = data.recentCalls || [];
  const remainingMinutes = data.remainingMinutes ?? 0;
  const modules = data.modules || {
    campaignsCount: 0,
    coldCallLeadsCount: 0,
    crmContactsCount: 0,
    openTicketsCount: 0,
    extensionsCount: 0,
    hasSavedFlow: voiceService.hasSavedFlow,
    omnichannelCount: 0,
    receptionistActive: voiceService.isAiReady,
    webChatbotActive: true,
    pbxLinesCount: voiceService.activeLinesCount,
    pbxChannels: voiceService.channelCapacity,
  };

  const entitlements = data.entitlements || { strictLock: false, unlockedModules: [] };
  const crystalFeatures = [
    {
      slug: 'ai_cold_calling',
      title: 'AI Cold Calling',
      href: '/capabilities/ai-cold-calling',
      icon: PhoneOutgoing,
      metric: `${modules.coldCallLeadsCount} Queued • ${modules.campaignsCount} Camp`,
      desc: 'Automated batch calling',
      tone: 'from-purple-700 to-violet-700',
    },
    {
      slug: 'customer_crm',
      title: 'Customer CRM',
      href: '/capabilities/customer-crm?view=activity',
      icon: Users,
      metric: `${modules.crmContactsCount} Contacts • ${modules.openTicketsCount} Open`,
      desc: '360° timeline & tickets',
      tone: 'from-violet-700 to-indigo-700',
    },
    {
      slug: 'office_extensions',
      title: 'Office Extensions',
      href: '/capabilities/extensions',
      icon: Headphones,
      metric: `${modules.extensionsCount} Desks Configured`,
      desc: 'AI-to-human handoff',
      tone: 'from-indigo-600 to-purple-700',
    },
    {
      slug: 'call_flow',
      title: 'Flow & Omnichannel',
      href: '/capabilities/pipeline',
      icon: Workflow,
      metric: `Flow ${modules.hasSavedFlow ? 'Live' : 'Draft'} • ${modules.omnichannelCount} Social`,
      desc: 'Routing & social inbox',
      tone: 'from-purple-600 to-fuchsia-600',
    },
    {
      slug: 'ai_receptionist',
      title: 'AI Receptionist',
      href: '/capabilities/ai-receptionist',
      icon: PhoneIncoming,
      metric: modules.receptionistActive ? '24/7 Active' : 'Setup Ready',
      desc: 'First-ring inbound desk',
      tone: 'from-emerald-600 to-teal-700',
    },
    {
      slug: 'website_chatbot',
      title: 'Website Voice AI',
      href: '/capabilities/website-chatbot',
      icon: Globe,
      metric: modules.webChatbotActive ? 'Widget Live' : 'Draft Mode',
      desc: 'Site voice & text bot',
      tone: 'from-sky-600 to-indigo-700',
    },
    {
      slug: 'ai_pbx',
      title: 'AI PBX System',
      href: '/capabilities/ai-pbx',
      icon: Bot,
      metric: `${modules.pbxLinesCount} Line • ${modules.pbxChannels} Ch`,
      desc: 'Voice-command switching',
      tone: 'from-fuchsia-700 to-purple-800',
    },
  ];

  const trendSeries =
    stats.dailyTrend.length > 0
      ? stats.dailyTrend
      : [
          { label: 'Mon', total: 0, completed: 0, missed: 0 },
          { label: 'Tue', total: 0, completed: 0, missed: 0 },
          { label: 'Wed', total: 0, completed: 0, missed: 0 },
          { label: 'Thu', total: 0, completed: 0, missed: 0 },
          { label: 'Fri', total: 0, completed: 0, missed: 0 },
          { label: 'Sat', total: 0, completed: 0, missed: 0 },
          { label: 'Sun', total: 0, completed: 0, missed: 0 },
        ];

  const maxDaily = Math.max(...trendSeries.map((d) => d.total), 4);
  const completedRatio =
    stats.totalCalls > 0 ? Math.round((stats.completedCalls / stats.totalCalls) * 100) : 0;
  const missedRatio =
    stats.totalCalls > 0 ? Math.round((stats.missedCalls / stats.totalCalls) * 100) : 0;
  const linePoints = buildSparklinePoints(
    trendSeries.map((d) => d.total),
    240,
    56
  );

  function timeAgo(dateParam: string) {
    if (!dateParam) return '';
    const date = new Date(dateParam);
    const today = new Date();
    const seconds = Math.round((today.getTime() - date.getTime()) / 1000);
    const minutes = Math.round(seconds / 60);
    if (seconds < 60) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (today.toDateString() === date.toDateString()) {
      return `Today ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
    }
    return date.toLocaleDateString();
  }

  return (
    <div className="flex-1 w-full space-y-6 pb-8">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/75 dark:bg-white/10 border border-white/80 dark:border-white/15 text-[11px] font-bold uppercase tracking-wider text-purple-900 dark:text-purple-200 mb-2 shadow-sm">
            <span
              className={`w-2 h-2 rounded-full ${
                voiceService.isLineActive ? 'bg-purple-700 dark:bg-purple-300' : 'bg-rose-500'
              }`}
            />
            Voice Analytics Overview
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b] dark:text-white tracking-tight">
            Welcome back, {orgName}
          </h1>
          <p className="text-sm font-medium text-purple-950/70 dark:text-purple-200/75 mt-1">
            Real-time call performance, channel readiness, and assistant outcomes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/capabilities/ai-pbx"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-sm font-black shadow-[0_10px_24px_-6px_rgba(109,40,217,0.55)] hover:scale-[1.02] transition-transform"
          >
            <Bot className="w-4 h-4" />
            AI PBX Center
            <ArrowUpRight className="w-4 h-4" />
          </Link>

          <Link
            href="/capabilities/pipeline"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl crystal-glass-box text-sm font-bold text-purple-900 dark:text-white"
          >
            <Workflow className="w-4 h-4 text-purple-700 dark:text-purple-300" />
            Open Call Flow Studio
            <ArrowUpRight className="w-4 h-4 text-purple-600 dark:text-purple-300" />
          </Link>
        </div>
      </div>

      {/* 7 Glossy Crystal Feature Boxes Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        {crystalFeatures.map((feat) => {
          const Icon = feat.icon;
          const isUnlocked =
            !entitlements.strictLock || entitlements.unlockedModules.includes(feat.slug);
          return (
            <Link
              key={feat.href}
              href={feat.href}
              className={`crystal-glass-box rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 group ${
                isUnlocked ? '' : 'opacity-90 border-amber-300/75'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`w-9 h-9 rounded-xl bg-gradient-to-br ${
                    isUnlocked ? feat.tone : 'from-slate-500 to-slate-700'
                  } text-white flex items-center justify-center shadow-[0_8px_18px_-5px_rgba(109,40,217,0.45)] shrink-0`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                {isUnlocked ? (
                  <ArrowUpRight className="w-3.5 h-3.5 text-purple-700/70 group-hover:text-purple-950 dark:text-purple-300 transition-colors" />
                ) : (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9px] font-black inline-flex items-center gap-0.5">
                    <Lock className="w-2.5 h-2.5" /> Locked
                  </span>
                )}
              </div>
              <div>
                <h2 className="text-xs font-black text-[#1e1b4b] dark:text-white leading-tight truncate">
                  {feat.title}
                </h2>
                <p className="text-[11px] font-semibold text-purple-950/65 dark:text-purple-200/70 truncate mt-0.5">
                  {isUnlocked ? feat.desc : 'Requires plan activation'}
                </p>
              </div>
              <div className="pt-1.5 border-t border-purple-900/10 dark:border-white/10 text-[10px] font-extrabold text-purple-800 dark:text-purple-200 truncate">
                {isUnlocked ? feat.metric : 'View Plans & Unlock →'}
              </div>
            </Link>
          );
        })}
      </div>

      {/* Top Layered KPI Crystal Glass Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {/* KPI 1: Voice Service Readiness */}
        <div className="crystal-glass-box rounded-3xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-purple-950/65 dark:text-purple-200/75">
              Voice Service
            </span>
            <span className="w-9 h-9 rounded-2xl bg-purple-700/12 dark:bg-purple-400/20 border border-purple-700/20 flex items-center justify-center text-purple-800 dark:text-purple-200">
              <Radio className="w-4 h-4" />
            </span>
          </div>

          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-[#1e1b4b] dark:text-white">
                {voiceService.isLineActive ? 'Online' : 'Offline'}
              </span>
              <span className="text-xs font-bold text-purple-700 dark:text-purple-300">
                {voiceService.activeLinesCount} Line(s)
              </span>
            </div>
            <p className="text-xs font-semibold text-purple-950/65 dark:text-purple-200/70 mt-1">
              {voiceService.channelCapacity} concurrent voice channels ready
            </p>
          </div>

          <div className="mt-4">
            <div className="flex justify-between text-[11px] font-bold text-purple-950/70 dark:text-purple-200/80 mb-1.5">
              <span>AI Assistant Readiness</span>
              <span>{voiceService.isAiReady ? '100%' : 'Pending'}</span>
            </div>
            <div
              className="w-full h-2 rounded-full bg-purple-950/10 dark:bg-white/10 overflow-hidden"
              role="progressbar"
              aria-valuenow={voiceService.isAiReady ? 100 : 25}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-purple-700 to-violet-500"
                style={{ width: voiceService.isAiReady ? '100%' : '25%' }}
              />
            </div>
          </div>
        </div>

        {/* KPI 2: Total Calls + Sparkline */}
        <div className="crystal-glass-box rounded-3xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-purple-950/65 dark:text-purple-200/75">
              Total Calls
            </span>
            <span className="w-9 h-9 rounded-2xl bg-purple-700/12 dark:bg-purple-400/20 border border-purple-700/20 flex items-center justify-center text-purple-800 dark:text-purple-200">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>

          <div className="mt-4 flex items-end justify-between gap-2">
            <div>
              <div className="text-3xl font-black text-[#1e1b4b] dark:text-white">
                {stats.totalCalls.toLocaleString()}
              </div>
              <p className="text-xs font-bold text-purple-700 dark:text-purple-300 mt-1">
                {stats.successRate}% answer rate
              </p>
            </div>
            <svg
              viewBox="0 0 240 56"
              className="w-28 h-12 shrink-0 overflow-visible"
              aria-label="7 day call volume trend"
            >
              <polyline
                fill="none"
                stroke="#6d28d9"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={linePoints}
              />
            </svg>
          </div>
        </div>

        {/* KPI 3: Attention / Missed Calls (Orange/Pink Pop Accent) */}
        <div className="crystal-glass-box rounded-3xl p-6 flex flex-col justify-between border-rose-200/80 dark:border-rose-400/25">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-purple-950/65 dark:text-purple-200/75">
              Missed &amp; Failed
            </span>
            <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-orange-500/20 to-rose-500/25 border border-rose-400/40 flex items-center justify-center text-rose-700 dark:text-rose-300">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>

          <div className="mt-4">
            <div className="flex items-baseline gap-2.5">
              <span className="text-3xl font-black text-rose-700 dark:text-rose-300">
                {stats.missedCalls.toLocaleString()}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-gradient-to-r from-orange-500/15 to-rose-500/20 text-rose-800 dark:text-rose-200 border border-rose-400/35">
                {missedRatio}% rate
              </span>
            </div>
            <p className="text-xs font-semibold text-purple-950/65 dark:text-purple-200/70 mt-1">
              Calls requiring follow-up or retry
            </p>
          </div>

          <div className="mt-4 w-full h-2 rounded-full bg-rose-500/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-orange-500 to-rose-500"
              style={{ width: `${Math.max(missedRatio, stats.missedCalls > 0 ? 12 : 4)}%` }}
            />
          </div>
        </div>

        {/* KPI 4: Announcements & Workspace Update */}
        <div className="crystal-glass-box rounded-3xl p-6 flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-8 h-8 rounded-xl bg-purple-700/12 border border-purple-700/20 flex items-center justify-center text-purple-800 dark:text-purple-200">
              <Megaphone className="w-4 h-4" />
            </span>
            <h2 className="text-sm font-extrabold text-[#1e1b4b] dark:text-white uppercase tracking-wider">
              Announcements
            </h2>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/65 dark:bg-white/10 border border-white/80 dark:border-white/15">
            <h4 className="font-bold text-xs text-purple-950 dark:text-white mb-1">
              Voice AI Call Flow Live
            </h4>
            <p className="text-[11px] text-purple-950/70 dark:text-purple-200/75 leading-relaxed">
              Customize greetings, knowledge base FAQs, and automated outcomes directly in Call Flow Studio.
            </p>
          </div>

          <div className="mt-3 flex items-center justify-between text-xs font-bold text-purple-900 dark:text-purple-200">
            <span>Remaining Minutes</span>
            <span className="px-2.5 py-0.5 rounded-full bg-purple-700/12 border border-purple-700/20">
              {remainingMinutes.toLocaleString()} min
            </span>
          </div>
        </div>
      </div>

      {/* 2-Column Action Row: Dynamic Industry Category Queue + Google Calendar Schedules */}
      <DashboardActionRow onIndustryDetected={handleIndustryDetected} />

      {/* Government Mode Municipality Widgets */}
      {detectedIndustry === 'government_services' && (
        <GovernmentOpsSection tasks={govTasks} />
      )}

      {/* Middle Analytics Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 7-Day Call Activity Chart */}
        <div className="lg:col-span-8 glass-frosted-card rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-lg font-black text-[#1e1b4b] dark:text-white flex items-center gap-2">
                <Activity className="w-5 h-5 text-purple-700 dark:text-purple-300" />
                7-Day Call Volume &amp; Outcomes
              </h2>
              <p className="text-xs font-medium text-purple-950/65 dark:text-purple-200/70">
                Daily completed calls (violet) compared with missed/failed attempts (orange-pink)
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 text-purple-900 dark:text-purple-200">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-700" /> Completed
              </span>
              <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-orange-500 to-rose-500" /> Missed
              </span>
            </div>
          </div>

          <div
            className="grid grid-cols-7 gap-3 items-end h-44 pt-4 px-2 rounded-2xl bg-white/45 dark:bg-white/5 border border-white/70 dark:border-white/10"
            role="img"
            aria-label={`Weekly call breakdown: ${stats.completedCalls} completed, ${stats.missedCalls} missed`}
          >
            {trendSeries.map((day, idx) => {
              const compPct = Math.round((day.completed / maxDaily) * 100);
              const missPct = Math.round((day.missed / maxDaily) * 100);
              return (
                <div key={`${day.label}-${idx}`} className="flex flex-col items-center h-full justify-end gap-2 pb-2">
                  <div className="w-full max-w-[38px] flex-1 flex items-end justify-center gap-1">
                    <div
                      className="w-3.5 rounded-t-lg bg-gradient-to-t from-purple-700 to-violet-400 transition-all"
                      style={{ height: `${Math.max(compPct, 8)}%` }}
                      title={`${day.label} Completed: ${day.completed}`}
                    />
                    <div
                      className="w-2.5 rounded-t-lg bg-gradient-to-t from-orange-500 to-rose-400 transition-all"
                      style={{ height: `${Math.max(missPct, 6)}%` }}
                      title={`${day.label} Missed: ${day.missed}`}
                    />
                  </div>
                  <div className="text-center">
                    <div className="text-[11px] font-bold text-[#1e1b4b] dark:text-purple-100">
                      {day.label}
                    </div>
                    <div className="text-[10px] font-semibold text-purple-900/60 dark:text-purple-300/70">
                      {day.total}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Outcome Breakdown Card */}
        <div className="lg:col-span-4 glass-frosted-card rounded-3xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-black text-[#1e1b4b] dark:text-white">
              Resolution Mix
            </h2>
            <p className="text-xs font-medium text-purple-950/65 dark:text-purple-200/70 mt-0.5">
              Live call outcome distribution
            </p>
          </div>

          <div className="space-y-4 my-5">
            <div>
              <div className="flex justify-between text-xs font-bold text-[#1e1b4b] dark:text-white mb-1.5">
                <span>Completed &amp; Answered</span>
                <span>
                  {stats.completedCalls} ({completedRatio}%)
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-purple-950/10 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-purple-800 via-purple-600 to-violet-400"
                  style={{ width: `${Math.max(completedRatio, 6)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold text-rose-800 dark:text-rose-200 mb-1.5">
                <span>Missed / Unanswered</span>
                <span>
                  {stats.missedCalls} ({missedRatio}%)
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-rose-500/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-orange-500 to-rose-500"
                  style={{ width: `${Math.max(missedRatio, 4)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold text-[#1e1b4b] dark:text-white mb-1.5">
                <span>Active Call Flow</span>
                <span>{voiceService.hasSavedFlow ? 'Published' : 'Default'}</span>
              </div>
              <div className="w-full h-3 rounded-full bg-purple-950/10 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500"
                  style={{ width: voiceService.hasSavedFlow ? '100%' : '65%' }}
                />
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/60 dark:bg-white/10 border border-white/80 dark:border-white/15 flex items-center justify-between text-xs font-bold text-purple-950 dark:text-purple-100">
            <span>Public DIDs Assigned</span>
            <span className="font-mono text-purple-800 dark:text-purple-200">
              {voiceService.assignedNumbers.length > 0
                ? voiceService.assignedNumbers[0]
                : 'None assigned'}
            </span>
          </div>
        </div>
      </div>

      {/* Sector-Aware Important Tasks & Auto-Routed Department Queue */}
      <ImportantTasksWidget />

      {/* Bottom Row: Recent Calls & White-Labeled Voice Numbers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-frosted-card rounded-3xl overflow-hidden flex flex-col">
          <div className="p-6 border-b border-purple-950/10 dark:border-white/10 flex items-center justify-between bg-white/30 dark:bg-white/5">
            <div className="flex items-center gap-2.5">
              <PhoneCall className="w-5 h-5 text-purple-800 dark:text-purple-300" />
              <h2 className="text-lg font-black text-[#1e1b4b] dark:text-white">Recent Phone Calls</h2>
            </div>
            <Link
              href="/capabilities/call-management"
              className="text-xs font-extrabold text-purple-700 dark:text-purple-300 hover:text-purple-900 uppercase tracking-wider"
            >
              View All
            </Link>
          </div>

          <div className="flex-1">
            {recentCalls.length === 0 ? (
              <div className="p-8 text-center text-sm font-medium text-purple-950/60 dark:text-purple-200/70">
                No calls found in this organization yet.
              </div>
            ) : (
              <div className="divide-y divide-purple-950/10 dark:divide-white/10">
                {recentCalls.map((call) => {
                  const isNegative = ['FAILED', 'NO_ANSWER', 'BUSY', 'CANCELLED'].includes(
                    call.status
                  );
                  return (
                    <div
                      key={call.id}
                      className="p-4 hover:bg-white/45 dark:hover:bg-white/5 transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                            isNegative
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-400/30'
                              : 'bg-purple-700/12 text-purple-800 dark:text-purple-200 border border-purple-700/20'
                          }`}
                        >
                          <PhoneCall className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-[#1e1b4b] dark:text-white text-sm truncate">
                            {call.toNumber || call.fromNumber || 'Unknown'}
                          </h4>
                          <div className="flex items-center gap-2 text-xs text-purple-950/65 dark:text-purple-200/70 mt-0.5">
                            <span className="uppercase font-bold tracking-wider">{call.direction}</span>
                            <span>•</span>
                            <span>{call.durationSeconds}s</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                            isNegative
                              ? 'bg-gradient-to-r from-orange-500/15 to-rose-500/20 text-rose-800 dark:text-rose-200 border border-rose-400/30'
                              : 'bg-purple-700/12 text-purple-900 dark:text-purple-200 border border-purple-700/20'
                          }`}
                        >
                          {call.status}
                        </span>
                        <p className="text-[10px] font-semibold text-purple-950/55 dark:text-purple-200/60 mt-1">
                          {timeAgo(call.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* White-Labeled Public Numbers & Voice Line Readiness */}
        <div className="glass-frosted-card rounded-3xl overflow-hidden flex flex-col">
          <div className="p-6 border-b border-purple-950/10 dark:border-white/10 flex items-center justify-between bg-white/30 dark:bg-white/5">
            <div className="flex items-center gap-2.5">
              <Radio className="w-5 h-5 text-purple-800 dark:text-purple-300" />
              <h2 className="text-lg font-black text-[#1e1b4b] dark:text-white">
                Assigned Voice Numbers
              </h2>
            </div>
            <Link
              href="/capabilities/pipeline"
              className="text-xs font-extrabold text-purple-700 dark:text-purple-300 hover:text-purple-900 uppercase tracking-wider"
            >
              Call Flow
            </Link>
          </div>

          <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
            {!voiceService.isLineActive ? (
              <div className="p-6 rounded-2xl bg-gradient-to-r from-orange-500/10 to-rose-500/15 border border-rose-400/30 text-center space-y-2">
                <AlertTriangle className="w-8 h-8 text-rose-600 dark:text-rose-300 mx-auto" />
                <p className="text-sm font-bold text-rose-900 dark:text-rose-200">
                  Voice line provisioning pending
                </p>
                <p className="text-xs text-rose-900/75 dark:text-rose-200/75">
                  Contact your platform administrator to activate your organization&apos;s public voice number.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-white/65 dark:bg-white/10 border border-white/80 dark:border-white/15 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold uppercase text-purple-950/60 dark:text-purple-200/70">
                      Voice Line Readiness
                    </div>
                    <div className="text-base font-black text-[#1e1b4b] dark:text-white mt-0.5">
                      {voiceService.activeLinesCount} Active Line • {voiceService.channelCapacity} Channels
                    </div>
                  </div>
                  <CheckCircle2 className="w-6 h-6 text-purple-700 dark:text-purple-300" />
                </div>

                <div className="p-4 rounded-2xl bg-white/65 dark:bg-white/10 border border-white/80 dark:border-white/15">
                  <div className="text-xs font-bold uppercase text-purple-950/60 dark:text-purple-200/70 mb-2">
                    Public Numbers (DIDs)
                  </div>
                  {voiceService.assignedNumbers.length === 0 ? (
                    <p className="text-xs font-medium text-purple-950/65 dark:text-purple-200/70">
                      Default inbound voice routing enabled.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {voiceService.assignedNumbers.map((num) => (
                        <span
                          key={num}
                          className="px-3 py-1 rounded-xl bg-purple-700/12 border border-purple-700/20 font-mono text-xs font-bold text-purple-950 dark:text-purple-100"
                        >
                          {num}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <p className="text-[11px] font-medium text-purple-950/60 dark:text-purple-200/65">
              Voice infrastructure and AI engine orchestration are managed securely behind the scenes by your administrator.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
