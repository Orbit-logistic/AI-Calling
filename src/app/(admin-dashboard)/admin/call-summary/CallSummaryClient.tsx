'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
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

export interface SummaryOrgOption {
  id: string;
  name: string;
}

export interface CallSummaryRow {
  id: string;
  organizationId: string;
  organizationName: string;
  fromNumber: string | null;
  toNumber: string | null;
  status: string;
  durationSeconds: number;
  summaryText: string | null;
  transcriptText: string | null;
  createdAt: string;
}

export function CallSummaryClient({
  organizations,
  calls,
  initialOrgId = '',
}: {
  organizations: SummaryOrgOption[];
  calls: CallSummaryRow[];
  initialOrgId?: string;
}) {
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(initialOrgId || null);
  const [orgSearch, setOrgSearch] = useState('');
  const [callSearch, setCallSearch] = useState('');

  const orgCards = useMemo(() => {
    const query = orgSearch.trim().toLowerCase();
    return organizations
      .map((org) => {
        const orgCalls = calls.filter((c) => c.organizationId === org.id);
        const completedCount = orgCalls.filter((c) => c.status === 'COMPLETED' || c.status === 'ANSWERED').length;
        return {
          ...org,
          totalCalls: orgCalls.length,
          completedCount,
          latestCallAt: orgCalls[0]?.createdAt ?? null,
        };
      })
      .filter((org) => !query || org.name.toLowerCase().includes(query) || org.id.toLowerCase().includes(query));
  }, [organizations, calls, orgSearch]);

  const selectedOrg = useMemo(
    () => (selectedOrgId ? organizations.find((o) => o.id === selectedOrgId) || null : null),
    [organizations, selectedOrgId]
  );

  const filteredCalls = useMemo(() => {
    if (!selectedOrgId) return [];
    const orgCalls = calls.filter((c) => c.organizationId === selectedOrgId);
    const q = callSearch.trim().toLowerCase();
    if (!q) return orgCalls;
    return orgCalls.filter(
      (c) =>
        (c.fromNumber || '').toLowerCase().includes(q) ||
        (c.toNumber || '').toLowerCase().includes(q) ||
        (c.summaryText || '').toLowerCase().includes(q) ||
        (c.transcriptText || '').toLowerCase().includes(q)
    );
  }, [calls, selectedOrgId, callSearch]);

  if (!selectedOrg) {
    return (
      <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
              <FileText className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
              AI Call Summary &amp; Transcripts
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Choose an organization to open its detailed call transcripts and summaries in Nepal Time (NPT, UTC+5:45).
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
          {orgCards.map((org) => (
            <button
              key={org.id}
              type="button"
              onClick={() => {
                setSelectedOrgId(org.id);
                setCallSearch('');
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
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {org.totalCalls} calls · {org.completedCount} completed
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs text-slate-500">
                <span>Latest Call</span>
                <span>{org.latestCallAt ? <LocalDateTime value={org.latestCallAt} mode="datetime" /> : 'No calls yet'}</span>
              </div>
            </button>
          ))}
        </div>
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
            <FileText className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
            {selectedOrg.name} — Call Summary
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Showing {filteredCalls.length} recorded conversations · Times shown in Nepal Time (NPT, UTC+5:45)
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <select
            value={selectedOrgId || ''}
            onChange={(e) => {
              setSelectedOrgId(e.target.value || null);
              setCallSearch('');
            }}
            aria-label="Switch Organization"
            className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200"
          >
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>

          <Link
            href={`/admin/call-logs?organizationId=${encodeURIComponent(selectedOrg.id)}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm transition-colors"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            Live SIP/RTP Call Logs
          </Link>
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={callSearch}
          onChange={(e) => setCallSearch(e.target.value)}
          placeholder="Search caller ID or transcript..."
          className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 rounded-2xl overflow-x-auto shadow-sm">
        <table className="w-full text-left text-sm text-slate-700 dark:text-slate-300">
          <thead className="bg-slate-50 dark:bg-slate-950/50 border-b border-slate-200 dark:border-white/10 uppercase text-[10px] font-bold text-slate-500 tracking-wider">
            <tr>
              <th className="p-5">Caller ID</th>
              <th className="p-5">Date &amp; Time (NPT)</th>
              <th className="p-5">Status</th>
              <th className="p-5">Duration</th>
              <th className="p-5">AI Summary / Transcript</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
            {filteredCalls.map((call) => (
              <tr key={call.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors align-top">
                <td className="p-5 font-bold text-indigo-600 dark:text-indigo-300 whitespace-nowrap">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4" /> {call.fromNumber || 'Unknown'}
                  </div>
                  {call.toNumber && <div className="text-[11px] font-normal text-slate-500 mt-0.5">To: {call.toNumber}</div>}
                </td>
                <td className="p-5 whitespace-nowrap">
                  <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 text-xs font-medium">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <LocalDateTime value={call.createdAt} mode="date" />
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-500 text-xs mt-1">
                    <Clock className="w-3 h-3" />
                    <LocalDateTime value={call.createdAt} mode="time" />
                  </div>
                </td>
                <td className="p-5">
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
                <td className="p-5 whitespace-nowrap font-semibold">{call.durationSeconds}s</td>
                <td className="p-5 max-w-md">
                  {call.summaryText && (
                    <div className="mb-2">
                      <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase">Summary</span>
                      <p className="text-sm text-slate-700 dark:text-slate-300 mt-1">{call.summaryText}</p>
                    </div>
                  )}
                  {call.transcriptText && (
                    <div className="mt-2 p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-white/5 h-24 overflow-y-auto custom-scrollbar">
                      <span className="text-[10px] font-bold text-slate-500 uppercase sticky top-0 bg-slate-50 dark:bg-slate-950 pb-1 block">
                        Full Transcript
                      </span>
                      <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-wrap mt-1">
                        {call.transcriptText}
                      </p>
                    </div>
                  )}
                  {!call.summaryText && !call.transcriptText && (
                    <span className="text-slate-500 italic text-xs">No text report available</span>
                  )}
                </td>
              </tr>
            ))}
            {filteredCalls.length === 0 && (
              <tr>
                <td colSpan={5} className="p-12 text-center text-slate-500">
                  <Phone className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                  No calls recorded for {selectedOrg.name}.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
