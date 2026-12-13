'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  Mail,
  MessageSquare,
  PhoneCall,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ALL_RECIPIENT_CATEGORIES } from '@/lib/crm/industryProfiles';
import { GoogleOneClickConnectButton } from '@/components/integrations/GoogleOneClickConnectButton';

type ReportPriority = 'CRITICAL' | 'IMPORTANT' | 'STANDARD';
type ReportExecMode = 'AUTO' | 'MANUAL';
type ReportChannel = 'CALL' | 'MESSAGE' | 'EMAIL';
type RecipientCategory = string;

interface CrmReportTask {
  id: string;
  title: string;
  details: string;
  recipientName: string;
  recipientPhone: string;
  recipientEmail: string;
  recipientType: RecipientCategory;
  queueType: 'URGENT_DOC' | 'CALLBACK' | 'GENERAL';
  priority: ReportPriority;
  mode: ReportExecMode;
  scheduledAt: string | null;
  channel: ReportChannel;
  requiresOtp: boolean;
  status: 'PENDING_APPROVAL' | 'SCHEDULED' | 'DISPATCHED';
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  contactId?: string | null;
}

interface ReportsHubData {
  isAdmin: boolean;
  autoReplyApproved: boolean;
  autoReplyApprovedBy: string | null;
  summary: {
    total: number;
    criticalCount: number;
    importantCount: number;
    standardCount: number;
    pendingApprovalCount: number;
  };
  urgentDocsQueue: CrmReportTask[];
  callbackQueue: CrmReportTask[];
  allReports: CrmReportTask[];
}

const PRIORITY_BADGE: Record<ReportPriority, { label: string; cls: string; dot: string }> = {
  CRITICAL: {
    label: 'Critical',
    cls: 'bg-rose-100 text-rose-800 border-rose-300',
    dot: 'bg-rose-600',
  },
  IMPORTANT: {
    label: 'Important',
    cls: 'bg-amber-100 text-amber-900 border-amber-300',
    dot: 'bg-amber-500',
  },
  STANDARD: {
    label: 'Standard',
    cls: 'bg-sky-100 text-sky-900 border-sky-300',
    dot: 'bg-sky-600',
  },
};

