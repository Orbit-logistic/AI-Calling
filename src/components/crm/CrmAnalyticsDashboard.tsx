'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  PhoneCall,
  PhoneOutgoing,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';

interface GroupClient {
  contactId: string;
  name: string;
  phone: string | null;
  email: string | null;
  group: 'FOLLOW_UP' | 'URGENT';
  source: string;
  statusLabel: string;
}

interface DashboardPayload {
  industrySector?: string;
  industryProfile?: {
    label: string;
    recipientLabel: string;
    recipientPlural: string;
    bookingNoun: string;
  };
  kpis: {
    totalContacts: number;
    followUpCount: number;
    urgentAssignedCount: number;
    verifiedAndDocsCount: number;
  };
  funnel: Array<{ label: string; count: number }>;
  trend: Array<{ label: string; count: number }>;
  priorityStages: Array<{ label: string; count: number; color: string }>;
  sources: Array<{ label: string; count: number; color: string }>;
  followUpGroup: GroupClient[];
  urgentGroup: GroupClient[];
  upcomingTasks: Array<{
    id: string;
    title: string;
    dueDate: string;
    status: string;
    contactName: string | null;
  }>;
  autoSyncedCount: number;
}

export function CrmAnalyticsDashboard({
  searchQuery,
  onOpenContact,
  onCallPhone,
}: {
  searchQuery: string;
  onOpenContact: (contactId: string) => void;
  onCallPhone: (phone: string | null, name?: string) => void;
}) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [groupTab, setGroupTab] = useState<'FOLLOW_UP' | 'URGENT'>('FOLLOW_UP');
  const [toast, setToast] = useState<string | null>(null);

  const loadDashboard = async () => {
    try {
      const res = await fetch('/api/crm/dashboard-summary', { cache: 'no-store' });
      if (!res.ok) return;
      const json = (await res.json()) as DashboardPayload;
      setData(json);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const handleToggleTask = async (taskId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
    await fetch('/api/crm/reminders', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: taskId, status: nextStatus }),
    });
    await loadDashboard();
  };

  const handleQuickDispatch = async (client: GroupClient, mode: 'otp' | 'docs') => {
    setToast(null);
    if (mode === 'otp') {
      const res = await fetch('/api/org/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: client.phone || '',
          email: client.email,
          purpose: 'CRM Verification',
        }),
      });
      const out = (await res.json()) as { detail?: string };
      setToast(out.detail || `OTP sent to ${client.name}`);
    } else {
      const res = await fetch('/api/org/email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'manual_send_docs',
          phone: client.phone || '',
          email: client.email,
          documentQuery: client.name,
        }),
      });
      const out = (await res.json()) as { detail?: string };
      setToast(out.detail || `Dispatched files to ${client.name}`);
    }
  };

  if (loading || !data) {
    return (
      <div className="glass-frosted-card rounded-3xl p-8 text-center text-sm font-semibold text-purple-950/70">
        Loading Customer 360° Analytics Dashboard...
      </div>
    );
  }

  const q = searchQuery.trim().toLowerCase();
  const activeClients = (groupTab === 'FOLLOW_UP' ? data.followUpGroup : data.urgentGroup).filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      String(c.phone || '').includes(q) ||
      c.source.toLowerCase().includes(q)
  );

  const maxTrend = Math.max(1, ...data.trend.map((t) => t.count));
  const maxSource = Math.max(1, ...data.sources.map((s) => s.count));
  const totalStageCount = Math.max(
    1,
    data.priorityStages.reduce((acc, s) => acc + s.count, 0)
  );

  // Build SVG polyline points for trend chart
  const chartW = 360;
  const chartH = 120;
  const stepX = data.trend.length > 1 ? chartW / (data.trend.length - 1) : chartW;
  const trendPoints = data.trend.map((t, idx) => {
    const x = Math.round(idx * stepX);
    const y = Math.round(chartH - (t.count / maxTrend) * (chartH - 20) - 10);
    return { x, y, ...t };
  });
  const polyline = trendPoints.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPath =
    trendPoints.length > 0
      ? `M 0,${chartH} L ${trendPoints.map((p) => `${p.x},${p.y}`).join(' L ')} L ${chartW},${chartH} Z`
      : '';

  // Donut gradient
  const donutStops = data.priorityStages
    .reduce<{ pct: number; stops: string[] }>(
      (acc, s) => {
        const step = (s.count / totalStageCount) * 100;
        const nextPct = acc.pct + step;
        return {
          pct: nextPct,
          stops: [...acc.stops, `${s.color} ${acc.pct.toFixed(1)}% ${nextPct.toFixed(1)}%`],
        };
      },
      { pct: 0, stops: [] }
    )
    .stops.join(', ');

  const recipientLabel = data.industryProfile?.recipientLabel || 'Client';
  const recipientPlural = data.industryProfile?.recipientPlural || 'Clients';
  const sectorLabel = data.industryProfile?.label || data.industrySector || 'General Enterprise';

  return (
    <section aria-label="Customer CRM Analytics Dashboard" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full bg-purple-100 text-purple-900 border border-purple-200">
          {sectorLabel} &bull; {recipientLabel} Mode
        </span>
      </div>

      {toast && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Row 1: 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-frosted-card rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-purple-950/65">Total {recipientPlural}</div>
            <div className="text-2xl font-black text-[#1e1b4b]">{data.kpis.totalContacts}</div>
          </div>
        </div>

        <div className="glass-frosted-card rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
            <PhoneOutgoing className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-purple-950/65">Follow-Up Needed</div>
            <div className="text-2xl font-black text-[#1e1b4b]">{data.kpis.followUpCount}</div>
          </div>
        </div>

        <div className="glass-frosted-card rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-full bg-orange-500 text-white flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-purple-950/65">Urgent Assigned</div>
            <div className="text-2xl font-black text-[#1e1b4b]">{data.kpis.urgentAssignedCount}</div>
          </div>
        </div>

        <div className="glass-frosted-card rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-purple-950/65">OTP &amp; Docs Sent</div>
            <div className="text-2xl font-black text-[#1e1b4b]">{data.kpis.verifiedAndDocsCount}</div>
          </div>
        </div>
      </div>

      {/* Row 2: Client Action Pipeline Funnel + Engagement Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-frosted-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-[#1e1b4b]">{recipientLabel} Action Pipeline</h2>
            <Link
              href="/capabilities/ai-cold-calling"
              className="text-xs font-bold text-purple-700 hover:underline inline-flex items-center gap-1"
            >
              AI Cold Calling Queue <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="space-y-2 flex flex-col items-center">
            {data.funnel.map((stage, idx) => {
              const widths = ['w-full', 'w-[88%]', 'w-[76%]', 'w-[64%]', 'w-[52%]'];
              const colors = [
                'from-blue-600 to-blue-500',
                'from-purple-600 to-violet-600',
                'from-orange-500 to-amber-500',
                'from-indigo-600 to-indigo-500',
                'from-emerald-600 to-emerald-500',
              ];
              return (
                <div
                  key={stage.label}
                  className={`${widths[idx] || 'w-full'} bg-gradient-to-r ${colors[idx] || colors[0]} text-white rounded-xl py-2.5 px-4 flex items-center justify-between text-xs font-black shadow-sm`}
                >
                  <span>{stage.label}</span>
                  <span className="text-sm">{stage.count}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="glass-frosted-card rounded-3xl p-6 space-y-4">
          <h2 className="text-base font-black text-[#1e1b4b]">Call &amp; Engagement Overview</h2>
          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${chartW} ${chartH + 24}`}
              className="w-full h-44"
              role="img"
              aria-label="Monthly call and engagement trend chart"
            >
              <defs>
                <linearGradient id="crmTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {areaPath && <path d={areaPath} fill="url(#crmTrendFill)" />}
              {polyline && (
                <polyline
                  fill="none"
                  stroke="#7c3aed"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={polyline}
                />
              )}
              {trendPoints.map((p) => (
                <g key={p.label}>
                  <circle cx={p.x} cy={p.y} r="4.5" fill="#ffffff" stroke="#7c3aed" strokeWidth="2.5" />
                  <text
                    x={p.x}
                    y={chartH + 18}
                    textAnchor="middle"
                    className="fill-slate-600 text-[10px] font-bold"
                  >
                    {p.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>
      </div>

      {/* Row 3: Priority Groups Donut + Contact Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-frosted-card rounded-3xl p-6 space-y-4">
          <h2 className="text-base font-black text-[#1e1b4b]">Clients by Action Stage</h2>
          <div className="flex flex-wrap items-center justify-around gap-6">
            <div
              className="w-36 h-36 rounded-full flex items-center justify-center relative shrink-0"
              style={{
                background: `conic-gradient(${donutStops || '#cbd5e1 0% 100%'})`,
              }}
              role="img"
              aria-label="Client action stages donut chart"
            >
              <div className="w-24 h-24 rounded-full bg-white flex flex-col items-center justify-center shadow-inner">
                <span className="text-xl font-black text-[#1e1b4b]">{data.kpis.totalContacts}</span>
                <span className="text-[10px] font-bold text-slate-500">{recipientPlural}</span>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              {data.priorityStages.map((s) => (
                <div key={s.label} className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-2 font-bold text-[#1e1b4b]">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    {s.label}
                  </span>
                  <span className="font-black text-slate-700">{s.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="glass-frosted-card rounded-3xl p-6 space-y-4">
          <h2 className="text-base font-black text-[#1e1b4b]">{recipientLabel} Sources</h2>
          <div className="space-y-3">
            {data.sources.map((src) => {
              const pct = Math.round((src.count / maxSource) * 100);
              return (
                <div key={src.label} className="grid grid-cols-12 items-center gap-3 text-xs">
                  <span className="col-span-4 font-bold text-[#1e1b4b] truncate">{src.label}</span>
                  <div className="col-span-6 h-3 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${Math.max(4, pct)}%`, backgroundColor: src.color }}
                    />
                  </div>
                  <span className="col-span-2 text-right font-black text-slate-700">{src.count}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 4: Follow-Up & Urgent Client Groups (Auto-Synced to AI Cold Calling) + Upcoming Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-frosted-card rounded-3xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-[#1e1b4b]">
                Priority {recipientLabel} Groups (Auto-Synced to AI Cold Calling)
              </h2>
              <p className="text-xs text-purple-950/65">
                Important Follow-Up &amp; Urgent {recipientPlural.toLowerCase()} are queued automatically for AI Cold Calling.
              </p>
            </div>
            <div className="flex items-center gap-1 bg-white/80 border border-purple-200 rounded-xl p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setGroupTab('FOLLOW_UP')}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  groupTab === 'FOLLOW_UP' ? 'bg-purple-700 text-white' : 'text-purple-900'
                }`}
              >
                Follow-Up ({data.followUpGroup.length})
              </button>
              <button
                type="button"
                onClick={() => setGroupTab('URGENT')}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  groupTab === 'URGENT' ? 'bg-rose-600 text-white' : 'text-purple-900'
                }`}
              >
                Urgent Assigned ({data.urgentGroup.length})
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-purple-900/10 text-[11px] uppercase text-purple-950/60">
                  <th className="py-2 pr-3">{recipientLabel}</th>
                  <th className="py-2 pr-3">Source</th>
                  <th className="py-2 pr-3">Stage</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {activeClients.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      No clients in this group yet.
                    </td>
                  </tr>
                ) : (
                  activeClients.map((client) => (
                    <tr
                      key={client.contactId}
                      className="border-b border-purple-900/5 last:border-0 hover:bg-white/60"
                    >
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => onOpenContact(client.contactId)}
                          className="font-bold text-[#1e1b4b] hover:underline text-left"
                        >
                          {client.name}
                        </button>
                        <div className="text-[11px] text-slate-500">{client.phone || client.email || '—'}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-700">{client.source}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            client.group === 'URGENT'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {client.statusLabel}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {client.phone && (
                            <button
                              type="button"
                              onClick={() => onCallPhone(client.phone, client.name)}
                              aria-label={`Call ${client.name}`}
                              className="px-2 py-1 rounded-lg bg-purple-700 text-white text-[10px] font-bold hover:bg-purple-600 inline-flex items-center gap-1"
                            >
                              <PhoneCall className="w-3 h-3" /> Call
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleQuickDispatch(client, 'otp')}
                            aria-label={`Send OTP to ${client.name}`}
                            className="px-2 py-1 rounded-lg bg-white border border-purple-200 text-purple-900 text-[10px] font-bold hover:bg-purple-50"
                          >
                            OTP
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleQuickDispatch(client, 'docs')}
                            aria-label={`Send file to ${client.name}`}
                            className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-500 inline-flex items-center gap-1"
                          >
                            <Send className="w-3 h-3" /> File
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 glass-frosted-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-[#1e1b4b]">Upcoming Follow-Up Tasks</h2>
            <Link href="/capabilities/customer-crm?view=reminder" className="text-xs font-bold text-purple-700 hover:underline">
              View All
            </Link>
          </div>
          <div className="space-y-2.5">
            {data.upcomingTasks.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No follow-up tasks scheduled yet.</p>
            ) : (
              data.upcomingTasks.map((task) => {
                const done = task.status === 'COMPLETED';
                return (
                  <label
                    key={task.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-white/75 border border-white/90 px-3.5 py-2.5 text-xs cursor-pointer hover:bg-white"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => void handleToggleTask(task.id, task.status)}
                        className="rounded border-purple-300 text-purple-700"
                      />
                      <span className={`font-bold truncate ${done ? 'line-through text-slate-400' : 'text-[#1e1b4b]'}`}>
                        {task.title}
                        {task.contactName ? ` (${task.contactName})` : ''}
                      </span>
                    </span>
                    <span className="text-[11px] font-semibold text-purple-800 shrink-0">
                      {new Date(task.dueDate).toLocaleDateString()}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
