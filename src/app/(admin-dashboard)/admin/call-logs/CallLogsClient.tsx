'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Radio,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Volume2,
} from 'lucide-react';
import { LocalDateTime } from '@/components/ui/LocalDateTime';

interface OrganizationOption {
  id: string;
  name: string;
}

interface CallTraceEvent {
  ts?: string;
  stage?: string;
  level?: string;
  message?: string;
}

interface CallMetadata {
  trunkLabel?: string | null;
  pabxIp?: string | null;
  pabxPort?: number | null;
  localRtpPort?: number | null;
  remoteRtpIp?: string | null;
  remoteRtpPort?: number | null;
  codec?: string | null;
  voiceEngine?: string | null;
  rtpPacketsIn?: number;
  rtpPacketsOut?: number;
  events?: CallTraceEvent[];
}

interface CallLogRow {
  id: string;
  organizationId: string;
  organization?: { id: string; name: string } | null;
  direction: string;
  fromNumber?: string | null;
  toNumber?: string | null;
  providerCallId?: string | null;
  status: string;
  durationSeconds: number;
  failureReason?: string | null;
  summaryText?: string | null;
  transcriptText?: string | null;
  providerMetadata?: CallMetadata | null;
  startedAt?: string | null;
  answeredAt?: string | null;
  endedAt?: string | null;
  createdAt: string;
}

interface GatewayEventRow {
  id: string;
  organizationId?: string | null;
  status: string;
  createdAt: string;
  payload?: {
    stage?: string;
    callId?: string;
    callerId?: string;
    extension?: string;
    remoteIp?: string;
    remotePort?: number;
    reason?: string;
  } | null;
}

interface LiveGatewayLog {
  ts?: string;
  level?: string;
  stage?: string;
  message?: string;
  callId?: string;
}

interface LiveGatewayState {
  online: boolean;
  health: {
    sipPort?: number;
    rtpRange?: string;
    advertisedIp?: string;
    activeCalls?: number;
  } | null;
  liveLogs: LiveGatewayLog[];
  activeCalls: Array<{
    callId: string;
    callerId: string;
    extension: string;
    direction: string;
    durationSeconds: number;
  }>;
}

const STATUS_FILTERS = ['ALL', 'COMPLETED', 'ANSWERED', 'RINGING', 'FAILED', 'CANCELLED', 'BUSY', 'NO_ANSWER'] as const;

