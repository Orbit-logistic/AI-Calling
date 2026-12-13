'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Clock,
  FileText,
  Loader2,
  Phone,
  PhoneCall,
  RefreshCw,
  Search,
  User,
} from 'lucide-react';
import { LocalDateTime } from '@/components/ui/LocalDateTime';

export interface AuditOrgItem {
  id: string;
  name: string;
  voiceBalanceMinutes: number;
  messageCredits: number;
  auditCount: number;
  callCount: number;
  latestActivity: string | null;
}

export interface UnmappedAuditSummary {
  auditCount: number;
  latestActivity: string | null;
}

export interface AuditLogItem {
  id: string;
  actorUserId: string;
  organizationId: string;
  action: string;
  previousBalance: number;
  adjustment: number;
  newBalance: number;
  reason: string;
  createdAt: string;
}

export interface AuditCallSummaryItem {
  id: string;
  organizationId: string;
  fromNumber: string | null;
  toNumber: string | null;
  status: string;
  durationSeconds: number;
  summaryText: string | null;
  transcriptText: string | null;
  createdAt: string;
}

const OTHER_ORGS_ID = '__OTHER__';

export function AuditLogsClient({
  organizations,
  unmappedSummary,
  initialLogs = [],
  initialCalls = [],
  initialOrgId = '',
}: {
  organizations: AuditOrgItem[];
  unmappedSummary: UnmappedAuditSummary;
  initialLogs?: AuditLogItem[];
  initialCalls?: AuditCallSummaryItem[];
  initialOrgId?: string;
}) {
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(initialOrgId || null);
  const [logs, setLogs] = useState<AuditLogItem[]>(initialOrgId ? initialLogs : []);
  const [calls, setCalls] = useState<AuditCallSummaryItem[]>(initialOrgId ? initialCalls : []);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'audit' | 'calls'>('audit');
  const [orgSearch, setOrgSearch] = useState('');
  const [logSearch, setLogSearch] = useState('');

  const initialLoadedOrgRef = useRef<string | null>(initialOrgId || null);
  const requestCounterRef = useRef(0);

  const loadOrganizationLogs = useCallback(async (orgId: string) => {
    const reqId = ++requestCounterRef.current;
    setLoading(true);
    setFetchError(null);
    try {
      const res = await fetch(
        `/api/admin/audit-logs?organizationId=${encodeURIComponent(orgId)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errBody?.error || `Failed to load logs (${res.status})`);
      }
      const data = (await res.json()) as {
        logs?: AuditLogItem[];
        calls?: AuditCallSummaryItem[];
      };
      if (requestCounterRef.current !== reqId) return;
      setLogs(Array.isArray(data.logs) ? data.logs : []);
      setCalls(Array.isArray(data.calls) ? data.calls : []);
    } catch (err) {
      if (requestCounterRef.current !== reqId) return;
      setLogs([]);
      setCalls([]);
      setFetchError(err instanceof Error ? err.message : 'Failed to load organization logs');
    } finally {
      if (requestCounterRef.current === reqId) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!selectedOrgId) {
      setLogs([]);
      setCalls([]);
      setFetchError(null);
      setLoading(false);
      return;
    }

    if (initialLoadedOrgRef.current && initialLoadedOrgRef.current === selectedOrgId) {
      initialLoadedOrgRef.current = null;
      return;
    }

    void loadOrganizationLogs(selectedOrgId);
  }, [selectedOrgId, loadOrganizationLogs]);

  const handleSelectOrg = useCallback((orgId: string | null) => {
    initialLoadedOrgRef.current = null;
    setSelectedOrgId(orgId || null);
    setActiveTab('audit');
    setLogSearch('');
    if (!orgId) {
      setLogs([]);
      setCalls([]);
      setFetchError(null);
    }
  }, []);

  const filteredOrgs = useMemo(() => {
    const query = orgSearch.trim().toLowerCase();
    if (!query) return organizations;
    return organizations.filter(
      (c) => c.name.toLowerCase().includes(query) || c.id.toLowerCase().includes(query)
    );
  }, [organizations, orgSearch]);

  const selectedOrg = useMemo(() => {
    if (!selectedOrgId) return null;
    if (selectedOrgId === OTHER_ORGS_ID) {
      return {
        id: OTHER_ORGS_ID,
        name: 'Unmapped / Test Organization IDs',
        voiceBalanceMinutes: 0,
        messageCredits: 0,
        auditCount: unmappedSummary.auditCount,
        callCount: 0,
        latestActivity: unmappedSummary.latestActivity,
      };
    }
    return organizations.find((o) => o.id === selectedOrgId) || null;
  }, [organizations, selectedOrgId, unmappedSummary]);

  const selectedOrgLogs = useMemo(() => {
    if (!selectedOrgId) return [];
    const q = logSearch.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.reason.toLowerCase().includes(q) ||
        l.organizationId.toLowerCase().includes(q)
    );
  }, [logs, selectedOrgId, logSearch]);

  const selectedOrgCalls = useMemo(() => {
    if (!selectedOrgId || selectedOrgId === OTHER_ORGS_ID) return [];
    const q = logSearch.trim().toLowerCase();
    if (!q) return calls;
    return calls.filter(
      (c) =>
        (c.fromNumber || '').toLowerCase().includes(q) ||
        (c.toNumber || '').toLowerCase().includes(q) ||
        (c.summaryText || '').toLowerCase().includes(q) ||
        (c.transcriptText || '').toLowerCase().includes(q)
    );
  }, [calls, selectedOrgId, logSearch]);

  if (!selectedOrg) {
    return (
      <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
              <Activity className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
              System &amp; Audit Logs
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Choose an organization first to view its System Logs and Call Summary reports in Nepal Time (NPT, UTC+5:45).
            </p>
          </div>
        </div>

        {/* Prominent Organization Selector Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-end gap-4">
          <div className="flex-1 space-y-1.5">
            <label
              htmlFor="org-log-selector"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              Select Organization
            </label>
            <select
              id="org-log-selector"
              value=""
              onChange={(e) => {
                if (e.target.value) handleSelectOrg(e.target.value);
              }}
              className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">-- Choose an Organization --</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name} ({org.auditCount} logs · {org.callCount} calls)
                </option>
              ))}
              {unmappedSummary.auditCount > 0 && (
                <option value={OTHER_ORGS_ID}>
                  Unmapped / Legacy IDs ({unmappedSummary.auditCount} logs)
                </option>
              )}
            </select>
          </div>

          <div className="relative w-full md:w-80">
            <label
              htmlFor="org-log-search"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Filter Organizations
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="org-log-search"
                type="text"
                value={orgSearch}
                onChange={(e) => setOrgSearch(e.target.value)}
                placeholder="Search organization..."
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredOrgs.map((org) => (
            <button
              key={org.id}
              type="button"
              onClick={() => handleSelectOrg(org.id)}
              className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 hover:border-indigo-400 dark:hover:border-indigo-500 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all group"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-bold text-slate-900 dark:text-white truncate">{org.name}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Balance: {org.voiceBalanceMinutes} min
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>
                  <strong className="text-slate-900 dark:text-white">{org.auditCount}</strong> Audit Logs ·{' '}
                  <strong className="text-slate-900 dark:text-white">{org.callCount}</strong> Calls
                </span>
                <span className="text-[11px] text-slate-500">
                  {org.latestActivity ? <LocalDateTime value={org.latestActivity} mode="datetime" /> : 'No activity'}
                </span>
              </div>
            </button>
          ))}

          {unmappedSummary.auditCount > 0 && !orgSearch.trim() && (
            <button
              type="button"
              onClick={() => handleSelectOrg(OTHER_ORGS_ID)}
              className="text-left bg-slate-50 dark:bg-slate-900/60 border border-dashed border-slate-300 dark:border-white/15 hover:border-indigo-400 rounded-2xl p-5 transition-all group"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                    <Activity className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      Unmapped / Legacy IDs
                    </h2>
                    <p className="text-xs text-slate-500 truncate">e.g. test-org / deleted organizations</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-all shrink-0 mt-1" />
              </div>
              <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-white/5 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>
                  <strong className="text-slate-900 dark:text-white">{unmappedSummary.auditCount}</strong> Audit Logs
                </span>
                <span className="text-[11px] text-slate-500">
                  {unmappedSummary.latestActivity ? (
                    <LocalDateTime value={unmappedSummary.latestActivity} mode="datetime" />
                  ) : (
                    'No activity'
                  )}
                </span>
              </div>
            </button>
          )}
        </div>

        {filteredOrgs.length === 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl p-10 text-center text-slate-500 text-sm">
            No organizations match &ldquo;{orgSearch}&rdquo;.
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => handleSelectOrg(null)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Organizations
          </button>
          <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <Building2 className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
            {selectedOrg.name}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Voice Balance: <strong>{selectedOrg.voiceBalanceMinutes} min</strong> · Timestamps displayed in Nepal Time (NPT, UTC+5:45)
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <select
            value={selectedOrgId || ''}
            onChange={(e) => handleSelectOrg(e.target.value || null)}
            aria-label="Switch Organization"
            className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200"
          >
            <option value="">-- Choose an Organization --</option>
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
            {unmappedSummary.auditCount > 0 && (
              <option value={OTHER_ORGS_ID}>Unmapped / Legacy IDs</option>
            )}
          </select>

          <button
            type="button"
            onClick={() => {
              if (selectedOrgId) void loadOrganizationLogs(selectedOrgId);
            }}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          {selectedOrgId !== OTHER_ORGS_ID && (
            <Link
              href={`/admin/call-logs?organizationId=${encodeURIComponent(selectedOrg.id)}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm transition-colors"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              Open Live SIP/RTP Call Logs
            </Link>
          )}
        </div>
      </div>

      {/* Inside-Organization Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl p-3 shadow-sm">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
              activeTab === 'audit'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            Audit &amp; Balance Logs ({selectedOrgLogs.length})
          </button>

          {selectedOrgId !== OTHER_ORGS_ID && (
            <button
              type="button"
              onClick={() => setActiveTab('calls')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                activeTab === 'calls'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Call Summary &amp; Transcripts ({selectedOrgCalls.length})
            </button>
          )}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={logSearch}
            onChange={(e) => setLogSearch(e.target.value)}
            placeholder={activeTab === 'audit' ? 'Filter action or reason...' : 'Filter caller or transcript...'}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {fetchError && (
        <div className="rounded-2xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
          {fetchError}
        </div>
      )}

      {loading ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-white/10 p-12 flex flex-col items-center justify-center gap-3 text-slate-500 text-sm">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
          <span>Loading logs for {selectedOrg.name}...</span>
        </div>
      ) : activeTab === 'audit' ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-white/10 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-white/10 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="p-4">Date &amp; Time (NPT)</th>
                <th className="p-4">Action</th>
                <th className="p-4">Balance Change</th>
                <th className="p-4">Adjustment</th>
                <th className="p-4">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {selectedOrgLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                  <td className="p-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                    <LocalDateTime value={log.createdAt} mode="datetime" />
                  </td>
                  <td className="p-4 font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    {log.action}
                  </td>
                  <td className="p-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {log.previousBalance} → <strong className="text-slate-900 dark:text-white">{log.newBalance}</strong>
                  </td>
                  <td className="p-4 font-bold text-emerald-700 dark:text-emerald-400">
                    {log.adjustment > 0 ? `+${log.adjustment}` : log.adjustment}
                  </td>
                  <td className="p-4 text-slate-700 dark:text-slate-300">{log.reason}</td>
                </tr>
              ))}
              {selectedOrgLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-slate-500 text-sm">
                    No audit logs recorded for {selectedOrg.name}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-white/10 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-white/10 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="p-4">Caller ID</th>
                <th className="p-4">Date &amp; Time (NPT)</th>
                <th className="p-4">Status</th>
                <th className="p-4">Duration</th>
                <th className="p-4">AI Summary / Transcript</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {selectedOrgCalls.map((call) => (
                <tr key={call.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 align-top">
                  <td className="p-4 font-bold text-indigo-600 dark:text-indigo-300 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4" /> {call.fromNumber || 'Unknown'}
                    </div>
                    {call.toNumber && <div className="text-[11px] font-normal text-slate-500 mt-0.5">To: {call.toNumber}</div>}
                  </td>
                  <td className="p-4 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 text-xs font-medium">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <LocalDateTime value={call.createdAt} mode="date" />
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-500 text-xs mt-1">
                      <Clock className="w-3 h-3" />
                      <LocalDateTime value={call.createdAt} mode="time" />
                    </div>
                  </td>
                  <td className="p-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                        call.status === 'COMPLETED'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20'
                          : call.status === 'FAILED'
                            ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20'
                            : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20'
                      }`}
                    >
                      {call.status}
                    </span>
                  </td>
                  <td className="p-4 whitespace-nowrap font-semibold text-slate-700 dark:text-slate-300">
                    {call.durationSeconds}s
                  </td>
                  <td className="p-4 max-w-md">
                    {call.summaryText && (
                      <div className="mb-2">
                        <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 uppercase">
                          Summary
                        </span>
                        <p className="text-sm text-slate-700 dark:text-slate-300 mt-0.5">{call.summaryText}</p>
                      </div>
                    )}
                    {call.transcriptText && (
                      <div className="mt-2 p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-white/10 max-h-28 overflow-y-auto">
                        <span className="text-[10px] font-bold text-slate-500 uppercase block pb-1">
                          Full Transcript
                        </span>
                        <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-wrap">
                          {call.transcriptText}
                        </p>
                      </div>
                    )}
                    {!call.summaryText && !call.transcriptText && (
                      <span className="text-slate-400 italic text-xs">No text report available</span>
                    )}
                  </td>
                </tr>
              ))}
              {selectedOrgCalls.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-slate-500 text-sm">
                    <Phone className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                    No call summaries recorded for {selectedOrg.name}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
