'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  Link2,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { Button } from '@/components/Button';

interface QueueTask {
  id: string;
  title: string;
  phone?: string | null;
  stage: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assignedDept: string;
  slaDueAt?: string | null;
  isSlaBreached?: boolean;
  isSlaDueSoon?: boolean;
  metadataJson?: Record<string, unknown> | null;
  createdAt: string;
}

interface StaffMemberItem {
  id: string;
  name: string;
  designation: string;
  department: string;
  email?: string | null;
  whatsappPhone?: string | null;
  notifyEmail?: boolean;
  notifyWhatsapp?: boolean;
  pbxExtension?: string | null;
  schedules: Array<{
    id: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    slotMinutes: number;
  }>;
}

interface AppointmentItem {
  id: string;
  staffId: string;
  callerName: string;
  callerPhone?: string | null;
  purpose: string;
  startAt: string;
  endAt: string;
  status: string;
  source: string;
  googleEventId?: string | null;
  calendarSyncStatus: string;
  staff?: { id: string; name: string; designation: string; department: string };
}

interface UpcomingEventItem {
  id: string;
  title: string;
  startIso: string;
  endIso: string;
  htmlLink?: string | null;
  location?: string | null;
}

interface ExtensionOption {
  extensionNumber: string;
  label: string;
  department: string | null;
  assignedName: string | null;
}

interface SlotOption {
  startIso: string;
  endIso: string;
  label: string;
}

interface TabDef {
  id: string;
  label: string;
  match: (t: QueueTask) => boolean;
}