function statusBadgeClasses(status: string): string {
  switch (status) {
    case 'COMPLETED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/50';
    case 'ANSWERED':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-700/50';
    case 'RINGING':
    case 'INITIATED':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-700/50';
    case 'FAILED':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700/50';
    case 'CANCELLED':
    case 'BUSY':
    case 'NO_ANSWER':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700/50';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

export function CallLogsClient({
  initialOrganizations,
  initialCalls,
  initialGatewayEvents,
  initialLiveGateway,
  initialOrgId = '',
  initialStatus = 'ALL',
}: {
  initialOrganizations: OrganizationOption[];
  initialCalls: CallLogRow[];
  initialGatewayEvents: GatewayEventRow[];
  initialLiveGateway: LiveGatewayState;
  initialOrgId?: string;
  initialStatus?: string;
}) {
  const [organizations, setOrganizations] = useState<OrganizationOption[]>(initialOrganizations);
  const [calls, setCalls] = useState<CallLogRow[]>(initialCalls);
  const [gatewayEvents, setGatewayEvents] = useState<GatewayEventRow[]>(initialGatewayEvents);
  const [liveGateway, setLiveGateway] = useState<LiveGatewayState>(initialLiveGateway);
  const [selectedOrgId, setSelectedOrgId] = useState<string>(initialOrgId);
  const [statusFilter, setStatusFilter] = useState<string>(initialStatus || 'ALL');
  const [searchText, setSearchText] = useState<string>('');
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [expandedCallId, setExpandedCallId] = useState<string | null>(null);
  const [showGatewayPanel, setShowGatewayPanel] = useState<boolean>(true);

  const fetchLogs = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (selectedOrgId) params.set('organizationId', selectedOrgId);
        if (statusFilter && statusFilter !== 'ALL') params.set('status', statusFilter);
        if (searchText.trim()) params.set('search', searchText.trim());
        const res = await fetch(`/api/admin/call-logs?${params.toString()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          organizations?: OrganizationOption[];
          calls?: CallLogRow[];
          gatewayEvents?: GatewayEventRow[];
          liveGateway?: LiveGatewayState;
        };
        if (data.organizations) setOrganizations(data.organizations);
        if (data.calls) setCalls(data.calls);
        if (data.gatewayEvents) setGatewayEvents(data.gatewayEvents);
        if (data.liveGateway) setLiveGateway(data.liveGateway);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [selectedOrgId, statusFilter, searchText]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchLogs(false);
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchLogs]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      void fetchLogs(true);
    }, 5000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchLogs]);

  const stats = useMemo(() => {
    const total = calls.length;
    const ok = calls.filter((c) => c.status === 'COMPLETED' || c.status === 'ANSWERED').length;
    const failed = calls.filter((c) =>
      ['FAILED', 'CANCELLED', 'BUSY', 'NO_ANSWER'].includes(c.status) || Boolean(c.failureReason)
    ).length;
    const silentOrNoRtp = calls.filter((c) => {
      const meta = c.providerMetadata;
      return (c.status === 'ANSWERED' || c.status === 'COMPLETED') && meta && Number(meta.rtpPacketsOut || 0) === 0;
    }).length;
    return { total, ok, failed, silentOrNoRtp };
  }, [calls]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <PhoneCall className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
            VPS Call Logs &amp; SIP Diagnostics
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Inspect every inbound/outbound SIP call, rejected INVITEs, RTP audio packets, and AI STT/LLM/TTS errors per organization.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
              autoRefresh
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/50'
                : 'bg-white text-slate-600 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-white/10'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${autoRefresh ? 'animate-pulse' : ''}`} />
            {autoRefresh ? 'Live Auto-Refresh (5s)' : 'Auto-Refresh Off'}
          </button>

          <button
            type="button"
            onClick={() => void fetchLogs(false)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Now
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="no-glass-scope bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl p-4 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5" /> Organization
          </label>
          <select
            aria-label="Filter by Organization"
            value={selectedOrgId}
            onChange={(e) => setSelectedOrgId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
          >
            <option value="">All Organizations ({organizations.length})</option>
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1">
            <Activity className="w-3.5 h-3.5" /> Call Status
          </label>
          <select
            aria-label="Filter by Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
          >
            {STATUS_FILTERS.map((st) => (
              <option key={st} value={st}>
                {st === 'ALL' ? 'All Statuses' : st}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1">
            <Search className="w-3.5 h-3.5" /> Search Number / Extension / Error
          </label>
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="e.g. 175, 9841..., TTS, 403..."
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* KPI & Gateway Health Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="no-glass-scope bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-500">Total Call Records</div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{stats.total}</div>
          <div className="text-xs text-slate-500 mt-1">Showing filtered history</div>
        </div>

        <div className="no-glass-scope bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-emerald-600">Answered / Completed</div>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1">{stats.ok}</div>
          <div className="text-xs text-slate-500 mt-1">
            {stats.silentOrNoRtp > 0 ? `${stats.silentOrNoRtp} with 0 outbound RTP` : 'Media delivery tracked'}
          </div>
        </div>

        <div className="no-glass-scope bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-rose-600">Failed / Cancelled / Busy</div>
          <div className="text-2xl font-black text-rose-700 dark:text-rose-300 mt-1">{stats.failed}</div>
          <div className="text-xs text-slate-500 mt-1">Includes SIP/TTS/LLM errors</div>
        </div>

        <div className="no-glass-scope bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-indigo-600 flex items-center gap-1.5">
            <Server className="w-3.5 h-3.5" /> VPS SIP Gateway
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-sm font-black ${
                liveGateway.online ? 'text-emerald-600 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-300'
              }`}
            >
              {liveGateway.online ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
              {liveGateway.online ? 'Online' : 'Offline'}
            </span>
            {liveGateway.online && liveGateway.health?.advertisedIp && (
              <span className="text-xs font-mono text-slate-600 dark:text-slate-300">
                {liveGateway.health.advertisedIp}:{liveGateway.health.sipPort || 5060}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {liveGateway.online
              ? `${liveGateway.activeCalls.length} active calls • RTP ${liveGateway.health?.rtpRange || '10000-20000'}`
              : 'Port 5061 control unreachable'}
          </div>
        </div>
      </div>

      {/* Live VPS Gateway Logs & Rejected SIP Packets */}
      <div className="no-glass-scope bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm">
        <button
          type="button"
          onClick={() => setShowGatewayPanel((v) => !v)}
          className="w-full px-5 py-3.5 flex items-center justify-between bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-white/10 text-left"
        >
          <span className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-indigo-600" />
            Live VPS SIP Gateway Events &amp; Rejected Calls ({liveGateway.liveLogs.length} live / {gatewayEvents.length} saved rejections)
          </span>
          {showGatewayPanel ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
        </button>

        {showGatewayPanel && (
          <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-950 text-slate-100 p-3.5 font-mono text-xs max-h-56 overflow-y-auto space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400 pb-1 border-b border-white/10">
                Live VPS Gateway Buffer (:5061/logs)
              </div>
              {liveGateway.liveLogs.length === 0 ? (
                <div className="text-slate-400 italic py-4 text-center">
                  No live buffer entries yet — make a test call or wait for next SIP REGISTER/INVITE.
                </div>
              ) : (
                liveGateway.liveLogs.map((log, idx) => (
                  <div key={`${log.ts || idx}-${idx}`} className="flex items-start gap-2 leading-relaxed">
                    <span className="text-slate-500 shrink-0">
                      <LocalDateTime value={log.ts} mode="time" />
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        log.level === 'error'
                          ? 'bg-rose-500/20 text-rose-300'
                          : log.level === 'warn'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-sky-500/20 text-sky-300'
                      }`}
                    >
                      {log.stage || 'INFO'}
                    </span>
                    <span className="text-slate-200 break-all">{log.message}</span>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3.5 max-h-56 overflow-y-auto space-y-2">
              <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500 pb-1 border-b border-slate-200 dark:border-white/10">
                Rejected / Unmatched SIP Traffic (403 Forbidden)
              </div>
              {gatewayEvents.length === 0 ? (
                <div className="text-xs text-slate-500 italic py-4 text-center">
                  No rejected SIP INVITEs logged.
                </div>
              ) : (
                gatewayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-lg bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 font-bold text-rose-700 dark:text-rose-300">
                      <span>{ev.payload?.stage || ev.status}</span>
                      <span className="font-mono text-[10px] text-slate-500">
                        <LocalDateTime value={ev.createdAt} mode="datetime" />
                      </span>
                    </div>
                    <div className="text-slate-700 dark:text-slate-300 mt-1 break-all">
                      {ev.payload?.reason || `From ${ev.payload?.remoteIp || 'unknown'} -> Ext ${ev.payload?.extension || '?'}`}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Call Logs List */}
      <div className="space-y-3">
        {calls.length === 0 ? (
          <div className="no-glass-scope bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl p-12 text-center">
            <Phone className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <div className="text-base font-bold text-slate-800 dark:text-white">No Call Logs Found</div>
            <p className="text-xs text-slate-500 mt-1">
              Try clearing filters or placing a test call to see live SIP, RTP, and AI logs here.
            </p>
          </div>
        ) : (
          calls.map((call) => {
            const meta = (call.providerMetadata || {}) as CallMetadata;
            const events = Array.isArray(meta.events) ? meta.events : [];
            const isExpanded = expandedCallId === call.id;
            const rtpIn = Number(meta.rtpPacketsIn || 0);
            const rtpOut = Number(meta.rtpPacketsOut || 0);

            return (
              <div
                key={call.id}
                className="no-glass-scope bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl p-4 shadow-sm space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-700/40 flex items-center justify-center shrink-0">
                      {call.direction === 'OUTBOUND' ? (
                        <PhoneOutgoing className="w-5 h-5 text-indigo-600 dark:text-indigo-300" />
                      ) : call.status === 'FAILED' || call.status === 'CANCELLED' ? (
                        <PhoneMissed className="w-5 h-5 text-rose-600 dark:text-rose-300" />
                      ) : (
                        <PhoneIncoming className="w-5 h-5 text-emerald-600 dark:text-emerald-300" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm font-black text-slate-900 dark:text-white">
                          {call.fromNumber || 'Unknown'} &rarr; {call.toNumber || 'AI'}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${statusBadgeClasses(call.status)}`}>
                          {call.status}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {call.direction}
                        </span>
                        {call.organization?.name && (
                          <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                            • {call.organization.name}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 flex-wrap text-xs text-slate-500 dark:text-slate-400 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          <LocalDateTime value={call.createdAt} mode="datetime" />
                        </span>
                        <span>Duration: {call.durationSeconds}s</span>
                        {meta.pabxIp && (
                          <span className="font-mono">
                            PABX: {meta.pabxIp}:{meta.pabxPort || 5060}
                          </span>
                        )}
                        {meta.voiceEngine && <span>Engine: {meta.voiceEngine}</span>}
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Volume2 className="w-3.5 h-3.5" />
                          RTP In: {rtpIn} | Out: {rtpOut}
                          {meta.localRtpPort ? ` (UDP :${meta.localRtpPort})` : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedCallId(isExpanded ? null : call.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 self-start lg:self-center"
                  >
                    {isExpanded ? 'Hide VPS Trace' : `View VPS Trace (${events.length})`}
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {call.failureReason && (
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="break-all">{call.failureReason}</span>
                  </div>
                )}

                {!call.failureReason && call.summaryText && (
                  <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 rounded-xl px-3.5 py-2 border border-slate-200/70 dark:border-white/5">
                    {call.summaryText}
                  </div>
                )}

                {isExpanded && (
                  <div className="pt-2 border-t border-slate-200 dark:border-white/10 grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="rounded-xl bg-slate-950 text-slate-100 p-3.5 font-mono text-xs max-h-64 overflow-y-auto space-y-1.5">
                      <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400 pb-1 border-b border-white/10">
                        Step-by-Step SIP / RTP / AI Execution Log
                      </div>
                      {events.length === 0 ? (
                        <div className="text-slate-400 italic py-3">
                          No detailed trace events saved on this call record (recorded prior to VPS call-trace instrumentation).
                        </div>
                      ) : (
                        events.map((ev, idx) => (
                          <div key={`${ev.ts || idx}-${idx}`} className="flex items-start gap-2">
                            <span className="text-slate-500 shrink-0">
                              <LocalDateTime value={ev.ts} mode="time" />
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                ev.level === 'error'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : ev.level === 'warn'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              {ev.stage || 'EVENT'}
                            </span>
                            <span className="text-slate-200 break-all">{ev.message}</span>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3.5 bg-slate-50 dark:bg-slate-950/60 max-h-64 overflow-y-auto space-y-2">
                      <div className="text-[10px] uppercase tracking-wider font-bold text-slate-500 pb-1 border-b border-slate-200 dark:border-white/10">
                        Transcript &amp; Network Diagnostics
                      </div>
                      <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
                        <div>
                          <strong>Call-ID:</strong> <span className="font-mono break-all">{call.providerCallId || call.id}</span>
                        </div>
                        <div>
                          <strong>Remote RTP Target:</strong>{' '}
                          <span className="font-mono">
                            {meta.remoteRtpIp || '-'}:{meta.remoteRtpPort || '-'} ({meta.codec || 'PCMU'})
                          </span>
                        </div>
                      </div>
                      {call.transcriptText ? (
                        <pre className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans bg-white dark:bg-slate-900 rounded-lg p-2.5 border border-slate-200 dark:border-white/10">
                          {call.transcriptText}
                        </pre>
                      ) : (
                        <div className="text-xs text-slate-500 italic">No conversation transcript captured.</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
