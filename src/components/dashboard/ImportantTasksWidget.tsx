'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FolderKanban,
  Phone,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

interface RecordEvent {
  id: string;
  eventType: string;
  fromDept?: string | null;
  toDept?: string | null;
  actorType: string;
  note?: string | null;
  createdAt: string;
}

interface PriorityTaskRow {
  id: string;
  title: string;
  phone?: string | null;
  stage: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assignedDept: string;
  assignedUserId?: string | null;
  slaDueAt?: string | null;
  isSlaBreached?: boolean;
  isSlaDueSoon?: boolean;
  metadataJson?: Record<string, unknown> | null;
  events?: RecordEvent[];
  createdAt: string;
}

interface PriorityTasksResponse {
  ok: boolean;
  industryType: string;
  industryConfig: {
    label: string;
    recipientLabel: string;
    stages: string[];
    kpis: { key: string; label: string }[];
  };
  departments: string[];
  slaEscalationsCount: number;
  userScope: {
    role: string;
    department: string | null;
    deptScoped: boolean;
    allowedPermissions: string[];
    canForward: boolean;
    canResolve: boolean;
  };
  tasks: PriorityTaskRow[];
}

function priorityStyle(priority: string) {
  switch (priority) {
    case 'urgent':
      return 'bg-rose-600/15 text-rose-800 border-rose-500/35 dark:bg-rose-500/20 dark:text-rose-200';
    case 'high':
      return 'bg-amber-500/15 text-amber-800 border-amber-500/35 dark:bg-amber-500/20 dark:text-amber-200';
    case 'low':
      return 'bg-slate-500/10 text-slate-700 border-slate-400/30 dark:text-slate-300';
    default:
      return 'bg-indigo-500/12 text-indigo-800 border-indigo-400/30 dark:text-indigo-200';
  }
}

function formatSlaLabel(slaIso?: string | null, isBreached?: boolean, isDueSoon?: boolean) {
  if (!slaIso) return 'No SLA';
  const diffMin = Math.round((new Date(slaIso).getTime() - Date.now()) / 60000);
  if (isBreached || diffMin < 0) {
    const overdueMin = Math.abs(diffMin);
    return overdueMin >= 60 ? `Overdue ${Math.round(overdueMin / 60)}h` : `Overdue ${overdueMin}m`;
  }
  if (diffMin < 60) return `Due in ${diffMin}m${isDueSoon ? ' (SLA Alert)' : ''}`;
  const hrs = Math.round(diffMin / 60);
  return `Due in ${hrs}h${isDueSoon ? ' (SLA Alert)' : ''}`;
}