export function CrmReportsHub({
  onOpenContact,
  onCallPhone,
}: {
  onOpenContact: (contactId: string) => void;
  onCallPhone: (phone: string) => void;
}) {
  const [data, setData] = useState<ReportsHubData | null>(null);
  const [loading, setLoading] = useState(true);
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | ReportPriority>('ALL');
  const [toast, setToast] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showNewForm, setShowNewForm] = useState(false);
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [sectorLabel, setSectorLabel] = useState('IT, Software & SaaS');
  const [recipientTerm, setRecipientTerm] = useState('Client');
  const [defaultSubjects, setDefaultSubjects] = useState<string[]>([]);
  const [bookings, setBookings] = useState<
    Array<{
      id: string;
      googleEventId: string;
      htmlLink: string | null;
      title: string;
      startIso: string;
      personName: string;
      personPhone: string;
      personEmail: string;
      status: string;
      source: string;
      contactId?: string | null;
    }>
  >([]);
  const [rescheduleDrafts, setRescheduleDrafts] = useState<Record<string, string>>({});
  const [scheduleDrafts, setScheduleDrafts] = useState<
    Record<string, { mode: ReportExecMode; scheduledAt: string; channel: ReportChannel }>
  >({});

  const [newTask, setNewTask] = useState({
    title: '',
    details: '',
    recipientName: '',
    recipientPhone: '',
    recipientEmail: '',
    recipientType: 'Client' as RecipientCategory,
    queueType: 'URGENT_DOC' as 'URGENT_DOC' | 'CALLBACK' | 'GENERAL',
    priority: 'CRITICAL' as ReportPriority,
    mode: 'MANUAL' as ReportExecMode,
    scheduledAt: '',
    channel: 'CALL' as ReportChannel,
    requiresOtp: true,
  });

  const loadHub = useCallback(async () => {
    try {
      const [res, calRes] = await Promise.all([
        fetch('/api/crm/reports-hub', { cache: 'no-store' }),
        fetch('/api/org/calendar/config', { cache: 'no-store' }),
      ]);
      if (res.ok) {
        const json = (await res.json()) as ReportsHubData;
        setData(json);
      }
      if (calRes.ok) {
        const calJson = (await calRes.json()) as {
          isConnected?: boolean;
          industrySector?: string;
          industryProfile?: { recipientLabel?: string; defaultSubjects?: string[] };
          bookings?: typeof bookings;
        };
        setCalendarConnected(Boolean(calJson.isConnected));
        if (calJson.industrySector) setSectorLabel(calJson.industrySector);
        if (calJson.industryProfile?.recipientLabel) {
          const nextLabel = calJson.industryProfile.recipientLabel;
          setRecipientTerm(nextLabel);
          setNewTask((prev) =>
            prev.recipientType === 'Client' ? { ...prev, recipientType: nextLabel } : prev
          );
        }
        if (Array.isArray(calJson.industryProfile?.defaultSubjects)) {
          setDefaultSubjects(calJson.industryProfile.defaultSubjects);
        }
        if (Array.isArray(calJson.bookings)) setBookings(calJson.bookings);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHub();
    const timer = setInterval(() => void loadHub(), 15000);
    return () => clearInterval(timer);
  }, [loadHub]);

  const handleUpdateBooking = async (bookingId: string, action: 'RESCHEDULE' | 'CANCEL') => {
    const newStartIso = rescheduleDrafts[bookingId];
    if (action === 'RESCHEDULE' && !newStartIso) {
      setToast('Please choose a new Date & Time first.');
      return;
    }
    setBusyId(bookingId);
    try {
      const res = await fetch('/api/org/calendar/book', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId,
          action,
          newStartIso: action === 'RESCHEDULE' ? new Date(newStartIso).toISOString() : undefined,
        }),
      });
      const out = (await res.json()) as { ok?: boolean; error?: string };
      setToast(
        res.ok && out.ok
          ? `Google Calendar booking ${action === 'CANCEL' ? 'cancelled' : 'rescheduled'}.`
          : out.error || 'Could not update Google Calendar booking.'
      );
      await loadHub();
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAutoReply = async () => {
    if (!data) return;
    setBusyId('auto-reply-toggle');
    try {
      const res = await fetch('/api/crm/reports-hub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle-auto-reply',
          approved: !data.autoReplyApproved,
        }),
      });
      const out = (await res.json()) as { error?: string };
      if (!res.ok) {
        setToast(out.error || 'Could not update Auto-Reply approval.');
        return;
      }
      setToast(
        !data.autoReplyApproved
          ? 'Admin Auto-Reply approved for triaged cases.'
          : 'Admin Auto-Reply paused. Cases require manual approval.'
      );
      await loadHub();
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('create-task');
    try {
      const res = await fetch('/api/crm/reports-hub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create-task', task: newTask }),
      });
      const out = (await res.json()) as { error?: string };
      if (!res.ok) {
        setToast(out.error || 'Failed to create report task.');
        return;
      }
      setShowNewForm(false);
      setNewTask({
        title: '',
        details: '',
        recipientName: '',
        recipientPhone: '',
        recipientEmail: '',
        recipientType: 'Client',
        queueType: 'URGENT_DOC',
        priority: 'CRITICAL',
        mode: 'MANUAL',
        scheduledAt: '',
        channel: 'CALL',
        requiresOtp: true,
      });
      setToast('Report task queued for Admin approval.');
      await loadHub();
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveAndDispatch = async (task: CrmReportTask) => {
    const draft = scheduleDrafts[task.id];
    const mode = draft?.mode || task.mode;
    const scheduledAt = draft?.scheduledAt ?? task.scheduledAt ?? '';
    const channel = draft?.channel || task.channel;

    setBusyId(task.id);
    try {
      const res = await fetch('/api/crm/reports-hub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve-and-dispatch',
          taskId: task.id,
          task,
          mode,
          scheduledAt: mode === 'MANUAL' && scheduledAt ? scheduledAt : null,
          channel,
        }),
      });
      const out = (await res.json()) as { message?: string; error?: string };
      setToast(res.ok ? out.message || 'Approved and scheduled.' : out.error || 'Approval failed.');
      await loadHub();
    } finally {
      setBusyId(null);
    }
  };

  if (loading || !data) {
    return (
      <div className="crystal-glass-box rounded-3xl p-8 text-center text-sm font-bold text-purple-900/70">
        Loading Reports &amp; Operations Hub...
      </div>
    );
  }

  const filteredReports = data.allReports.filter(
    (r) => priorityFilter === 'ALL' || r.priority === priorityFilter
  );

  return (
    <section aria-label="CRM Reports and Operations Hub" className="space-y-6">
      {toast && (
        <div
          role="status"
          className="crystal-glass-box rounded-2xl px-4 py-3 text-xs font-bold text-purple-950 bg-purple-100/80 border border-purple-300 flex items-center justify-between"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-purple-800 hover:underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top Admin Auto-Reply Master Control + 4 KPI Cards (Image 2 Style) */}
      <div className="crystal-glass-box rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-purple-100 text-purple-800">
            <ShieldCheck className="w-3.5 h-3.5" /> {sectorLabel} • {recipientTerm} Operations • {calendarConnected ? 'Google Calendar Connected' : 'Calendar Not Linked'}
          </span>
          <h2 className="text-xl font-black text-[#1e1b4b] mt-1.5">
            Reports, Urgent Dispatches &amp; Callback Operations
          </h2>
          <p className="text-xs font-medium text-purple-950/70 mt-0.5">
            Confidential records require Mobile OTP verification before AI disclosure or document delivery.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            aria-pressed={data.autoReplyApproved}
            disabled={!data.isAdmin || busyId === 'auto-reply-toggle'}
            onClick={() => void handleToggleAutoReply()}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black inline-flex items-center gap-2 transition-all border ${
              data.autoReplyApproved
                ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                : 'bg-amber-50 text-amber-900 border-amber-300'
            } disabled:opacity-60`}
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {data.autoReplyApproved ? 'Admin Auto-Reply: Approved' : 'Approve Auto-Reply'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setShowNewForm((prev) => !prev)}
            className="px-4 py-2.5 rounded-2xl bg-purple-800 text-white text-xs font-black hover:bg-purple-900 inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>New Report / Task</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="crystal-glass-box rounded-3xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-full bg-rose-600 text-white flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-purple-950/70">Critical Priority</div>
            <div className="text-2xl font-black text-rose-700">{data.summary.criticalCount}</div>
          </div>
        </div>
        <div className="crystal-glass-box rounded-3xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-purple-950/70">Important Priority</div>
            <div className="text-2xl font-black text-amber-700">{data.summary.importantCount}</div>
          </div>
        </div>
        <div className="crystal-glass-box rounded-3xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-full bg-sky-600 text-white flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-purple-950/70">Standard Priority</div>
            <div className="text-2xl font-black text-sky-700">{data.summary.standardCount}</div>
          </div>
        </div>
        <div className="crystal-glass-box rounded-3xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-full bg-purple-700 text-white flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-purple-950/70">Pending Admin Approval</div>
            <div className="text-2xl font-black text-[#1e1b4b]">
              {data.summary.pendingApprovalCount}
            </div>
          </div>
        </div>
      </div>

      {/* New Report Task Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreateTask}
          className="crystal-glass-box rounded-3xl p-6 space-y-4 border border-purple-300"
        >
          <h3 className="text-base font-black text-[#1e1b4b]">
            Create Urgent Notice, Document Dispatch, or Callback Task
          </h3>
          {defaultSubjects.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-purple-950/60">Quick {recipientTerm} Subjects:</span>
              {defaultSubjects.map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setNewTask((prev) => ({ ...prev, title: subj }))}
                  className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-100 text-purple-900 hover:bg-purple-200 transition-colors"
                >
                  + {subj}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="rep-title" className="block text-xs font-bold text-purple-950/75 mb-1">
                Task / Document Title *
              </label>
              <input
                id="rep-title"
                required
                value={newTask.title}
                onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                placeholder={`e.g. ${defaultSubjects[0] || 'Urgent Notice / Document Dispatch'}`}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label htmlFor="rep-name" className="block text-xs font-bold text-purple-950/75 mb-1">
                {recipientTerm} Name
              </label>
              <input
                id="rep-name"
                value={newTask.recipientName}
                onChange={(e) => setNewTask({ ...newTask, recipientName: e.target.value })}
                placeholder={`${recipientTerm} Full Name`}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label htmlFor="rep-type" className="block text-xs font-bold text-purple-950/75 mb-1">
                Recipient Category
              </label>
              <select
                id="rep-type"
                value={newTask.recipientType}
                onChange={(e) =>
                  setNewTask({ ...newTask, recipientType: e.target.value as RecipientCategory })
                }
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                {Array.from(new Set([recipientTerm, ...ALL_RECIPIENT_CATEGORIES])).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="rep-phone" className="block text-xs font-bold text-purple-950/75 mb-1">
                Mobile Number (for OTP &amp; Call)
              </label>
              <input
                id="rep-phone"
                value={newTask.recipientPhone}
                onChange={(e) => setNewTask({ ...newTask, recipientPhone: e.target.value })}
                placeholder="98XXXXXXXX"
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label htmlFor="rep-email" className="block text-xs font-bold text-purple-950/75 mb-1">
                Email Address
              </label>
              <input
                id="rep-email"
                type="email"
                value={newTask.recipientEmail}
                onChange={(e) => setNewTask({ ...newTask, recipientEmail: e.target.value })}
                placeholder="recipient@example.com"
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label htmlFor="rep-queue" className="block text-xs font-bold text-purple-950/75 mb-1">
                Panel Queue
              </label>
              <select
                id="rep-queue"
                value={newTask.queueType}
                onChange={(e) =>
                  setNewTask({
                    ...newTask,
                    queueType: e.target.value as 'URGENT_DOC' | 'CALLBACK' | 'GENERAL',
                  })
                }
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="URGENT_DOC">Urgent Notices &amp; Docs</option>
                <option value="CALLBACK">Phone Callback Queue</option>
                <option value="GENERAL">General Report</option>
              </select>
            </div>
            <div>
              <label htmlFor="rep-prio" className="block text-xs font-bold text-purple-950/75 mb-1">
                Priority Color Tier
              </label>
              <select
                id="rep-prio"
                value={newTask.priority}
                onChange={(e) =>
                  setNewTask({ ...newTask, priority: e.target.value as ReportPriority })
                }
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="CRITICAL">Critical (Red)</option>
                <option value="IMPORTANT">Important (Amber)</option>
                <option value="STANDARD">Standard (Blue)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label htmlFor="rep-mode" className="block text-xs font-bold text-purple-950/75 mb-1">
                Schedule Mode
              </label>
              <select
                id="rep-mode"
                value={newTask.mode}
                onChange={(e) =>
                  setNewTask({ ...newTask, mode: e.target.value as ReportExecMode })
                }
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="AUTO">Auto (On-Time)</option>
                <option value="MANUAL">Manual (Custom Date &amp; Time)</option>
              </select>
            </div>
            {newTask.mode === 'MANUAL' && (
              <div>
                <label htmlFor="rep-dt" className="block text-xs font-bold text-purple-950/75 mb-1">
                  Date &amp; Time
                </label>
                <input
                  id="rep-dt"
                  type="datetime-local"
                  value={newTask.scheduledAt}
                  onChange={(e) => setNewTask({ ...newTask, scheduledAt: e.target.value })}
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold"
                />
              </div>
            )}
            <div>
              <label htmlFor="rep-ch" className="block text-xs font-bold text-purple-950/75 mb-1">
                Delivery Channel
              </label>
              <select
                id="rep-ch"
                value={newTask.channel}
                onChange={(e) =>
                  setNewTask({ ...newTask, channel: e.target.value as ReportChannel })
                }
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="CALL">AI / Phone Call</option>
                <option value="MESSAGE">Message (WhatsApp / SMS)</option>
                <option value="EMAIL">Email</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-bold text-[#1e1b4b] cursor-pointer">
            <input
              type="checkbox"
              checked={newTask.requiresOtp}
              onChange={(e) => setNewTask({ ...newTask, requiresOtp: e.target.checked })}
              className="rounded border-purple-300 text-purple-700"
            />
            Require Mobile OTP Verification before AI discloses or dispatches this confidential record
          </label>

          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="px-4 py-2 rounded-xl border border-purple-200 text-xs font-bold text-purple-900"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyId === 'create-task'}
              className="px-4 py-2 rounded-xl bg-purple-800 text-white text-xs font-black"
            >
              {busyId === 'create-task' ? 'Saving...' : 'Save to Reports Queue'}
            </button>
          </div>
        </form>
      )}

      {/* Panel 1 & Panel 2 Side by Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Panel 1: Urgent Notices & Document Dispatch */}
        <div className="crystal-glass-box rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
              <FileText className="w-4 h-4 text-rose-600" />
              Urgent Notices &amp; Document Dispatch ({data.urgentDocsQueue.length})
            </h3>
          </div>
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {data.urgentDocsQueue.length === 0 ? (
              <p className="text-xs text-purple-950/60 py-6 text-center">
                No urgent notices or documents pending.
              </p>
            ) : (
              data.urgentDocsQueue.slice(0, 8).map((item) => {
                const badge = PRIORITY_BADGE[item.priority];
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-white/80 border border-white/95 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${badge.cls}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                          {badge.label}
                        </span>
                        <span className="text-xs font-black text-[#1e1b4b] truncate">
                          {item.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-purple-950/65 mt-0.5 truncate">
                        {item.recipientType}: {item.recipientName} • {item.recipientPhone || item.recipientEmail || 'No contact'}
                        {item.requiresOtp ? ' • OTP Protected' : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleApproveAndDispatch(item)}
                      className="px-3 py-1.5 rounded-xl bg-purple-800 text-white text-[11px] font-black shrink-0 hover:bg-purple-900"
                    >
                      {item.status === 'PENDING_APPROVAL' ? 'Approve & Send' : 'Dispatch'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Panel 2: Phone Callback Queue */}
        <div className="crystal-glass-box rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-amber-600" />
              Phone Callback Queue ({data.callbackQueue.length})
            </h3>
          </div>
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {data.callbackQueue.length === 0 ? (
              <p className="text-xs text-purple-950/60 py-6 text-center">
                No pending phone callbacks.
              </p>
            ) : (
              data.callbackQueue.slice(0, 8).map((item) => {
                const badge = PRIORITY_BADGE[item.priority];
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-white/80 border border-white/95 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${badge.cls}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                          {badge.label}
                        </span>
                        <span className="text-xs font-black text-[#1e1b4b] truncate">
                          {item.recipientName}
                        </span>
                      </div>
                      <p className="text-[11px] text-purple-950/65 mt-0.5 truncate">
                        {item.recipientPhone || 'No phone'} — {item.title}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.recipientPhone && (
                        <button
                          type="button"
                          onClick={() => onCallPhone(item.recipientPhone)}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-black hover:bg-emerald-700"
                        >
                          Call Now
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleApproveAndDispatch(item)}
                        className="px-2.5 py-1.5 rounded-xl bg-purple-800 text-white text-[11px] font-black hover:bg-purple-900"
                      >
                        Queue AI
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Panel 3: Master Reports Table with Auto (On-Time) / Manual (Date & Time) + 3 Colors */}
      <div className="crystal-glass-box rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-black text-[#1e1b4b]">
            All Triaged Reports &amp; Action Scheduler
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'CRITICAL', 'IMPORTANT', 'STANDARD'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setPriorityFilter(tier)}
                className={`px-3 py-1 rounded-xl text-xs font-black border ${
                  priorityFilter === tier
                    ? 'bg-purple-800 text-white border-purple-900'
                    : 'bg-white/80 text-purple-900 border-purple-200'
                }`}
              >
                {tier === 'ALL' ? 'All Tiers' : PRIORITY_BADGE[tier].label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-purple-50/70 border-b border-purple-200 text-purple-950/70 uppercase">
              <tr>
                <th className="px-4 py-2.5 font-black">Recipient</th>
                <th className="px-4 py-2.5 font-black">Priority</th>
                <th className="px-4 py-2.5 font-black">Report / Subject</th>
                <th className="px-4 py-2.5 font-black">Mode &amp; Schedule</th>
                <th className="px-4 py-2.5 font-black">Channel</th>
                <th className="px-4 py-2.5 font-black">Status</th>
                <th className="px-4 py-2.5 font-black text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-900/10">
              {filteredReports.map((item) => {
                const badge = PRIORITY_BADGE[item.priority];
                const draft = scheduleDrafts[item.id] || {
                  mode: item.mode,
                  scheduledAt: item.scheduledAt ? item.scheduledAt.slice(0, 16) : '',
                  channel: item.channel,
                };
                return (
                  <tr key={item.id} className="hover:bg-white/50">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => item.contactId && onOpenContact(item.contactId)}
                        className="font-black text-[#1e1b4b] hover:underline text-left"
                      >
                        {item.recipientName}
                      </button>
                      <div className="text-[11px] text-purple-950/60">
                        {item.recipientType} • {item.recipientPhone || item.recipientEmail || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black border ${badge.cls}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <div className="font-bold text-[#1e1b4b] truncate">{item.title}</div>
                      <div className="text-[11px] text-purple-950/60 truncate">
                        {item.requiresOtp ? 'OTP Verified Access Only' : 'Public Notice'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <select
                          aria-label={`Schedule mode for ${item.recipientName}`}
                          value={draft.mode}
                          onChange={(e) =>
                            setScheduleDrafts({
                              ...scheduleDrafts,
                              [item.id]: { ...draft, mode: e.target.value as ReportExecMode },
                            })
                          }
                          className="rounded-lg border border-purple-200 bg-white px-2 py-1 text-[11px] font-bold"
                        >
                          <option value="AUTO">Auto (On-Time)</option>
                          <option value="MANUAL">Manual (Date &amp; Time)</option>
                        </select>
                        {draft.mode === 'MANUAL' && (
                          <input
                            aria-label={`Schedule date and time for ${item.recipientName}`}
                            type="datetime-local"
                            value={draft.scheduledAt}
                            onChange={(e) =>
                              setScheduleDrafts({
                                ...scheduleDrafts,
                                [item.id]: { ...draft, scheduledAt: e.target.value },
                              })
                            }
                            className="rounded-lg border border-purple-200 bg-white px-2 py-1 text-[11px]"
                          />
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Channel for ${item.recipientName}`}
                        value={draft.channel}
                        onChange={(e) =>
                          setScheduleDrafts({
                            ...scheduleDrafts,
                            [item.id]: { ...draft, channel: e.target.value as ReportChannel },
                          })
                        }
                        className="rounded-lg border border-purple-200 bg-white px-2 py-1 text-[11px] font-bold"
                      >
                        <option value="CALL">Call</option>
                        <option value="MESSAGE">Message</option>
                        <option value="EMAIL">Email</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          item.status === 'DISPATCHED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.status === 'SCHEDULED'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleApproveAndDispatch(item)}
                        className="px-3 py-1.5 rounded-xl bg-purple-800 text-white text-[11px] font-black hover:bg-purple-900 inline-flex items-center gap-1"
                      >
                        {draft.channel === 'CALL' ? (
                          <PhoneCall className="w-3 h-3" />
                        ) : draft.channel === 'MESSAGE' ? (
                          <MessageSquare className="w-3 h-3" />
                        ) : draft.channel === 'EMAIL' ? (
                          <Mail className="w-3 h-3" />
                        ) : (
                          <Calendar className="w-3 h-3" />
                        )}
                        <Send className="w-3 h-3" />
                        <span>{item.status === 'PENDING_APPROVAL' ? 'Approve' : 'Run'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Real-Time Google Calendar Bookings & AI Activity Monitor */}
      <div className="crystal-glass-box rounded-3xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-purple-700" />
            Real-Time Google Calendar Bookings &amp; AI Activity ({bookings.length})
          </h3>
          <span className="text-[11px] font-bold text-purple-950/65">
            Auto-refreshes every 15s • Edit or Reschedule directly
          </span>
        </div>
        {bookings.length === 0 ? (
          <div className="py-4 flex flex-col items-center gap-3 text-center">
            <p className="text-xs text-purple-950/60">
              {calendarConnected
                ? 'No Google Calendar appointments booked yet. Live AI bookings appear here automatically.'
                : 'Connect your Google account in 1 click to enable real-time Gmail & Google Calendar AI slot booking.'}
            </p>
            {!calendarConnected && (
              <GoogleOneClickConnectButton
                returnTo="/capabilities/customer-crm?view=reports"
                connected={calendarConnected}
              />
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {bookings.slice(0, 12).map((b) => (
              <div
                key={b.id}
                className="rounded-2xl bg-white/80 border border-white/95 p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-black text-[#1e1b4b]">
                    {b.personName} ({b.personPhone || b.personEmail || recipientTerm}) — {b.title}
                  </div>
                  <div className="text-[11px] text-purple-950/70">
                    {new Date(b.startIso).toLocaleString()} • {b.source} • Status: {b.status}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    aria-label={`Reschedule time for ${b.personName}`}
                    type="datetime-local"
                    value={rescheduleDrafts[b.id] || ''}
                    onChange={(e) =>
                      setRescheduleDrafts({ ...rescheduleDrafts, [b.id]: e.target.value })
                    }
                    className="rounded-xl border border-purple-200 bg-white px-2.5 py-1 text-[11px]"
                  />
                  <button
                    type="button"
                    disabled={busyId === b.id}
                    onClick={() => void handleUpdateBooking(b.id, 'RESCHEDULE')}
                    className="px-3 py-1.5 rounded-xl bg-purple-800 text-white text-[11px] font-black"
                  >
                    Reschedule
                  </button>
                  <button
                    type="button"
                    disabled={busyId === b.id || b.status === 'CANCELLED'}
                    onClick={() => void handleUpdateBooking(b.id, 'CANCEL')}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-[11px] font-black disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
