'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  CreditCard,
  FileText,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  Plus,
  Radio,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import {
  HOSPITAL_DEMO_CALENDAR_BOOKINGS,
  HOSPITAL_DEMO_CALL_LOGS,
  HOSPITAL_DEMO_ORG,
  HOSPITAL_DEMO_PATIENTS,
  HOSPITAL_DEMO_REMINDERS,
  HOSPITAL_DEMO_REPORTS,
  HOSPITAL_DEMO_SIP_STATUS,
  HOSPITAL_DEMO_TICKETS,
  HOSPITAL_DEMO_TRANSACTIONS,
} from './hospitalDemoData';
import type {
  DemoActionStage,
  DemoCalendarBooking,
  DemoCallLog,
  DemoPatientRecord,
  DemoPriority,
  DemoReminder,
  DemoReportTask,
  DemoTicket,
} from '../types';

type DemoView =
  | 'dashboard'
  | 'reports'
  | 'patients'
  | 'reminder'
  | 'stay-in-touch'
  | 'tickets'
  | 'transactions'
  | 'sip-logs'
  | 'calendar';

const PRIORITY_STYLE: Record<DemoPriority, string> = {
  CRITICAL: 'bg-rose-100 text-rose-800 border-rose-300',
  IMPORTANT: 'bg-amber-100 text-amber-900 border-amber-300',
  STANDARD: 'bg-sky-100 text-sky-900 border-sky-300',
};

const STAGE_STYLE: Record<DemoActionStage, string> = {
  'Follow-Up': 'bg-blue-100 text-blue-800',
  'Urgent Assigned': 'bg-rose-100 text-rose-800',
  'Cold Call Ready': 'bg-amber-100 text-amber-900',
  'OTP Verified': 'bg-emerald-100 text-emerald-800',
  Resolved: 'bg-purple-100 text-purple-800',
};