export function ImportantTasksWidget() {
  const [data, setData] = useState<PriorityTasksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAllQueue, setShowAllQueue] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState('');

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboard/priority-tasks?all=${showAllQueue ? '1' : '0'}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const json = (await res.json()) as PriorityTasksResponse;
      if (json.ok) setData(json);
    } finally {
      setLoading(false);
    }
  }, [showAllQueue]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const handleForward = async (recordId: string, toDept: string) => {
    if (!toDept) return;
    setBusyId(recordId);
    setStatusNote('');
    try {
      const res = await fetch('/api/dashboard/priority-tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recordId, action: 'forward', toDept }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setStatusNote(json.error || 'Could not forward task.');
        return;
      }
      setStatusNote(`Forwarded to ${toDept}.`);
      await loadTasks();
    } finally {
      setBusyId(null);
    }
  };

  const handleResolve = async (recordId: string) => {
    setBusyId(recordId);
    setStatusNote('');
    try {
      const resolvedStage =
        data?.industryConfig.stages[data.industryConfig.stages.length - 1] || 'Resolved';
      const res = await fetch('/api/dashboard/priority-tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recordId, action: 'update_stage', stage: resolvedStage }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setStatusNote(json.error || 'Could not update task.');
        return;
      }
      setStatusNote(`Marked as ${resolvedStage}.`);
      await loadTasks();
    } finally {
      setBusyId(null);
    }
  };

  const tasks = data?.tasks || [];
  const departments = data?.departments || [];
  const scope = data?.userScope;

  return (
    <section
      aria-label="Important Tasks and Auto-Routed Queue"
      className="glass-frosted-card rounded-3xl overflow-hidden border border-purple-300/40"
    >
      <div className="p-6 border-b border-purple-950/10 dark:border-white/10 bg-white/35 dark:bg-white/5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-purple-700 to-rose-600 text-white flex items-center justify-center shadow shrink-0">
            <FolderKanban className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-black text-[#1e1b4b] dark:text-white">
                Important Tasks &amp; Auto-Routed Queue
              </h2>
              {data?.industryConfig.label && (
                <span className="px-2.5 py-0.5 rounded-full bg-purple-700/12 border border-purple-700/20 text-[11px] font-bold text-purple-900 dark:text-purple-200 inline-flex items-center gap-1">
                  <Building2 className="w-3 h-3" />
                  {data.industryConfig.label}
                </span>
              )}
              {(data?.slaEscalationsCount ?? 0) > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-rose-600/15 border border-rose-500/30 text-[11px] font-black text-rose-800 dark:text-rose-200 inline-flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  {data?.slaEscalationsCount} SLA Alerts (&lt;2h)
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-purple-950/65 dark:text-purple-200/70 mt-0.5">
              {scope?.deptScoped
                ? `Scoped view: showing only records assigned to your department (${scope.department || 'Unassigned'}).`
                : 'Supervisor/Admin view: full organization routed cases, priority SLA alerts & department forwarding.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Filter routed queue"
            className="inline-flex rounded-xl bg-white/75 dark:bg-white/10 p-1 border border-purple-300/30"
          >
            <button
              type="button"
              onClick={() => setShowAllQueue(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                !showAllQueue
                  ? 'bg-[#4c1d95] text-white'
                  : 'text-purple-950/75 dark:text-purple-100 hover:bg-white/50'
              }`}
            >
              Priority &amp; SLA Alerts
            </button>
            <button
              type="button"
              onClick={() => setShowAllQueue(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                showAllQueue
                  ? 'bg-[#4c1d95] text-white'
                  : 'text-purple-950/75 dark:text-purple-100 hover:bg-white/50'
              }`}
            >
              All Routed Queue
            </button>
          </div>

          <button
            type="button"
            onClick={() => void loadTasks()}
            aria-label="Refresh priority queue"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/80 dark:bg-white/10 border border-purple-300/35 text-xs font-bold text-[#1e1b4b] dark:text-white hover:bg-white"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {statusNote && (
        <div
          role="status"
          className="mx-6 mt-4 rounded-xl bg-purple-700/10 border border-purple-400/30 px-3.5 py-2 text-xs font-bold text-purple-900 dark:text-purple-100"
        >
          {statusNote}
        </div>
      )}

      <div className="p-6">
        {loading && !data ? (
          <div className="py-8 text-center text-xs font-semibold text-purple-950/60">
            Loading department queue...
          </div>
        ) : tasks.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <ShieldCheck className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="text-sm font-bold text-[#1e1b4b] dark:text-white">
              {showAllQueue ? 'No routed department records yet.' : 'No urgent or SLA-due tasks right now.'}
            </p>
            <p className="text-xs text-purple-950/60 dark:text-purple-200/70">
              Incoming AI calls automatically classify keywords into department queues and appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {tasks.map((task) => {
              const latestEvent = task.events?.[0];
              const isResolved = /resolved|closed|delivered|completed|settled|restored|admitted|deployed/i.test(
                task.stage
              );
              return (
                <div
                  key={task.id}
                  className="rounded-2xl bg-white/75 dark:bg-white/10 border border-white/90 dark:border-white/15 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${priorityStyle(
                          task.priority
                        )}`}
                      >
                        {task.priority}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-purple-700/12 text-purple-900 dark:text-purple-100 text-[11px] font-bold">
                        {task.assignedDept}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-purple-200 text-[#1e1b4b] text-[10px] font-bold">
                        {task.stage}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                          task.isSlaBreached
                            ? 'text-rose-700 dark:text-rose-300'
                            : task.isSlaDueSoon
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-purple-950/65 dark:text-purple-200/70'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        {formatSlaLabel(task.slaDueAt, task.isSlaBreached, task.isSlaDueSoon)}
                      </span>
                    </div>

                    <div className="font-bold text-sm text-[#1e1b4b] dark:text-white truncate">
                      {task.title}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-purple-950/70 dark:text-purple-200/75">
                      {task.phone && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Phone className="w-3 h-3" />
                          {task.phone}
                        </span>
                      )}
                      {latestEvent && (
                        <span className="inline-flex items-center gap-1 text-[11px]">
                          <ArrowRight className="w-3 h-3" />
                          {latestEvent.note || `${latestEvent.eventType} -> ${latestEvent.toDept || ''}`}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {scope?.canForward && departments.length > 0 && (
                      <select
                        aria-label={`Forward ${task.title} to department`}
                        disabled={busyId === task.id}
                        defaultValue=""
                        onChange={(e) => {
                          const val = e.target.value;
                          e.target.value = '';
                          if (val && val !== task.assignedDept) {
                            void handleForward(task.id, val);
                          }
                        }}
                        className="rounded-xl border border-purple-300/50 bg-white px-3 py-1.5 text-xs font-bold text-[#1e1b4b] focus:outline-none focus:ring-2 focus:ring-purple-600"
                      >
                        <option value="" disabled>
                          Forward to Dept...
                        </option>
                        {departments.map((d) => (
                          <option key={d} value={d} disabled={d === task.assignedDept}>
                            {d === task.assignedDept ? `${d} (Current)` : `→ ${d}`}
                          </option>
                        ))}
                      </select>
                    )}

                    {scope?.canResolve && !isResolved && (
                      <button
                        type="button"
                        disabled={busyId === task.id}
                        onClick={() => void handleResolve(task.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
