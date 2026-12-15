'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ClientModuleGate } from '@/components/layout/ClientModuleGate';
import {
  getVoiceTonePreset,
  VOICE_TONE_PRESETS,
  type VoiceTonePreset,
} from '@/lib/ai/voice-tone';
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Headphones,
  PhoneCall,
  Save,
  Sparkles,
  Ticket,
} from 'lucide-react';

interface ExtensionItem {
  id: string;
  extensionNumber: string;
  label: string;
  status: string;
}

interface KbDocItem {
  id: string;
  name: string;
  preview: string;
  updatedAt: string;
}

interface OpenTicketItem {
  id: string;
  title: string;
  priority: string;
  status: string;
  createdAt: string;
  contact?: { name?: string | null; phone?: string | null } | null;
}

export default function AiReceptionistPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [showManual, setShowManual] = useState(false);

  const [orgName, setOrgName] = useState('Organization');
  const [extensions, setExtensions] = useState<ExtensionItem[]>([]);
  const [kbDocs, setKbDocs] = useState<KbDocItem[]>([]);
  const [openTickets, setOpenTickets] = useState<OpenTicketItem[]>([]);
  const [activeStatPanel, setActiveStatPanel] = useState<'kb' | 'desks' | 'tickets' | null>('tickets');
  const [resolvingTicketId, setResolvingTicketId] = useState<string | null>(null);
  const [stats, setStats] = useState({ kbCount: 0, pendingRemindersCount: 0, openTicketsCount: 0 });

  const [enabled, setEnabled] = useState(true);
  const [greeting, setGreeting] = useState('');
  const [spokenName, setSpokenName] = useState('');
  const [language, setLanguage] = useState('ne-NP');
  const [voiceTonePreset, setVoiceTonePreset] = useState<VoiceTonePreset>('neutral');
  const [workingHours, setWorkingHours] = useState('10:00 - 17:00');
  const [closedDays, setClosedDays] = useState<string[]>([]);
  const [upcomingHolidays, setUpcomingHolidays] = useState<
    Array<{ id: string; adDate: string; bsDateLabel: string; title: string; type: string }>
  >([]);
  const [defaultTransferExt, setDefaultTransferExt] = useState('');
  const [afterHoursAutoAnswer, setAfterHoursAutoAnswer] = useState(true);
  const [autoBookReminders, setAutoBookReminders] = useState(true);
  const [autoCreateTickets, setAutoCreateTickets] = useState(true);

  useEffect(() => {
    fetch('/api/org/receptionist-chatbot')
      .then((res) => res.json())
      .then((data) => {
        if (!data.error) {
          setOrgName(data.organizationName || 'Organization');
          setExtensions(data.extensions || []);
          setKbDocs(Array.isArray(data.kbDocs) ? data.kbDocs : []);
          setOpenTickets(Array.isArray(data.openTickets) ? data.openTickets : []);
          setStats(data.stats || { kbCount: 0, pendingRemindersCount: 0, openTicketsCount: 0 });
          setEnabled(Boolean(data.receptionist?.enabled ?? true));
          const cfg = data.receptionist?.config || {};
          setGreeting(
            cfg.greeting ||
              'नमस्ते! स्वागत छ। तपाईं कुन सेवा वा विभागको बारेमा बुझ्न चाहनुहुन्छ? आवश्यक परे म सिधै सम्बन्धित डेस्कमा कल पठाइदिनेछु।'
          );
          setSpokenName(cfg.spokenName || '');
          setLanguage(cfg.language || 'ne-NP');
          setVoiceTonePreset(getVoiceTonePreset(cfg.voiceTonePreset));
          setWorkingHours(cfg.workingHours || '10:00 - 17:00');
          setClosedDays(Array.isArray(cfg.closedDays) ? cfg.closedDays : []);
          setUpcomingHolidays(Array.isArray(cfg.upcomingHolidays) ? cfg.upcomingHolidays : []);
          setDefaultTransferExt(cfg.defaultTransferExt || data.extensions?.[0]?.extensionNumber || '');
          setAfterHoursAutoAnswer(Boolean(cfg.afterHoursAutoAnswer ?? true));
          setAutoBookReminders(Boolean(cfg.autoBookReminders ?? true));
          setAutoCreateTickets(Boolean(cfg.autoCreateTickets ?? true));
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const handleResolveTicket = async (ticketId: string) => {
    setResolvingTicketId(ticketId);
    try {
      const res = await fetch('/api/org/receptionist-chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resolve_ticket', ticketId }),
      });
      if (res.ok) {
        setOpenTickets((prev) => prev.filter((t) => t.id !== ticketId));
        setStats((prev) => ({
          ...prev,
          openTicketsCount: Math.max(0, prev.openTicketsCount - 1),
        }));
      }
    } finally {
      setResolvingTicketId(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      const res = await fetch('/api/org/receptionist-chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section: 'receptionist',
          enabled,
          config: {
            greeting,
            spokenName: spokenName.trim(),
            language,
            voiceTonePreset,
            workingHours,
            defaultTransferExt,
            afterHoursAutoAnswer,
            autoBookReminders,
            autoCreateTickets,
          },
        }),
      });
      if (res.ok) {
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 3000);
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-12 flex justify-center items-center">
        <div className="animate-spin rounded-full h-9 w-9 border-2 border-purple-700 border-t-transparent" />
      </div>
    );
  }

  return (
    <ClientModuleGate moduleSlug="ai_receptionist" moduleTitle="AI Business Receptionist">
    <div className="p-4 lg:p-6 space-y-6 pb-10">
      <div className="crystal-glass-box rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-700/12 border border-purple-500/20 text-[11px] font-extrabold uppercase tracking-wider text-purple-900 mb-2">
            <Bot className="w-3.5 h-3.5 text-purple-700" /> 24/7 AI Business Receptionist
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b] tracking-tight">
            {orgName} — Front Desk AI Receptionist
          </h1>
          <p className="text-xs sm:text-sm font-medium text-purple-950/75 mt-1">
            Answers every call on the first ring, logs CRM appointments &amp; tickets, and transfers
            urgent callers directly to human desks.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="px-4 py-2.5 rounded-2xl bg-white/85 border border-purple-200 hover:bg-purple-50 text-xs font-black text-purple-900 inline-flex items-center gap-1.5 transition-colors"
          >
            <BookOpen className="w-4 h-4" /> {showManual ? 'Hide User Manual' : 'User Manual'}
          </button>
          <Link
            href="/capabilities/extensions"
            className="px-4 py-2.5 rounded-2xl bg-white/85 border border-purple-200 hover:bg-purple-50 text-xs font-black text-purple-900 inline-flex items-center gap-1.5 transition-colors"
          >
            <Headphones className="w-4 h-4" /> Office Extensions <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/capabilities/customer-crm?view=reminder"
            className="px-4 py-2.5 rounded-2xl bg-white/85 border border-purple-200 hover:bg-purple-50 text-xs font-black text-purple-900 inline-flex items-center gap-1.5 transition-colors"
          >
            <CalendarCheck className="w-4 h-4" /> CRM Callbacks ({stats.pendingRemindersCount})
          </Link>
        </div>
      </div>

      {showManual && (
        <div className="crystal-glass-box rounded-3xl p-5 sm:p-6 border border-purple-300 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs text-[#1e1b4b]">
          <div className="space-y-1">
            <div className="font-black">1. First-Ring Answering</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              When inbound SIP calls arrive on your company number, the AI greets callers immediately with your customized First-Ring Welcome Greeting in your chosen language.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black">2. Knowledge Base &amp; Notices</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Connected live to your Knowledge Base and Urgent Notice Board so the receptionist answers daily notices, service timings, and FAQs automatically.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black">3. Smart Handoff Desk</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              When a caller asks for a human or an urgent issue requires escalation, the AI sends a live SIP REFER transfer directly to your configured Handoff Desk extension.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black">4. CRM Sync &amp; After Hours</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Automatically logs every call summary, callback reminder, and urgent issue ticket in Customer 360° CRM, and handles calls 24/7 after office desk hours.
            </p>
          </div>
        </div>
      )}

      {/* Desk Hero + Connected Ecosystem Status Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 crystal-glass-box rounded-3xl overflow-hidden flex flex-col">
          <div className="relative h-64 w-full">
            <Image
              src="/images/nexus-receptionist-frontdesk.jpg"
              alt="Desk Receptionist at Nexus AI Calling Center"
              fill
              sizes="(max-width: 1024px) 100vw, 480px"
              className="object-cover object-center"
            />
          </div>

          <div className="p-5 grid grid-cols-3 gap-3 text-center">
            <button
              type="button"
              onClick={() => setActiveStatPanel((p) => (p === 'kb' ? null : 'kb'))}
              className={`crystal-glass-box rounded-2xl p-3 transition-all text-center cursor-pointer ${
                activeStatPanel === 'kb' ? 'ring-2 ring-purple-600 bg-white/90' : 'hover:bg-white/75'
              }`}
            >
              <div className="text-xl font-black text-[#1e1b4b]">{stats.kbCount}</div>
              <div className="text-[10px] font-bold text-purple-950/65 mt-0.5">KB Guides</div>
            </button>
            <button
              type="button"
              onClick={() => setActiveStatPanel((p) => (p === 'desks' ? null : 'desks'))}
              className={`crystal-glass-box rounded-2xl p-3 transition-all text-center cursor-pointer ${
                activeStatPanel === 'desks' ? 'ring-2 ring-purple-600 bg-white/90' : 'hover:bg-white/75'
              }`}
            >
              <div className="text-xl font-black text-[#1e1b4b]">{extensions.length}</div>
              <div className="text-[10px] font-bold text-purple-950/65 mt-0.5">Staff Desks</div>
            </button>
            <button
              type="button"
              onClick={() => setActiveStatPanel((p) => (p === 'tickets' ? null : 'tickets'))}
              className={`crystal-glass-box rounded-2xl p-3 transition-all text-center cursor-pointer ${
                activeStatPanel === 'tickets' ? 'ring-2 ring-rose-600 bg-white/90' : 'hover:bg-white/75'
              }`}
            >
              <div className="text-xl font-black text-rose-700">{stats.openTicketsCount}</div>
              <div className="text-[10px] font-bold text-purple-950/65 mt-0.5">Open Tickets</div>
            </button>
          </div>

          {activeStatPanel && (
            <div className="px-5 pb-5">
              <div className="rounded-2xl bg-white/85 border border-purple-200/80 p-3.5 space-y-2.5 max-h-72 overflow-y-auto">
                {activeStatPanel === 'kb' && (
                  <>
                    <div className="flex items-center justify-between text-xs font-black text-[#1e1b4b]">
                      <span className="flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-purple-700" /> Knowledge Base Guides ({kbDocs.length})
                      </span>
                      <Link href="/capabilities/knowledge-base" className="text-purple-700 hover:underline inline-flex items-center gap-0.5">
                        Manage <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    </div>
                    {kbDocs.length === 0 ? (
                      <p className="text-xs text-slate-500">No KB guides uploaded yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {kbDocs.map((doc) => (
                          <div key={doc.id} className="rounded-xl bg-purple-50/70 border border-purple-100 p-2 text-xs">
                            <div className="font-bold text-[#1e1b4b] truncate">{doc.name}</div>
                            <div className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">{doc.preview}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {activeStatPanel === 'desks' && (
                  <>
                    <div className="flex items-center justify-between text-xs font-black text-[#1e1b4b]">
                      <span className="flex items-center gap-1.5">
                        <PhoneCall className="w-3.5 h-3.5 text-purple-700" /> Staff Desks ({extensions.length})
                      </span>
                      <Link href="/capabilities/extensions" className="text-purple-700 hover:underline inline-flex items-center gap-0.5">
                        Manage <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    </div>
                    {extensions.length === 0 ? (
                      <p className="text-xs text-slate-500">No staff extensions configured yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {extensions.map((ext) => (
                          <div key={ext.id} className="flex items-center justify-between rounded-xl bg-purple-50/70 border border-purple-100 px-3 py-2 text-xs">
                            <div>
                              <span className="font-bold text-[#1e1b4b]">Ext {ext.extensionNumber}</span>
                              <span className="text-slate-600 ml-1.5">— {ext.label}</span>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                              {ext.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {activeStatPanel === 'tickets' && (
                  <>
                    <div className="flex items-center justify-between text-xs font-black text-[#1e1b4b]">
                      <span className="flex items-center gap-1.5">
                        <Ticket className="w-3.5 h-3.5 text-rose-600" /> Open Tickets ({openTickets.length})
                      </span>
                      <Link href="/capabilities/customer-crm" className="text-purple-700 hover:underline inline-flex items-center gap-0.5">
                        Open CRM <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    </div>
                    {openTickets.length === 0 ? (
                      <p className="text-xs text-emerald-700 font-semibold">All tickets resolved!</p>
                    ) : (
                      <div className="space-y-1.5">
                        {openTickets.map((t) => (
                          <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl bg-rose-50/70 border border-rose-100 px-3 py-2 text-xs">
                            <div className="min-w-0">
                              <div className="font-bold text-[#1e1b4b] truncate">{t.title}</div>
                              <div className="text-[11px] text-slate-600">
                                {t.contact?.name || t.contact?.phone || 'Caller'} &bull; {t.priority}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={resolvingTicketId === t.id}
                              onClick={() => void handleResolveTicket(t.id)}
                              className="shrink-0 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold disabled:opacity-60"
                            >
                              {resolvingTicketId === t.id ? '...' : 'Resolve'}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Receptionist Rules & Integrations Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 crystal-glass-box rounded-3xl p-6 sm:p-8 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-purple-900/10 pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-700" />
              <h2 className="text-base font-black text-[#1e1b4b]">
                Receptionist Script &amp; CRM Integration Rules
              </h2>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-extrabold text-[#1e1b4b] cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="rounded border-purple-400 text-purple-700 focus:ring-purple-600"
              />
              Active 24/7
            </label>
          </div>

          <div>
            <label htmlFor="spoken-name" className="block text-xs font-bold uppercase tracking-wider text-purple-950/75 mb-1.5">
              Organization Name Spoken by AI (e.g. नगरपालिका नाम)
            </label>
            <input
              id="spoken-name"
              type="text"
              value={spokenName}
              onChange={(e) => setSpokenName(e.target.value)}
              placeholder={orgName}
              className="w-full rounded-xl p-2.5 text-sm border border-purple-300/40 focus:outline-none focus:ring-2 focus:ring-purple-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-purple-950/75 mb-1.5">
              First-Ring Welcome Greeting
            </label>
            <textarea
              rows={3}
              value={greeting}
              onChange={(e) => setGreeting(e.target.value)}
              className="w-full rounded-2xl p-3.5 text-sm border border-purple-300/40 focus:outline-none focus:ring-2 focus:ring-purple-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-purple-950/75 mb-1.5">
                Primary Voice Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-xl p-2.5 text-sm border border-purple-300/40"
              >
                <option value="ne-NP">Nepali</option>
                <option value="en-US">English</option>
                <option value="bilingual">Nepali + English</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-purple-950/75 mb-1.5">
                <Clock className="w-3.5 h-3.5 inline mr-1" /> Office Desk Hours
              </label>
              <input
                type="text"
                value={workingHours}
                onChange={(e) => setWorkingHours(e.target.value)}
                className="w-full rounded-xl p-2.5 text-sm border border-purple-300/40"
              />
              {(closedDays.length > 0 || upcomingHolidays.length > 0) && (
                <div className="mt-1.5 space-y-1 text-[11px] font-semibold">
                  {closedDays.length > 0 && (
                    <div className="text-rose-700">
                      Closed: {closedDays.join(', ')}
                    </div>
                  )}
                  {upcomingHolidays.length > 0 && (
                    <div className="text-purple-800">
                      {upcomingHolidays.map((h) => `${h.bsDateLabel}: ${h.title} (${h.type})`).join(' • ')}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-purple-950/75 mb-1.5">
                <PhoneCall className="w-3.5 h-3.5 inline mr-1" /> Handoff Desk
              </label>
              <select
                value={defaultTransferExt}
                onChange={(e) => setDefaultTransferExt(e.target.value)}
                className="w-full rounded-xl p-2.5 text-sm border border-purple-300/40"
              >
                <option value="">None (AI handles only)</option>
                {extensions.map((ext) => (
                  <option key={ext.id} value={ext.extensionNumber}>
                    Ext {ext.extensionNumber} — {ext.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <section className="rounded-2xl border border-purple-200/70 bg-white/60 p-4">
            <h3 className="text-xs font-black uppercase tracking-wider text-purple-950/75 mb-3">
              Voice Settings
            </h3>
            <label className="block text-xs font-bold text-purple-950/75 mb-1.5" htmlFor="voice-tone-preset">
              Tone Preset
            </label>
            <select
              id="voice-tone-preset"
              value={voiceTonePreset}
              onChange={(e) => setVoiceTonePreset(e.target.value as VoiceTonePreset)}
              className="w-full sm:max-w-xs rounded-xl p-2.5 text-sm border border-purple-300/40"
            >
              {Object.entries(VOICE_TONE_PRESETS).map(([value, preset]) => (
                <option key={value} value={value}>
                  {preset.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] font-medium text-purple-950/60 mt-2">
              {VOICE_TONE_PRESETS[voiceTonePreset].rate}% rate · {VOICE_TONE_PRESETS[voiceTonePreset].pitch}st base pitch ·{' '}
              {VOICE_TONE_PRESETS[voiceTonePreset].breakMs}ms sentence pause
            </p>
          </section>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-white/70 border border-white cursor-pointer text-xs font-bold text-[#1e1b4b]">
              <input
                type="checkbox"
                checked={afterHoursAutoAnswer}
                onChange={(e) => setAfterHoursAutoAnswer(e.target.checked)}
                className="mt-0.5 rounded text-purple-700"
              />
              <span>Auto-Answer After Office Hours</span>
            </label>
            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-white/70 border border-white cursor-pointer text-xs font-bold text-[#1e1b4b]">
              <input
                type="checkbox"
                checked={autoBookReminders}
                onChange={(e) => setAutoBookReminders(e.target.checked)}
                className="mt-0.5 rounded text-purple-700"
              />
              <span>
                <CalendarCheck className="w-3.5 h-3.5 inline mr-1 text-purple-700" />
                Log Callbacks to CRM Reminders
              </span>
            </label>
            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-white/70 border border-white cursor-pointer text-xs font-bold text-[#1e1b4b]">
              <input
                type="checkbox"
                checked={autoCreateTickets}
                onChange={(e) => setAutoCreateTickets(e.target.checked)}
                className="mt-0.5 rounded text-purple-700"
              />
              <span>
                <Ticket className="w-3.5 h-3.5 inline mr-1 text-rose-600" />
                Create Urgent CRM Tickets
              </span>
            </label>
          </div>

          <div className="flex items-center justify-between pt-2">
            {savedNotice ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" /> Saved &amp; synced to Front Desk Receptionist!
              </span>
            ) : (
              <span className="text-[11px] font-medium text-purple-950/60">
                Connected directly to Knowledge Base, Office Extensions &amp; Customer 360° CRM.
              </span>
            )}

            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-lg hover:scale-[1.01] transition-transform"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Receptionist Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
    </ClientModuleGate>
  );
}