export function HospitalDemoWorkspace() {
  const router = useRouter();
  const [view, setView] = useState<DemoView>('dashboard');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'ALL' | DemoActionStage>('ALL');
  const [patients, setPatients] = useState<DemoPatientRecord[]>(HOSPITAL_DEMO_PATIENTS);
  const [selectedPatient, setSelectedPatient] = useState<DemoPatientRecord | null>(null);
  const [callLogs, setCallLogs] = useState<DemoCallLog[]>(HOSPITAL_DEMO_CALL_LOGS);
  const [reports, setReports] = useState<DemoReportTask[]>(HOSPITAL_DEMO_REPORTS);
  const [reminders, setReminders] = useState<DemoReminder[]>(HOSPITAL_DEMO_REMINDERS);
  const [tickets] = useState<DemoTicket[]>(HOSPITAL_DEMO_TICKETS);
  const [bookings, setBookings] = useState<DemoCalendarBooking[]>(HOSPITAL_DEMO_CALENDAR_BOOKINGS);
  const [autoReplyApproved, setAutoReplyApproved] = useState(false);
  const [simModalOpen, setSimModalOpen] = useState(false);
  const [simRunning, setSimRunning] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const filteredPatients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients.filter((p) => {
      const matchesStage = stageFilter === 'ALL' || p.stage === stageFilter;
      if (!matchesStage) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.mrn.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        p.doctor.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q)
      );
    });
  }, [patients, search, stageFilter]);

  const stageCounts = useMemo(() => {
    const map: Record<DemoActionStage, number> = {
      'Follow-Up': 0,
      'Urgent Assigned': 0,
      'Cold Call Ready': 0,
      'OTP Verified': 0,
      Resolved: 0,
    };
    for (const p of patients) map[p.stage] += 1;
    return map;
  }, [patients]);

  const handleSignOut = async () => {
    await fetch('/api/demo/logout', { method: 'POST' });
    router.refresh();
  };

  useEffect(() => {
    if (!selectedPatient && !simModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedPatient(null);
        setSimModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPatient, simModalOpen]);

  const handleSimulatePatientCall = () => {
    setSimRunning(true);
    setTimeout(() => {
      const samplePatient = patients[Math.floor(Math.random() * 10)];
      const newCall: DemoCallLog = {
        id: `call-${Date.now()}`,
        callerName: samplePatient.name,
        callerPhone: samplePatient.phone,
        direction: 'INBOUND',
        department: samplePatient.department,
        durationSec: 128,
        status: 'COMPLETED',
        engine: HOSPITAL_DEMO_SIP_STATUS.engine,
        summary: `Simulated SIP Ext ${HOSPITAL_DEMO_SIP_STATUS.extension} inbound call: AI greeted ${samplePatient.name} as a Patient, verified appointment availability for ${samplePatient.doctor}, and synced CRM.`,
        startedAt: new Date().toISOString(),
      };
      setCallLogs((prev) => [newCall, ...prev]);
      setSimRunning(false);
      setSimModalOpen(false);
      setToast(`Simulated SIP Call completed for ${samplePatient.name} (${samplePatient.department}).`);
    }, 900);
  };

  const handleApproveReport = (id: string) => {
    setReports((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: 'DISPATCHED' } : r))
    );
    setToast('Report approved and OTP-verified dispatch triggered.');
  };

  const handleToggleReminder = (id: string) => {
    setReminders((prev) =>
      prev.map((r) =>
        r.id === id ? { ...r, status: r.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED' } : r
      )
    );
  };

  const handleVerifyPatientOtp = (patientId: string) => {
    setPatients((prev) =>
      prev.map((p) =>
        p.id === patientId ? { ...p, otpVerified: true, stage: 'OTP Verified' } : p
      )
    );
    setSelectedPatient((prev) =>
      prev && prev.id === patientId ? { ...prev, otpVerified: true, stage: 'OTP Verified' } : prev
    );
    setToast('Patient Mobile OTP verified. Confidential lab reports unlocked.');
  };

  const handleBookQuickAppointment = (patient: DemoPatientRecord) => {
    const newBooking: DemoCalendarBooking = {
      id: `cal-${Date.now()}`,
      title: `${patient.department} Follow-Up — ${patient.doctor}`,
      patientName: patient.name,
      patientPhone: patient.phone,
      doctor: patient.doctor,
      department: patient.department,
      startIso: '2026-12-17T11:00:00+05:45',
      status: 'CONFIRMED',
      source: 'CRM_MANUAL',
    };
    setBookings((prev) => [newBooking, ...prev]);
    setToast(`Doctor appointment booked on Google Calendar for ${patient.name}.`);
  };

  const navItems: Array<{ id: DemoView; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'reports', label: 'Reports', icon: <FileText className="w-4 h-4" /> },
    { id: 'patients', label: `Patients (${patients.length})`, icon: <Users className="w-4 h-4" /> },
    { id: 'reminder', label: 'Reminder', icon: <Bell className="w-4 h-4" /> },
    { id: 'stay-in-touch', label: 'Stay in Touch', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'tickets', label: 'Tickets', icon: <Ticket className="w-4 h-4" /> },
    { id: 'transactions', label: 'Transactions', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'sip-logs', label: 'SIP & Call Logs', icon: <PhoneCall className="w-4 h-4" /> },
    { id: 'calendar', label: 'Doctor Calendar', icon: <Calendar className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-indigo-50/70 to-fuchsia-50 text-[#1e1b4b] flex flex-col lg:flex-row">
      {/* Left Sidebar */}
      <aside
        aria-label="Hospital CRM Demo Navigation"
        className="w-full lg:w-64 bg-[#4c2889] text-white shrink-0 flex flex-col justify-between p-4"
      >
        <div className="space-y-5">
          <div className="flex items-center gap-2.5 px-2 pt-1">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center font-black text-sm">
              Nx
            </div>
            <div>
              <div className="text-xs font-black tracking-wider uppercase text-purple-200">
                Hospital CRM Demo
              </div>
              <div className="text-sm font-bold leading-tight">
                {HOSPITAL_DEMO_ORG.organizationName}
              </div>
            </div>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors text-left ${
                    active
                      ? 'bg-white text-[#4c2889] shadow-sm'
                      : 'text-purple-100 hover:bg-white/10'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-6 pt-4 border-t border-white/15 space-y-3">
          <div className="rounded-xl bg-white/10 p-3 text-[11px] space-y-1">
            <div className="flex items-center gap-1.5 font-black text-emerald-300">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              SIP TRUNK CONNECTED
            </div>
            <div className="text-purple-100">
              Ext {HOSPITAL_DEMO_SIP_STATUS.extension} &bull; {HOSPITAL_DEMO_SIP_STATUS.serverHost}:{HOSPITAL_DEMO_SIP_STATUS.port}
            </div>
            <div className="text-purple-200/80">
              Latency: {HOSPITAL_DEMO_SIP_STATUS.latencyMs}ms &bull; {HOSPITAL_DEMO_SIP_STATUS.protocol}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition-colors"
          >
            <LogOut className="w-4 h-4" /> Sign Out Demo
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 overflow-x-hidden">
        {/* Top Bar */}
        <header className="rounded-3xl bg-white/85 backdrop-blur-md border border-purple-200/70 p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-purple-100 text-purple-900">
                <Sparkles className="w-3.5 h-3.5" /> {HOSPITAL_DEMO_ORG.sectorLabel} &bull; {HOSPITAL_DEMO_ORG.recipientLabel} Mode
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                SIP Online (Ext {HOSPITAL_DEMO_SIP_STATUS.extension})
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#1e1b4b] mt-1.5">
              Patient 360&deg; Activity &amp; Hospital Operations
            </h1>
            <p className="text-xs text-purple-950/65">
              Demo Account: <span className="font-bold">{HOSPITAL_DEMO_ORG.accountEmail}</span> &bull; {patients.length} Active Demo Patients
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl bg-purple-50 border border-purple-200 px-3.5 py-2 text-xs">
              <div className="text-[10px] font-black uppercase text-purple-900/60">Voice Balance</div>
              <div className="font-black text-[#1e1b4b]">
                {HOSPITAL_DEMO_ORG.voiceBalanceMinutes.toLocaleString()} min
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSimModalOpen(true)}
              className="px-4 py-2.5 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black inline-flex items-center gap-2 shadow-sm transition-colors"
            >
              <PhoneIncoming className="w-4 h-4" /> Simulate Live Patient Call
            </button>
          </div>
        </header>

        {toast && (
          <div
            role="status"
            className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900 flex items-center justify-between"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              {toast}
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-emerald-800 hover:underline ml-4"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Search Input */}
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-purple-900/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search patients, MRN, doctor, or department"
            placeholder="Search patients, MRN, doctor, or department..."
            className="w-full rounded-2xl border border-purple-200 bg-white/90 pl-10 pr-4 py-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>

        {/* VIEW: DASHBOARD */}
        {view === 'dashboard' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-white/90 border border-purple-200/70 p-4 flex items-center gap-3.5 shadow-sm">
                <div className="w-11 h-11 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-purple-950/65">Total Patients</div>
                  <div className="text-2xl font-black">{patients.length}</div>
                </div>
              </div>
              <div className="rounded-2xl bg-white/90 border border-purple-200/70 p-4 flex items-center gap-3.5 shadow-sm">
                <div className="w-11 h-11 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <PhoneOutgoing className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-purple-950/65">Follow-Up Needed</div>
                  <div className="text-2xl font-black">{stageCounts['Follow-Up']}</div>
                </div>
              </div>
              <div className="rounded-2xl bg-white/90 border border-purple-200/70 p-4 flex items-center gap-3.5 shadow-sm">
                <div className="w-11 h-11 rounded-full bg-orange-500 text-white flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-purple-950/65">Urgent Assigned</div>
                  <div className="text-2xl font-black">{stageCounts['Urgent Assigned']}</div>
                </div>
              </div>
              <div className="rounded-2xl bg-white/90 border border-purple-200/70 p-4 flex items-center gap-3.5 shadow-sm">
                <div className="w-11 h-11 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-purple-950/65">OTP &amp; Reports Verified</div>
                  <div className="text-2xl font-black">{stageCounts['OTP Verified']}</div>
                </div>
              </div>
            </div>

            {/* Funnel & Priority Stages */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-3xl bg-white/90 border border-purple-200/70 p-6 space-y-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-black">Patient Action Pipeline</h2>
                  <button
                    type="button"
                    onClick={() => setView('patients')}
                    className="text-xs font-bold text-purple-700 hover:underline"
                  >
                    View All {patients.length} Patients &rarr;
                  </button>
                </div>
                <div className="space-y-2 flex flex-col items-center">
                  {[
                    { label: 'Total Patients', count: patients.length, cls: 'w-full from-blue-600 to-blue-500' },
                    { label: 'Follow-Up Group', count: stageCounts['Follow-Up'], cls: 'w-[88%] from-purple-600 to-violet-600' },
                    { label: 'Urgent Assigned', count: stageCounts['Urgent Assigned'], cls: 'w-[76%] from-orange-500 to-amber-500' },
                    { label: 'Cold Call Queue', count: stageCounts['Cold Call Ready'], cls: 'w-[64%] from-indigo-600 to-indigo-500' },
                    { label: 'OTP Verified / Resolved', count: stageCounts['OTP Verified'] + stageCounts.Resolved, cls: 'w-[52%] from-emerald-600 to-emerald-500' },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className={`${s.cls} bg-gradient-to-r text-white rounded-xl py-2.5 px-4 flex items-center justify-between text-xs font-black`}
                    >
                      <span>{s.label}</span>
                      <span className="text-sm">{s.count}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl bg-white/90 border border-purple-200/70 p-6 space-y-4 shadow-sm">
                <h2 className="text-base font-black">Priority Patient Groups (Auto-Synced)</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-purple-900/10 text-[11px] uppercase text-purple-950/60">
                        <th className="py-2 pr-3">Patient</th>
                        <th className="py-2 pr-3">Department</th>
                        <th className="py-2 pr-3">Stage</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-purple-900/5">
                      {filteredPatients
                        .filter((p) => p.stage === 'Urgent Assigned' || p.stage === 'Follow-Up')
                        .slice(0, 6)
                        .map((p) => (
                          <tr key={p.id} className="hover:bg-purple-50/60">
                            <td className="py-2.5 pr-3">
                              <button
                                type="button"
                                onClick={() => setSelectedPatient(p)}
                                className="font-bold text-purple-800 hover:underline text-left"
                              >
                                {p.name}
                              </button>
                              <div className="text-[11px] text-slate-500">{p.mrn} &bull; {p.phone}</div>
                            </td>
                            <td className="py-2.5 pr-3 font-semibold">{p.department}</td>
                            <td className="py-2.5 pr-3">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${STAGE_STYLE[p.stage]}`}>
                                {p.stage}
                              </span>
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => setSelectedPatient(p)}
                                className="px-2.5 py-1 rounded-lg bg-purple-700 text-white text-[10px] font-black hover:bg-purple-800"
                              >
                                Open 360&deg;
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIEW: PATIENTS DIRECTORY (45 PATIENTS) */}
        {view === 'patients' && (
          <div className="rounded-3xl bg-white/90 border border-purple-200/70 p-6 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black">Hospital Patient Directory ({filteredPatients.length})</h2>
                <p className="text-xs text-purple-950/65">
                  Click any patient to inspect medical department, doctor assignment, OTP status, and book appointments.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['ALL', 'Urgent Assigned', 'Follow-Up', 'Cold Call Ready', 'OTP Verified', 'Resolved'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStageFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                      stageFilter === st
                        ? 'bg-purple-700 text-white border-purple-700'
                        : 'bg-white text-purple-900 border-purple-200 hover:bg-purple-50'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-purple-900/10 text-[11px] uppercase text-purple-950/60">
                    <th className="py-2.5 pr-3">MRN</th>
                    <th className="py-2.5 pr-3">Patient</th>
                    <th className="py-2.5 pr-3">Department &amp; Doctor</th>
                    <th className="py-2.5 pr-3">Visit</th>
                    <th className="py-2.5 pr-3">Stage</th>
                    <th className="py-2.5 pr-3">OTP</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-900/5">
                  {filteredPatients.map((p) => (
                    <tr key={p.id} className="hover:bg-purple-50/50">
                      <td className="py-2.5 pr-3 font-mono font-bold text-slate-600">{p.mrn}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-[#1e1b4b]">{p.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.age}y {p.gender} &bull; {p.bloodGroup} &bull; {p.phone}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold">{p.department}</div>
                        <div className="text-[11px] text-slate-500">{p.doctor}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">{p.visitType}</td>
                      <td className="py-2.5 pr-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${STAGE_STYLE[p.stage]}`}>
                          {p.stage}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        {p.otpVerified ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                            <ShieldCheck className="w-3.5 h-3.5" /> Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                            <Lock className="w-3.5 h-3.5" /> Pending
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedPatient(p)}
                          className="px-3 py-1.5 rounded-xl bg-purple-700 text-white text-[11px] font-bold hover:bg-purple-800"
                        >
                          View 360&deg;
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VIEW: REPORTS HUB */}
        {view === 'reports' && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-white/90 border border-purple-200/70 p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
              <div>
                <h2 className="text-lg font-black">Hospital Reports &amp; Urgent Lab Dispatch Hub</h2>
                <p className="text-xs text-purple-950/65">
                  Admin Auto-Reply approval gate + 3-color priority triage + Mobile OTP protected lab report delivery.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAutoReplyApproved((v) => !v);
                  setToast(!autoReplyApproved ? 'Admin Auto-Reply Approved for Hospital AI.' : 'Auto-Reply paused.');
                }}
                className={`px-4 py-2.5 rounded-2xl text-xs font-black border transition-colors ${
                  autoReplyApproved
                    ? 'bg-emerald-600 text-white border-emerald-700'
                    : 'bg-amber-50 text-amber-900 border-amber-300'
                }`}
              >
                {autoReplyApproved ? 'Admin Auto-Reply: APPROVED' : 'Approve AI Auto-Reply'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-2xl bg-white/90 border border-purple-200/70 p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${PRIORITY_STYLE[rep.priority]}`}>
                        {rep.priority}
                      </span>
                      <span className="text-xs font-black text-[#1e1b4b]">{rep.title}</span>
                    </div>
                    <div className="text-xs text-slate-600">
                      Patient: <span className="font-bold">{rep.patientName}</span> ({rep.department}) &bull; {rep.patientPhone}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-800 text-[11px] font-bold">
                      {rep.status}
                    </span>
                    {rep.status !== 'DISPATCHED' && (
                      <button
                        type="button"
                        onClick={() => handleApproveReport(rep.id)}
                        className="px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black inline-flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" /> Approve &amp; OTP Dispatch
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* VIEW: REMINDER */}
        {view === 'reminder' && (
          <div className="rounded-3xl bg-white/90 border border-purple-200/70 p-6 space-y-4 shadow-sm">
            <h2 className="text-lg font-black">Patient Follow-Up Reminders</h2>
            <div className="space-y-2.5">
              {reminders.map((r) => (
                <label
                  key={r.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-purple-100 bg-white hover:bg-purple-50/40 cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={r.status === 'COMPLETED'}
                      onChange={() => handleToggleReminder(r.id)}
                      className="w-4 h-4 accent-purple-700"
                    />
                    <div>
                      <div className={`text-xs font-bold ${r.status === 'COMPLETED' ? 'line-through text-slate-400' : 'text-[#1e1b4b]'}`}>
                        {r.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {r.patientName} &bull; {r.patientPhone}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold text-purple-800">
                    {new Date(r.dueDate).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* VIEW: STAY IN TOUCH */}
        {view === 'stay-in-touch' && (
          <div className="rounded-3xl bg-white/90 border border-purple-200/70 p-6 space-y-4 shadow-sm">
            <h2 className="text-lg font-black">Patient Stay-in-Touch Outreach</h2>
            <p className="text-xs text-slate-600">
              Trigger WhatsApp, SMS OTP, or AI Follow-Up calls for discharged and OPD patients.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {patients.slice(0, 8).map((p) => (
                <div key={p.id} className="rounded-2xl border border-purple-100 bg-white p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-black">{p.name}</div>
                    <div className="text-[11px] text-slate-500">{p.department} &bull; {p.phone}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setToast(`WhatsApp wellness check queued for ${p.name}.`)}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-bold"
                    >
                      WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => setToast(`Email summary sent to ${p.email}.`)}
                      className="px-2.5 py-1.5 rounded-xl bg-purple-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <Mail className="w-3 h-3" /> Email
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* VIEW: TICKETS */}
        {view === 'tickets' && (
          <div className="rounded-3xl bg-white/90 border border-purple-200/70 p-6 space-y-4 shadow-sm">
            <h2 className="text-lg font-black">Hospital Triage &amp; Support Tickets</h2>
            <div className="space-y-3">
              {tickets.map((t) => (
                <div key={t.id} className="rounded-2xl border border-purple-100 bg-white p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${PRIORITY_STYLE[t.priority]}`}>
                        {t.priority}
                      </span>
                      <span className="text-xs font-black">{t.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Patient: {t.patientName} &bull; {t.department}
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-xl bg-purple-100 text-purple-900 text-[11px] font-black">
                    {t.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* VIEW: TRANSACTIONS */}
        {view === 'transactions' && (
          <div className="rounded-3xl bg-white/90 border border-purple-200/70 p-6 space-y-4 shadow-sm">
            <h2 className="text-lg font-black">Hospital Voice &amp; OTP Credit Ledger</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-purple-900/10 text-[11px] uppercase text-purple-950/60">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Description</th>
                    <th className="py-2 pr-3">Minutes</th>
                    <th className="py-2 text-right">Amount (NPR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-900/5">
                  {HOSPITAL_DEMO_TRANSACTIONS.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 pr-3 text-slate-600">{tx.date}</td>
                      <td className="py-2.5 pr-3 font-bold">{tx.description}</td>
                      <td className="py-2.5 pr-3 font-mono">{tx.minutesDelta > 0 ? `+${tx.minutesDelta}` : tx.minutesDelta}</td>
                      <td className={`py-2.5 text-right font-black ${tx.amountNpr >= 0 ? 'text-emerald-700' : 'text-slate-700'}`}>
                        {tx.amountNpr >= 0 ? `+Rs ${tx.amountNpr}` : `-Rs ${Math.abs(tx.amountNpr)}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VIEW: SIP & CALL LOGS */}
        {view === 'sip-logs' && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-white/90 border border-emerald-300 p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-black text-emerald-800">
                  <Activity className="w-4 h-4" /> SIP TRUNK CONNECTED &bull; REGISTERED
                </div>
                <div className="text-xs text-slate-700">
                  Host: <span className="font-mono font-bold">{HOSPITAL_DEMO_SIP_STATUS.serverHost}:{HOSPITAL_DEMO_SIP_STATUS.port}</span> &bull;
                  Extension: <span className="font-bold">{HOSPITAL_DEMO_SIP_STATUS.extension}</span> &bull;
                  RTP Pool: <span className="font-mono">{HOSPITAL_DEMO_SIP_STATUS.rtpRange}</span> &bull;
                  Engine: <span className="font-bold">{HOSPITAL_DEMO_SIP_STATUS.engine}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSimModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black"
              >
                + Simulate Test Call
              </button>
            </div>

            <div className="rounded-3xl bg-white/90 border border-purple-200/70 p-6 space-y-3 shadow-sm">
              <h2 className="text-lg font-black">Hospital AI Call Logs ({callLogs.length})</h2>
              {callLogs.map((c) => (
                <div key={c.id} className="rounded-2xl border border-purple-100 bg-white p-4 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-black">
                      {c.callerName} <span className="text-slate-500 font-normal">({c.callerPhone})</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-bold">
                      <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-900">{c.direction}</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">{c.status}</span>
                      <span className="text-slate-500">{c.durationSec}s</span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600">{c.summary}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* VIEW: DOCTOR CALENDAR */}
        {view === 'calendar' && (
          <div className="rounded-3xl bg-white/90 border border-purple-200/70 p-6 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black">Google Calendar Doctor Appointments</h2>
                <p className="text-xs text-slate-600">
                  Real-time AI Voice &amp; CRM manual doctor bookings synced with Google Calendar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleBookQuickAppointment(patients[0])}
                className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Quick Book Sample Slot
              </button>
            </div>
            <div className="space-y-3">
              {bookings.map((b) => (
                <div key={b.id} className="rounded-2xl border border-purple-100 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-black">{b.title}</div>
                    <div className="text-[11px] text-slate-600">
                      Patient: <span className="font-bold">{b.patientName}</span> ({b.patientPhone}) &bull;{' '}
                      {new Date(b.startIso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-black">
                    <span className="px-2.5 py-1 rounded-xl bg-blue-100 text-blue-800">{b.source}</span>
                    <span className="px-2.5 py-1 rounded-xl bg-emerald-100 text-emerald-800">{b.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* 360° Patient Drawer Modal */}
      {selectedPatient && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Patient 360 details for ${selectedPatient.name}`}
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedPatient(null);
          }}
        >
          <div className="w-full max-w-md h-full bg-white p-6 overflow-y-auto shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <div className="text-[11px] font-mono font-bold text-purple-700">{selectedPatient.mrn}</div>
                <h2 className="text-xl font-black text-[#1e1b4b]">{selectedPatient.name}</h2>
                <p className="text-xs text-slate-600">
                  {selectedPatient.age}y {selectedPatient.gender} &bull; Blood Group {selectedPatient.bloodGroup}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close patient details"
                onClick={() => setSelectedPatient(null)}
                className="p-2 rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="rounded-2xl bg-purple-50 p-4 space-y-1.5">
                <div><span className="font-bold">Department:</span> {selectedPatient.department}</div>
                <div><span className="font-bold">Assigned Doctor:</span> {selectedPatient.doctor}</div>
                <div><span className="font-bold">Phone:</span> {selectedPatient.phone}</div>
                <div><span className="font-bold">Email:</span> {selectedPatient.email}</div>
                <div><span className="font-bold">Last Visit:</span> {selectedPatient.lastVisit}</div>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4 space-y-1">
                <div className="font-black text-[#1e1b4b]">Clinical &amp; AI Call Summary</div>
                <p className="text-slate-600 leading-relaxed">{selectedPatient.clinicalSummary}</p>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                {!selectedPatient.otpVerified && (
                  <button
                    type="button"
                    onClick={() => handleVerifyPatientOtp(selectedPatient.id)}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center justify-center gap-2"
                  >
                    <ShieldCheck className="w-4 h-4" /> Verify Mobile OTP &amp; Unlock Lab Reports
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleBookQuickAppointment(selectedPatient)}
                  className="w-full py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black inline-flex items-center justify-center gap-2"
                >
                  <Calendar className="w-4 h-4" /> Book Doctor Appointment on Google Calendar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Simulate Live Patient Call Modal */}
      {simModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Simulate Live SIP Patient Call"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSimModalOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black">Simulate Live SIP Patient Call</h2>
              <button
                type="button"
                aria-label="Close simulation modal"
                onClick={() => setSimModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-xs space-y-1 text-emerald-900">
              <div className="font-black">SIP Trunk Ready: Ext {HOSPITAL_DEMO_SIP_STATUS.extension}</div>
              <div>
                Server: {HOSPITAL_DEMO_SIP_STATUS.serverHost}:{HOSPITAL_DEMO_SIP_STATUS.port} ({HOSPITAL_DEMO_SIP_STATUS.protocol})
              </div>
              <div>AI Persona: Healthcare &amp; Hospitals (Patient Mode)</div>
            </div>
            <p className="text-xs text-slate-600">
              Running a simulation will emulate an incoming patient call on Ext 175, run the Nexus Cascade Voice AI greeting, and log the transcript into SIP &amp; Call Logs.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSimModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={simRunning}
                onClick={handleSimulatePatientCall}
                className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black disabled:opacity-60"
              >
                {simRunning ? 'Connecting SIP Audio...' : 'Run Simulated Call'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
