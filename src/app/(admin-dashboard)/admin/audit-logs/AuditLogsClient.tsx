'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Clock,
  FileText,
  Phone,
  PhoneCall,
  Search,
  User,
} from 'lucide-react';
import { LocalDateTime } from '@/components/ui/LocalDateTime';

export interface AuditOrgItem {
  id: string;
  name: string;
  voiceBalanceMinutes: number;
  messageCredits: number;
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
  logs,
  calls,
  initialOrgId = '',
}: {
  organizations: AuditOrgItem[];
  logs: AuditLogItem[];
  calls: AuditCallSummaryItem[];
  initialOrgId?: string;
}) {
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(initialOrgId || null);
  const [activeTab, setActiveTab] = useState<'audit' | 'calls'>('audit');
  const [orgSearch, setOrgSearch] = useState('');
  const [logSearch, setLogSearch] = useState('');

  const knownOrgIds = useMemo(() => new Set(organizations.map((o) => o.id)), [organizations]);

  const orgCards = useMemo(() => {
    const query = orgSearch.trim().toLowerCase();
    const cards = organizations.map((org) => {
      const orgLogs = logs.filter((l) => l.organizationId === org.id);
      const orgCalls = calls.filter((c) => c.organizationId === org.id);
      const latestLog = orgLogs[0]?.createdAt ?? null;
      const latestCall = orgCalls[0]?.createdAt ?? null;
      const latestActivity =
        latestLog && latestCall
          ? new Date(latestLog) > new Date(latestCall)
            ? latestLog
            : latestCall
          : latestLog || latestCall;

      return {
        ...org,
        auditCount: orgLogs.length,
        callCount: orgCalls.length,
        latestActivity,
      };
    });

    const unmappedLogs = logs.filter((l) => !knownOrgIds.has(l.organizationId));
    const filtered = query
      ? cards.filter((c) => c.name.toLowerCase().includes(query) || c.id.toLowerCase().includes(query))
      : cards;

    return { filtered, unmappedLogs };
  }, [organizations, logs, calls, orgSearch, knownOrgIds]);

  const selectedOrg = useMemo(() => {
    if (!selectedOrgId) return null;
    if (selectedOrgId === OTHER_ORGS_ID) {
      return { id: OTHER_ORGS_ID, name: 'Unmapped / Test Organization IDs', voiceBalanceMinutes: 0, messageCredits: 0 };
    }
    return organizations.find((o) => o.id === selectedOrgId) || null;
  }, [organizations, selectedOrgId]);

  const selectedOrgLogs = useMemo(() => {
    if (!selectedOrgId) return [];
    const base =
      selectedOrgId === OTHER_ORGS_ID
        ? logs.filter((l) => !knownOrgIds.has(l.organizationId))
        : logs.filter((l) => l.organizationId === selectedOrgId);
    const q = logSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.reason.toLowerCase().includes(q) ||
        l.organizationId.toLowerCase().includes(q)
    );
  }, [logs, selectedOrgId, knownOrgIds, logSearch]);

  const selectedOrgCalls = useMemo(() => {
    if (!selectedOrgId || selectedOrgId === OTHER_ORGS_ID) return [];
    const base = calls.filter((c) => c.organizationId === selectedOrgId);
    const q = logSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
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
              System &amp; Summary Logs
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Select an organization first to open its Audit Logs and Call Summary reports in your local timezone.
            </p>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={orgSearch}
              onChange={(e) => setOrgSearch(e.target.value)}
              placeholder="Search organization..."
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {orgCards.filtered.map((org) => (
            <button
              key={org.id}
              type="button"
              onClick={() => {
                setSelectedOrgId(org.id);
                setActiveTab('audit');
                setLogSearch('');
              }}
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

          {orgCards.unmappedLogs.length > 0 && !orgSearch.trim() && (
            <button
              type="button"
              onClick={() => {
                setSelectedOrgId(OTHER_ORGS_ID);
                setActiveTab('audit');
                setLogSearch('');
              }}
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
                  <strong className="text-slate-900 dark:text-white">{orgCards.unmappedLogs.length}</strong> Audit Logs
                </span>
                <span className="text-[11px] text-slate-500">
                  <LocalDateTime value={orgCards.unmappedLogs[0]?.createdAt} mode="datetime" />
                </span>
              </div>
            </button>
          )}
        </div>

        {orgCards.filtered.length === 0 && (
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
            onClick={() => setSelectedOrgId(null)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Organizations
          </button>
          <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <Building2 className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
            {selectedOrg.name}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Voice Balance: <strong>{selectedOrg.voiceBalanceMinutes} min</strong> · Timestamps displayed in your local browser time
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <select
            value={selectedOrgId || ''}
            onChange={(e) => {
              setSelectedOrgId(e.target.value || null);
              setLogSearch('');
            }}
            aria-label="Switch Organization"
            className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200"
          >
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
            {orgCards.unmappedLogs.length > 0 && <option value={OTHER_ORGS_ID}>Unmapped / Legacy IDs</option>}
          </select>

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

      {activeTab === 'audit' ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-white/10 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-white/10 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="p-4">Date &amp; Time</th>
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
                <th className="p-4">Date &amp; Time</th>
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