function getCategoryTabs(industryType: string): TabDef[] {
  if (industryType === 'government_services') {
    return [
      { id: 'all', label: 'All', match: () => true },
      {
        id: 'sifaris',
        label: 'Sifaris / Darta',
        match: (t) => /दर्ता|सिफारिस|sifaris|darta/i.test(`${t.assignedDept} ${t.title}`),
      },
      {
        id: 'gunaso',
        label: 'Gunaso',
        match: (t) => /गुनासो|सूचना|complaint|gunaso/i.test(`${t.assignedDept} ${t.title}`),
      },
      {
        id: 'revenue',
        label: 'Revenue',
        match: (t) => /राजस्व|कर|tax|revenue|billing/i.test(`${t.assignedDept} ${t.title}`),
      },
      {
        id: 'escalations',
        label: 'Escalations',
        match: (t) =>
          t.priority === 'urgent' || t.priority === 'high' || Boolean(t.isSlaBreached || t.isSlaDueSoon),
      },
    ];
  }
  if (industryType === 'healthcare_hospitals') {
    return [
      { id: 'all', label: 'All', match: () => true },
      { id: 'opd', label: 'OPD', match: (t) => /opd|appointment|doctor/i.test(`${t.assignedDept} ${t.title}`) },
      {
        id: 'emergency',
        label: 'Emergency',
        match: (t) => t.priority === 'urgent' || /emergency|triage/i.test(t.assignedDept),
      },
      { id: 'lab', label: 'Lab', match: (t) => /lab|report/i.test(`${t.assignedDept} ${t.title}`) },
      { id: 'billing', label: 'Billing', match: (t) => /bill|cash|payment/i.test(t.assignedDept) },
    ];
  }
  return [
    { id: 'all', label: 'All', match: () => true },
    { id: 'orders', label: 'Orders', match: (t) => /order|sales|dispatch|inquiry/i.test(`${t.assignedDept} ${t.title}`) },
    { id: 'complaints', label: 'Complaints', match: (t) => /complaint|support|return|urgent/i.test(`${t.assignedDept} ${t.title}`) || t.priority === 'urgent' },
    { id: 'solutions', label: 'Solutions', match: (t) => /resolved|completed|closed|delivered/i.test(t.stage) },
    { id: 'bookings', label: 'Bookings', match: (t) => /book|appointment|visit/i.test(`${t.stage} ${t.title}`) },
  ];
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function DashboardActionRow({
  onIndustryDetected,
}: {
  onIndustryDetected?: (info: { industryType: string; tasks: QueueTask[] }) => void;
}) {
  // Left Box: Category Queue
  const [industryType, setIndustryType] = useState<string>('others');
  const [industryLabel, setIndustryLabel] = useState<string>('Workspace');
  const [tasks, setTasks] = useState<QueueTask[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [deptScoped, setDeptScoped] = useState(false);
  const [canForward, setCanForward] = useState(true);
  const [activeCatTab, setActiveCatTab] = useState('all');
  const [queueStatus, setQueueStatus] = useState('');

  // Forward Modal
  const [forwardingTask, setForwardingTask] = useState<QueueTask | null>(null);
  const [forwardDept, setForwardDept] = useState('');
  const [forwardNote, setForwardNote] = useState('');
  const [forwardingBusy, setForwardingBusy] = useState(false);

  // Right Box: Schedule & Google Calendar
  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [staffMembers, setStaffMembers] = useState<StaffMemberItem[]>([]);
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<UpcomingEventItem[]>([]);
  const [extensions, setExtensions] = useState<ExtensionOption[]>([]);
  const [syncingKb, setSyncingKb] = useState(false);
  const [kbBadgeText, setKbBadgeText] = useState('Sync to AI KB');

  // + New Schedule Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'recurring' | 'book' | 'logs'>('recurring');
  const [drawerError, setDrawerError] = useState('');
  const [drawerBusy, setDrawerBusy] = useState(false);
  const [alertLogs, setAlertLogs] = useState<
    Array<{
      id: string;
      eventType: string;
      department: string | null;
      recipientName: string | null;
      channel: string;
      destination: string;
      status: string;
      error: string | null;
      createdAt: string;
    }>
  >([]);

  // Recurring staff schedule form
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffName, setStaffName] = useState('');
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffWhatsapp, setStaffWhatsapp] = useState('');
  const [staffNotifyEmail, setStaffNotifyEmail] = useState(true);
  const [staffNotifyWhatsapp, setStaffNotifyWhatsapp] = useState(true);
  const [pbxExtension, setPbxExtension] = useState('');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([0, 1, 2, 3, 4, 5]);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('16:00');
  const [slotMinutes, setSlotMinutes] = useState('30');

  // Book appointment form
  const [bookStaffId, setBookStaffId] = useState('');
  const [bookDate, setBookDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [freeSlots, setFreeSlots] = useState<SlotOption[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlotIso, setSelectedSlotIso] = useState('');
  const [callerName, setCallerName] = useState('');
  const [callerPhone, setCallerPhone] = useState('');
  const [purpose, setPurpose] = useState('');
  const [conflictAlternatives, setConflictAlternatives] = useState<SlotOption[]>([]);

  const loadAll = useCallback(async () => {
    try {
      const [tasksRes, schedRes] = await Promise.all([
        fetch('/api/dashboard/priority-tasks?all=1', { cache: 'no-store' }),
        fetch('/api/appointments/schedules', { cache: 'no-store' }),
      ]);
      if (tasksRes.ok) {
        const tJson = await tasksRes.json();
        if (tJson.ok) {
          const ind = String(tJson.industryType || 'others');
          const taskList = Array.isArray(tJson.tasks) ? tJson.tasks : [];
          setIndustryType(ind);
          setIndustryLabel(tJson.industryConfig?.label || 'Workspace');
          setTasks(taskList);
          setDepartments(Array.isArray(tJson.departments) ? tJson.departments : []);
          setDeptScoped(Boolean(tJson.userScope?.deptScoped));
          setCanForward(Boolean(tJson.userScope?.canForward ?? true));
          onIndustryDetected?.({ industryType: ind, tasks: taskList });
        }
      }
      if (schedRes.ok) {
        const sJson = await schedRes.json();
        if (sJson.ok) {
          setGoogleConnected(Boolean(sJson.googleConnected));
          setGoogleEmail(sJson.googleEmail || null);
          const staff = Array.isArray(sJson.staffMembers) ? sJson.staffMembers : [];
          setStaffMembers(staff);
          setAppointments(Array.isArray(sJson.appointments) ? sJson.appointments : []);
          setUpcomingEvents(Array.isArray(sJson.upcomingGoogleEvents) ? sJson.upcomingGoogleEvents : []);
          setExtensions(Array.isArray(sJson.extensions) ? sJson.extensions : []);
          if (staff.length > 0 && !bookStaffId) {
            setBookStaffId(staff[0].id);
          }
        }
      }
    } catch {
      // ignore transient load failure
    }
  }, [bookStaffId, onIndustryDetected]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!drawerOpen && !forwardingTask) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setForwardingTask(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, forwardingTask]);

  const loadAvailability = useCallback(async (sId: string, dYmd: string) => {
    if (!sId || !dYmd) return;
    setLoadingSlots(true);
    try {
      const res = await fetch(
        `/api/appointments/availability?staffId=${encodeURIComponent(sId)}&date=${encodeURIComponent(dYmd)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const data = await res.json();
        const slots = Array.isArray(data.availableSlots) ? data.availableSlots : [];
        setFreeSlots(slots);
        setSelectedSlotIso(slots[0]?.startIso || '');
      }
    } finally {
      setLoadingSlots(false);
    }
  }, []);

  useEffect(() => {
    if (drawerOpen && drawerTab === 'book' && bookStaffId && bookDate) {
      void loadAvailability(bookStaffId, bookDate);
    }
  }, [drawerOpen, drawerTab, bookStaffId, bookDate, loadAvailability]);

  const categoryTabs = useMemo(() => getCategoryTabs(industryType), [industryType]);
  const currentTab = categoryTabs.find((t) => t.id === activeCatTab) || categoryTabs[0];
  const filteredTasks = useMemo(
    () => tasks.filter((t) => currentTab.match(t)).slice(0, 8),
    [tasks, currentTab]
  );

  const handleConfirmForward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forwardingTask || !forwardDept) return;
    setForwardingBusy(true);
    try {
      const res = await fetch('/api/dashboard/priority-tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recordId: forwardingTask.id,
          action: 'forward',
          toDept: forwardDept,
          note: forwardNote.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setQueueStatus(json.error || 'Could not forward record.');
        return;
      }
      setQueueStatus(`Forwarded "${forwardingTask.title}" to ${forwardDept}.`);
      setForwardingTask(null);
      setForwardNote('');
      await loadAll();
    } finally {
      setForwardingBusy(false);
    }
  };

  const handleSyncToKb = async () => {
    setSyncingKb(true);
    try {
      const res = await fetch('/api/appointments/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'SYNC_KB' }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setKbBadgeText(`AI KB Synced (${json.eventCount})`);
      }
    } finally {
      setSyncingKb(false);
    }
  };

  const handleSaveRecurringSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setDrawerError('');
    setDrawerBusy(true);
    try {
      const res = await fetch('/api/appointments/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'RECURRING_STAFF',
          ...(editingStaffId ? { staffId: editingStaffId } : {}),
          name: staffName,
          designation,
          department: department || departments[0] || 'General Desk',
          email: staffEmail || null,
          whatsappPhone: staffWhatsapp || null,
          notifyEmail: staffNotifyEmail,
          notifyWhatsapp: staffNotifyWhatsapp,
          pbxExtension: pbxExtension || null,
          daysOfWeek,
          startTime,
          endTime,
          slotMinutes: Number(slotMinutes) || 30,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setDrawerError(json.error || 'Failed to save staff schedule.');
        return;
      }
      setEditingStaffId(null);
      setStaffName('');
      setDesignation('');
      setStaffEmail('');
      setStaffWhatsapp('');
      setPbxExtension('');
      setKbBadgeText('AI KB Synced');
      setDrawerOpen(false);
      await loadAll();
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    setDrawerError('');
    setConflictAlternatives([]);
    if (!bookStaffId || !selectedSlotIso) {
      setDrawerError('Please pick a staff member and an available slot.');
      return;
    }
    setDrawerBusy(true);
    try {
      const res = await fetch('/api/appointments/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'ONE_OFF_APPOINTMENT',
          staffId: bookStaffId,
          callerName,
          callerPhone: callerPhone || null,
          purpose,
          startIso: selectedSlotIso,
        }),
      });
      const json = await res.json();
      if (res.status === 409) {
        setDrawerError(json.error || 'Time slot conflict detected.');
        setConflictAlternatives(Array.isArray(json.alternativeSlots) ? json.alternativeSlots : []);
        return;
      }
      if (!res.ok || !json.ok) {
        setDrawerError(json.error || 'Failed to confirm appointment.');
        return;
      }
      setCallerName('');
      setCallerPhone('');
      setPurpose('');
      setKbBadgeText('AI KB Synced');
      setDrawerOpen(false);
      await loadAll();
    } finally {
      setDrawerBusy(false);
    }
  };

  const toggleDay = (d: number) => {
    setDaysOfWeek((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  return (
    <section aria-label="Category Queue and Google Calendar Schedules" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* LEFT: Dynamic Industry Category Queue Box */}
      <div className="lg:col-span-6 glass-frosted-card rounded-3xl overflow-hidden flex flex-col border border-purple-300/35">
        <div className="p-5 border-b border-purple-950/10 dark:border-white/10 bg-white/35 dark:bg-white/5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-[#1e1b4b] dark:text-white flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-purple-700" />
              Category Queue ({industryLabel})
            </h2>
            <p className="text-[11px] font-medium text-purple-950/65 dark:text-purple-200/70">
              {deptScoped
                ? 'Scoped to your assigned department.'
                : 'Cross-department queue with instant Forward to Dept & audit trail.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            aria-label="Refresh category queue"
            className="p-2 rounded-xl bg-white/75 border border-purple-200 text-purple-900 hover:bg-white"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Industry queue categories"
          className="px-5 pt-3 flex flex-wrap gap-1.5 border-b border-purple-950/10 pb-3 bg-white/20"
        >
          {categoryTabs.map((tab) => {
            const count = tasks.filter((t) => tab.match(t)).length;
            const active = currentTab.id === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveCatTab(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  active
                    ? 'bg-purple-700 text-white shadow-sm'
                    : 'bg-white/75 text-purple-950 hover:bg-white border border-purple-200/60'
                }`}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>

        {queueStatus && (
          <div role="status" aria-live="polite" className="mx-5 mt-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800">
            {queueStatus}
          </div>
        )}

        <div className="divide-y divide-purple-950/10 flex-1 max-h-80 overflow-y-auto">
          {filteredTasks.length === 0 ? (
            <div className="p-8 text-center text-xs font-medium text-purple-950/60">
              No routed records in this category yet.
            </div>
          ) : (
            filteredTasks.map((task) => (
              <div key={task.id} className="p-4 flex items-center justify-between gap-3 hover:bg-white/40 transition-colors">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-black text-[#1e1b4b] truncate">{task.title}</span>
                    {(task.priority === 'urgent' || task.isSlaBreached) && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black inline-flex items-center gap-0.5">
                        <AlertTriangle className="w-2.5 h-2.5" /> Urgent
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-semibold text-purple-900/75 flex flex-wrap gap-2">
                    <span>Dept: {task.assignedDept}</span>
                    <span>• Stage: {task.stage}</span>
                    {task.phone && <span className="font-mono">• {task.phone}</span>}
                  </div>
                </div>
                {canForward && (
                  <button
                    type="button"
                    onClick={() => {
                      setForwardingTask(task);
                      setForwardDept(
                        departments.find((d) => d !== task.assignedDept) || departments[0] || ''
                      );
                    }}
                    className="shrink-0 px-3 py-1.5 rounded-xl bg-white border border-purple-200 text-purple-900 text-[11px] font-extrabold hover:bg-purple-50 inline-flex items-center gap-1"
                  >
                    <span>Forward</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* RIGHT: Google Calendar Schedule & Appointments Box */}
      <div className="lg:col-span-6 glass-frosted-card rounded-3xl overflow-hidden flex flex-col border border-purple-300/35">
        <div className="p-5 border-b border-purple-950/10 dark:border-white/10 bg-white/35 dark:bg-white/5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-[#1e1b4b] dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-purple-700" />
              Schedule &amp; Appointments
            </h2>
            <p className="text-[11px] font-medium text-purple-950/65 dark:text-purple-200/70">
              {googleConnected
                ? `Google Calendar synced (${googleEmail || 'Connected'})`
                : 'Connect Google Calendar for live FreeBusy conflict blocking'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncingKb}
              onClick={() => void handleSyncToKb()}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-extrabold inline-flex items-center gap-1 hover:bg-emerald-100"
            >
              <Sparkles className="w-3 h-3" />
              {syncingKb ? 'Syncing...' : kbBadgeText}
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawerError('');
                setConflictAlternatives([]);
                setDrawerOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-extrabold inline-flex items-center gap-1 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> New Schedule
            </button>
          </div>
        </div>

        {!googleConnected && (
          <div className="mx-5 mt-3 rounded-2xl bg-amber-50 border border-amber-200 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-amber-950">
              Google Calendar is not connected. Connect once to sync meetings &amp; unlock AI voice availability checks.
            </div>
            <a
              href="/api/auth/google/connect?returnTo=/capabilities/dashboard"
              className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black inline-flex items-center gap-1 shrink-0"
            >
              <Link2 className="w-3.5 h-3.5" /> Connect Google Calendar
            </a>
          </div>
        )}

        <div className="p-5 space-y-3 flex-1 max-h-80 overflow-y-auto">
          {appointments.length === 0 && upcomingEvents.length === 0 ? (
            <div className="py-6 text-center text-xs font-medium text-purple-950/60">
              No upcoming staff appointments or Google Calendar events in the next 14 days. Use <strong>+ New Schedule</strong> to configure staff slots or book an appointment.
            </div>
          ) : (
            <>
              {appointments.map((appt) => (
                <div key={appt.id} className="p-3 rounded-2xl bg-white/80 border border-white flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-black text-[#1e1b4b] truncate">
                      {appt.purpose} — {appt.callerName}
                    </div>
                    <div className="text-[11px] font-semibold text-purple-900/75 flex flex-wrap gap-2 mt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="w-3 h-3" /> {appt.staff?.name || 'Staff'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {new Date(appt.startAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                      appt.calendarSyncStatus === 'synced'
                        ? 'bg-emerald-100 text-emerald-800'
                        : appt.calendarSyncStatus === 'failed'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {appt.calendarSyncStatus === 'synced' ? 'GCal Synced' : appt.calendarSyncStatus}
                  </span>
                </div>
              ))}
              {upcomingEvents.map((ev) => (
                <div key={ev.id} className="p-3 rounded-2xl bg-indigo-50/75 border border-indigo-200/70 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-indigo-950 truncate">{ev.title}</div>
                    <div className="text-[11px] text-indigo-800/80 mt-0.5">
                      {new Date(ev.startIso).toLocaleString()}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold shrink-0">
                    Google Event
                  </span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Forward to Dept Accessible Modal */}
      {forwardingTask && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-purple-950/45 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget && !forwardingBusy) setForwardingTask(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="forward-dept-title"
            className="w-full max-w-md rounded-3xl bg-white border border-purple-200 shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="p-5 border-b border-purple-100 flex items-center justify-between bg-purple-50/60">
              <h3 id="forward-dept-title" className="text-base font-black text-[#1e1b4b]">
                Forward Task to Department
              </h3>
              <button
                type="button"
                aria-label="Close forward dialog"
                onClick={() => setForwardingTask(null)}
                className="p-1.5 rounded-xl hover:bg-purple-100 text-purple-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmForward} className="p-5 space-y-4">
              <div className="text-xs font-semibold text-purple-950/80">
                Task: <strong className="text-[#1e1b4b]">{forwardingTask.title}</strong>
              </div>
              <div>
                <label htmlFor="forward-target-dept" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                  Destination Department *
                </label>
                <select
                  id="forward-target-dept"
                  required
                  value={forwardDept}
                  onChange={(e) => setForwardDept(e.target.value)}
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2.5 text-sm font-semibold text-[#1e1b4b]"
                >
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="forward-note" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                  Handover Note
                </label>
                <textarea
                  id="forward-note"
                  rows={3}
                  value={forwardNote}
                  onChange={(e) => setForwardNote(e.target.value)}
                  placeholder="Optional instructions for receiving department..."
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs text-[#1e1b4b]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="secondary" onClick={() => setForwardingTask(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={forwardingBusy}>
                  <Send className="w-3.5 h-3.5 mr-1.5" />
                  {forwardingBusy ? 'Forwarding...' : 'Confirm Forward'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* + New Schedule Accessible Right-Side Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-[150] flex justify-end bg-purple-950/45 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget && !drawerBusy) setDrawerOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-schedule-drawer-title"
            className="w-full max-w-lg h-full bg-white rounded-l-3xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="p-5 border-b border-purple-100 flex items-center justify-between shrink-0 bg-purple-50/70">
              <div>
                <h3 id="new-schedule-drawer-title" className="text-lg font-black text-[#1e1b4b]">
                  Staff Schedule &amp; Appointment Booking
                </h3>
                <p className="text-xs text-purple-900/70">
                  Conflict-free slots checked against DB &amp; Google Calendar.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close schedule drawer"
                onClick={() => setDrawerOpen(false)}
                className="p-2 rounded-xl bg-purple-100 hover:bg-purple-200 text-purple-950"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div role="tablist" aria-label="Schedule creation mode" className="px-5 pt-3 pb-2 border-b border-purple-100 flex gap-2 shrink-0">
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'recurring'}
                onClick={() => {
                  setDrawerTab('recurring');
                  setDrawerError('');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold ${
                  drawerTab === 'recurring'
                    ? 'bg-purple-700 text-white'
                    : 'bg-purple-50 text-purple-900 hover:bg-purple-100'
                }`}
              >
                Recurring Staff Window
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'book'}
                onClick={() => {
                  setDrawerTab('book');
                  setDrawerError('');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold ${
                  drawerTab === 'book'
                    ? 'bg-purple-700 text-white'
                    : 'bg-purple-50 text-purple-900 hover:bg-purple-100'
                }`}
              >
                Book Appointment
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'logs'}
                onClick={() => {
                  setDrawerTab('logs');
                  setDrawerError('');
                  void fetch('/api/notifications/logs', { cache: 'no-store' })
                    .then((r) => r.json())
                    .then((d) => {
                      if (d?.ok && Array.isArray(d.logs)) setAlertLogs(d.logs);
                    })
                    .catch(() => {});
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold ${
                  drawerTab === 'logs'
                    ? 'bg-purple-700 text-white'
                    : 'bg-purple-50 text-purple-900 hover:bg-purple-100'
                }`}
              >
                Alert Logs
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
              {drawerError && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800 space-y-2">
                  <div>{drawerError}</div>
                  {conflictAlternatives.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {conflictAlternatives.map((alt) => (
                        <button
                          key={alt.startIso}
                          type="button"
                          onClick={() => {
                            setSelectedSlotIso(alt.startIso);
                            setDrawerError('');
                            setConflictAlternatives([]);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white border border-rose-300 text-rose-900 text-[11px] font-bold hover:bg-rose-100"
                        >
                          Use {alt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {drawerTab === 'recurring' ? (
                <form onSubmit={handleSaveRecurringSchedule} className="space-y-4">
                  {/* 1-Click Saved Executives & Role Presets */}
                  {staffMembers.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-purple-950/70">
                          Saved Executives / Staff (Click to Edit)
                        </span>
                        {editingStaffId && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingStaffId(null);
                              setStaffName('');
                              setDesignation('');
                              setDepartment('');
                              setPbxExtension('');
                              setStaffEmail('');
                              setStaffWhatsapp('');
                            }}
                            className="text-[11px] font-bold text-purple-700 hover:underline"
                          >
                            + Add New
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {staffMembers.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              setEditingStaffId(st.id);
                              setStaffName(st.name);
                              setDesignation(st.designation);
                              setDepartment(st.department);
                              setPbxExtension(st.pbxExtension || '');
                              setStaffEmail(st.email || '');
                              setStaffWhatsapp(st.whatsappPhone || '');
                              setStaffNotifyEmail(st.notifyEmail ?? true);
                              setStaffNotifyWhatsapp(st.notifyWhatsapp ?? true);
                              if (st.schedules?.length) {
                                setDaysOfWeek(st.schedules.map((s) => s.dayOfWeek));
                                setStartTime(st.schedules[0].startTime);
                                setEndTime(st.schedules[0].endTime);
                                setSlotMinutes(String(st.schedules[0].slotMinutes || 30));
                              }
                            }}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition ${
                              editingStaffId === st.id
                                ? 'bg-purple-700 text-white border-purple-700'
                                : 'bg-purple-50 text-purple-950 border-purple-200 hover:bg-purple-100'
                            }`}
                          >
                            {st.name} {st.pbxExtension ? `(Ext ${st.pbxExtension})` : ''}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5 rounded-2xl bg-purple-50/75 border border-purple-200/70 p-3">
                    <span className="block text-[11px] font-extrabold text-purple-950">
                      1-Click Executive Role Preset (एकै क्लिकमा मेयर / उपमेयर सचिवालय सेट गर्नुहोस्)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStaffId(null);
                          setDesignation('नगरप्रमुख (मेयर / Mayor)');
                          setDepartment('नगरप्रमुख सचिवालय');
                          const match = extensions.find((x) => {
                            const txt = `${x.label} ${x.department || ''} ${x.assignedName || ''}`.toLowerCase();
                            return /नगरप्रमुख|मेयर|mayor|प्रमुख\s*सचिवालय|sachivalaya/.test(txt) && !/उपप्रमुख|उपमेयर|deputy/.test(txt);
                          });
                          if (match) setPbxExtension(match.extensionNumber);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-white border border-purple-300 text-[11px] font-bold text-purple-950 hover:bg-purple-700 hover:text-white transition"
                      >
                        नगरप्रमुख (मेयर)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStaffId(null);
                          setDesignation('उपप्रमुख (उपमेयर / Deputy Mayor)');
                          setDepartment('उपप्रमुख सचिवालय');
                          const match = extensions.find((x) => {
                            const txt = `${x.label} ${x.department || ''} ${x.assignedName || ''}`.toLowerCase();
                            return /उपप्रमुख|उपमेयर|deputy|upa/.test(txt);
                          });
                          if (match) setPbxExtension(match.extensionNumber);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-white border border-purple-300 text-[11px] font-bold text-purple-950 hover:bg-purple-700 hover:text-white transition"
                      >
                        उपप्रमुख (उपमेयर)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStaffId(null);
                          setDesignation('प्रमुख प्रशासकीय अधिकृत (CAO)');
                          setDepartment('प्रशासन शाखा');
                          const match = extensions.find((x) => {
                            const txt = `${x.label} ${x.department || ''} ${x.assignedName || ''}`.toLowerCase();
                            return /प्रशासकीय|cao|प्रशासन|admin/.test(txt);
                          });
                          if (match) setPbxExtension(match.extensionNumber);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-white border border-purple-300 text-[11px] font-bold text-purple-950 hover:bg-purple-700 hover:text-white transition"
                      >
                        प्रमुख प्रशासकीय अधिकृत (CAO)
                      </button>
                    </div>
                  </div>

                  {extensions.length > 0 && (
                    <div>
                      <label htmlFor="prefill-ext" className="block text-xs font-bold text-purple-950/75 mb-1">
                        Assign Secretariat / Office Extension (PBX)
                      </label>
                      <select
                        id="prefill-ext"
                        value={pbxExtension}
                        onChange={(e) => {
                          const ext = extensions.find((x) => x.extensionNumber === e.target.value);
                          setPbxExtension(e.target.value);
                          if (ext) {
                            if (!staffName.trim() && ext.assignedName) setStaffName(ext.assignedName);
                            if (!designation.trim()) setDesignation(ext.label);
                            if (!department.trim()) setDepartment(ext.department || ext.label);
                          }
                        }}
                        className="w-full rounded-xl border border-purple-200 px-3 py-2 text-xs text-[#1e1b4b]"
                      >
                        <option value="">-- Pick Secretariat / Office Extension --</option>
                        {extensions.map((ext) => (
                          <option key={ext.extensionNumber} value={ext.extensionNumber}>
                            Ext {ext.extensionNumber} — {ext.assignedName || ext.label} ({ext.department || 'General'})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="staff-name" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                        Staff / Executive Name *
                      </label>
                      <input
                        id="staff-name"
                        type="text"
                        required
                        value={staffName}
                        onChange={(e) => setStaffName(e.target.value)}
                        placeholder="e.g. Dr. Sita Sharma / CAO"
                        className="w-full rounded-xl border border-purple-200 px-3 py-2 text-sm text-[#1e1b4b]"
                      />
                    </div>
                    <div>
                      <label htmlFor="staff-designation" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                        Designation *
                      </label>
                      <input
                        id="staff-designation"
                        type="text"
                        required
                        value={designation}
                        onChange={(e) => setDesignation(e.target.value)}
                        placeholder="e.g. Senior Doctor / Chief Admin Officer"
                        className="w-full rounded-xl border border-purple-200 px-3 py-2 text-sm text-[#1e1b4b]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="staff-dept" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                        Department *
                      </label>
                      <input
                        id="staff-dept"
                        type="text"
                        required
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        placeholder={departments[0] || 'OPD / Administration'}
                        className="w-full rounded-xl border border-purple-200 px-3 py-2 text-sm text-[#1e1b4b]"
                      />
                    </div>
                    <div>
                      <label htmlFor="staff-ext" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                        PBX Extension
                      </label>
                      <input
                        id="staff-ext"
                        type="text"
                        value={pbxExtension}
                        onChange={(e) => setPbxExtension(e.target.value)}
                        placeholder="e.g. 101"
                        className="w-full rounded-xl border border-purple-200 px-3 py-2 text-sm text-[#1e1b4b]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="staff-email" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                        Alert Email
                      </label>
                      <input
                        id="staff-email"
                        type="email"
                        value={staffEmail}
                        onChange={(e) => setStaffEmail(e.target.value)}
                        placeholder="doctor@hospital.org"
                        className="w-full rounded-xl border border-purple-200 px-3 py-2 text-sm text-[#1e1b4b]"
                      />
                    </div>
                    <div>
                      <label htmlFor="staff-wa" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                        WhatsApp Phone
                      </label>
                      <input
                        id="staff-wa"
                        type="text"
                        value={staffWhatsapp}
                        onChange={(e) => setStaffWhatsapp(e.target.value)}
                        placeholder="+97798XXXXXXXX"
                        className="w-full rounded-xl border border-purple-200 px-3 py-2 text-sm text-[#1e1b4b]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs font-bold text-[#1e1b4b]">
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={staffNotifyEmail}
                        onChange={(e) => setStaffNotifyEmail(e.target.checked)}
                      />
                      <span>Notify via Email</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={staffNotifyWhatsapp}
                        onChange={(e) => setStaffNotifyWhatsapp(e.target.checked)}
                      />
                      <span>Notify via WhatsApp</span>
                    </label>
                  </div>

                  <div>
                    <span className="block text-xs font-bold text-[#1e1b4b] mb-1.5">Active Days *</span>
                    <div className="flex flex-wrap gap-1.5">
                      {DAY_LABELS.map((lbl, idx) => {
                        const checked = daysOfWeek.includes(idx);
                        return (
                          <button
                            key={lbl}
                            type="button"
                            onClick={() => toggleDay(idx)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border ${
                              checked
                                ? 'bg-purple-700 text-white border-purple-700'
                                : 'bg-white text-purple-900 border-purple-200'
                            }`}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="win-start" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                        Start Time
                      </label>
                      <input
                        id="win-start"
                        type="time"
                        required
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-full rounded-xl border border-purple-200 px-2.5 py-2 text-xs text-[#1e1b4b]"
                      />
                    </div>
                    <div>
                      <label htmlFor="win-end" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                        End Time
                      </label>
                      <input
                        id="win-end"
                        type="time"
                        required
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="w-full rounded-xl border border-purple-200 px-2.5 py-2 text-xs text-[#1e1b4b]"
                      />
                    </div>
                    <div>
                      <label htmlFor="win-slot" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                        Slot (min)
                      </label>
                      <select
                        id="win-slot"
                        value={slotMinutes}
                        onChange={(e) => setSlotMinutes(e.target.value)}
                        className="w-full rounded-xl border border-purple-200 px-2.5 py-2 text-xs text-[#1e1b4b]"
                      >
                        <option value="15">15 min</option>
                        <option value="30">30 min</option>
                        <option value="45">45 min</option>
                        <option value="60">60 min</option>
                      </select>
                    </div>
                  </div>

                  <Button type="submit" disabled={drawerBusy} className="w-full">
                    <CheckCircle2 className="w-4 h-4 mr-1.5" />
                    {drawerBusy ? 'Saving & Syncing...' : 'Save Staff Schedule'}
                  </Button>
                </form>
              ) : drawerTab === 'book' ? (
                <form onSubmit={handleBookAppointment} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="book-staff" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                        Staff Member *
                      </label>
                      <select
                        id="book-staff"
                        required
                        value={bookStaffId}
                        onChange={(e) => setBookStaffId(e.target.value)}
                        className="w-full rounded-xl border border-purple-200 px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
                      >
                        {staffMembers.length === 0 && <option value="">Add a staff schedule first</option>}
                        {staffMembers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.designation})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="book-date" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                        Appointment Date *
                      </label>
                      <input
                        id="book-date"
                        type="date"
                        required
                        value={bookDate}
                        onChange={(e) => setBookDate(e.target.value)}
                        className="w-full rounded-xl border border-purple-200 px-3 py-2 text-xs text-[#1e1b4b]"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-bold text-[#1e1b4b] mb-1.5">
                      Available Conflict-Free Slots {loadingSlots ? '(Loading...)' : `(${freeSlots.length})`}
                    </span>
                    {freeSlots.length === 0 ? (
                      <p className="text-xs text-slate-500 rounded-xl border border-slate-200 p-3">
                        No open slots for this staff member on {bookDate}.
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto pr-1">
                        {freeSlots.map((slot) => (
                          <button
                            key={slot.startIso}
                            type="button"
                            onClick={() => setSelectedSlotIso(slot.startIso)}
                            className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border ${
                              selectedSlotIso === slot.startIso
                                ? 'bg-purple-700 text-white border-purple-700'
                                : 'bg-white text-purple-950 border-purple-200 hover:bg-purple-50'
                            }`}
                          >
                            {slot.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="book-caller-name" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                        Caller / Visitor Name *
                      </label>
                      <input
                        id="book-caller-name"
                        type="text"
                        required
                        value={callerName}
                        onChange={(e) => setCallerName(e.target.value)}
                        placeholder="e.g. Hari Bahadur"
                        className="w-full rounded-xl border border-purple-200 px-3 py-2 text-sm text-[#1e1b4b]"
                      />
                    </div>
                    <div>
                      <label htmlFor="book-caller-phone" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                        Phone Number
                      </label>
                      <input
                        id="book-caller-phone"
                        type="tel"
                        value={callerPhone}
                        onChange={(e) => setCallerPhone(e.target.value)}
                        placeholder="98XXXXXXXX"
                        className="w-full rounded-xl border border-purple-200 px-3 py-2 text-sm text-[#1e1b4b]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="book-purpose" className="block text-xs font-bold text-[#1e1b4b] mb-1">
                      Purpose (Meeting / Program / OPD / Inspection) *
                    </label>
                    <input
                      id="book-purpose"
                      type="text"
                      required
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      placeholder="e.g. Ward Inspection Meeting"
                      className="w-full rounded-xl border border-purple-200 px-3 py-2 text-sm text-[#1e1b4b]"
                    />
                  </div>

                  <Button type="submit" disabled={drawerBusy || !selectedSlotIso} className="w-full">
                    <Calendar className="w-4 h-4 mr-1.5" />
                    {drawerBusy ? 'Booking & Syncing...' : 'Confirm Appointment'}
                  </Button>
                </form>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[#1e1b4b]">
                      Recent Email &amp; WhatsApp Alert Logs ({alertLogs.length})
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        void fetch('/api/notifications/logs', { cache: 'no-store' })
                          .then((r) => r.json())
                          .then((d) => {
                            if (d?.ok && Array.isArray(d.logs)) setAlertLogs(d.logs);
                          })
                          .catch(() => {});
                      }}
                      className="text-[11px] font-bold text-purple-700 hover:underline"
                    >
                      Refresh
                    </button>
                  </div>
                  {alertLogs.length === 0 ? (
                    <p className="text-xs text-slate-500 rounded-xl border border-slate-200 p-4 text-center">
                      No Email or WhatsApp alerts dispatched yet.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                      {alertLogs.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-xl border border-purple-100 bg-purple-50/40 p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#1e1b4b]">
                              [{log.channel.toUpperCase()}] {log.recipientName || log.department || log.eventType}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                log.status === 'sent'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {log.status}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {log.destination} • {log.eventType}
                          </div>
                          {log.error && (
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <span className="text-[11px] text-rose-700 truncate">{log.error}</span>
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await fetch('/api/notifications/logs', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ action: 'retry', logId: log.id }),
                                  });
                                  const d = await res.json().catch(() => ({}));
                                  if (d?.ok && d.log) {
                                    setAlertLogs((prev) =>
                                      prev.map((x) => (x.id === log.id ? { ...x, ...d.log } : x))
                                    );
                                  }
                                }}
                                className="px-2 py-0.5 rounded-md bg-purple-700 text-white text-[10px] font-bold shrink-0"
                              >
                                Retry
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
