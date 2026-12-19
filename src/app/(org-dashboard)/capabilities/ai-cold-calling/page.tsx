'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  PhoneOutgoing,
  Plus,
  Play,
  Pause,
  Users,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  PhoneCall,
  Trash2,
  Ban,
  Search,
  RefreshCw,
  FileText,
  X,
  Upload,
  ShieldCheck,
  BookOpen,
} from 'lucide-react';
import { Button } from '@/components/Button';
import { ClientModuleGate } from '@/components/layout/ClientModuleGate';
import { OutreachConnectorsPanel } from '@/components/outreach/OutreachConnectorsPanel';

interface CampaignItem {
  id: string;
  name: string;
  status: string;
  totalContacts: number;
  processedCount: number;
  successCount: number;
  pitchScript: string | null;
  objectionRules: string | null;
  language: string;
  transferExt: string | null;
  concurrency: number;
  workingHoursStart: string | null;
  workingHoursEnd: string | null;
  isDncRespect: boolean;
  scheduledAt?: string | null;
  autoStart?: boolean;
  _count?: { leads: number };
}

interface ColdLeadItem {
  id: string;
  name: string | null;
  phoneNumber: string;
  company: string | null;
  status: string;
  outcome: string;
  attempts: number;
  lastAttemptAt: string | null;
  aiSummary: string | null;
  transcript: string | null;
}

interface ExtensionOption {
  id: string;
  extensionNumber: string;
  label: string;
  assignedName: string | null;
  status: string;
}

function parseLeadLines(rawText: string): Array<{ name?: string; phoneNumber: string; company?: string }> {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed: Array<{ name?: string; phoneNumber: string; company?: string }> = [];
  for (const line of lines) {
    const parts = line.split(/[,\t|]/).map((p) => p.trim());
    if (parts.length === 1) {
      parsed.push({ phoneNumber: parts[0] });
    } else if (parts.length === 2) {
      const firstHasLetters = /[a-zA-Z\u0900-\u097F]/.test(parts[0]);
      if (firstHasLetters) parsed.push({ name: parts[0], phoneNumber: parts[1] });
      else parsed.push({ phoneNumber: parts[0], name: parts[1] });
    } else {
      parsed.push({ name: parts[0], phoneNumber: parts[1], company: parts[2] });
    }
  }
  return parsed;
}

export default function AiColdCallingPage() {
  const [loading, setLoading] = useState(true);
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
  const [activeCampaignId, setActiveCampaignId] = useState<string>('');
  const [leads, setLeads] = useState<ColdLeadItem[]>([]);
  const [extensions, setExtensions] = useState<ExtensionOption[]>([]);
  const [crmContactsCount, setCrmContactsCount] = useState(0);
  const [serviceGuard, setServiceGuard] = useState({
    isLineActive: false,
    isAiReady: false,
    channelCapacity: 0,
    remainingMinutes: 0,
  });

  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [runningBatch, setRunningBatch] = useState(false);
  const [savingPitch, setSavingPitch] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('ALL');
  const [transcriptLead, setTranscriptLead] = useState<ColdLeadItem | null>(null);

  // Create Campaign / Import Leads modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    language: 'ne-NP',
    pitchScript:
      'नमस्ते {{name}} ज्यू, म हाम्रो डिजिटल सेवा टिमबाट बोल्दै छु। तपाईंको व्यवसायको फोन र ग्राहक सेवा स्वचालित बनाउनेबारे एक मिनेट कुरा गर्न मिल्छ?',
    objectionRules:
      'If busy, politely offer a callback time. If they ask price or want a demo, transfer to our specialist.',
    transferExt: '',
    concurrency: 1,
    workingHoursStart: '09:30',
    workingHoursEnd: '17:30',
    scheduledAt: '',
    autoStart: true,
    importFromCrm: true,
    rawLeadsText: '',
  });

  // Add More Leads inline box
  const [showAddLeadsModal, setShowAddLeadsModal] = useState(false);

  useEffect(() => {
    if (!showCreateModal && !showAddLeadsModal && !transcriptLead) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCreateModal(false);
        setShowAddLeadsModal(false);
        setTranscriptLead(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCreateModal, showAddLeadsModal, transcriptLead]);
  const [extraLeadsText, setExtraLeadsText] = useState('');
  const [extraImportCrm, setExtraImportCrm] = useState(false);

  // Active campaign editable pitch state
  const [pitchDraft, setPitchDraft] = useState({
    pitchScript: '',
    objectionRules: '',
    language: 'ne-NP',
    transferExt: '',
    concurrency: 1,
    scheduledAt: '',
    autoStart: true,
  });

  const loadWorkspace = useCallback(
    async (targetCampaignId?: string) => {
      try {
        const cid = targetCampaignId ?? activeCampaignId;
        const url = cid
          ? `/api/org/cold-calling?campaignId=${encodeURIComponent(cid)}`
          : '/api/org/cold-calling';
        const res = await fetch(url);
        if (!res.ok) return;
        const data = await res.json();

        setCampaigns(data.campaigns || []);
        const resolvedId = data.activeCampaignId || '';
        setActiveCampaignId(resolvedId);
        setLeads(data.leads || []);
        setExtensions(data.extensions || []);
        setCrmContactsCount(data.crmContactsCount || 0);
        if (data.serviceGuard) setServiceGuard(data.serviceGuard);

        const activeCamp = (data.campaigns || []).find((c: CampaignItem) => c.id === resolvedId);
        if (activeCamp) {
          setPitchDraft({
            pitchScript: activeCamp.pitchScript || '',
            objectionRules: activeCamp.objectionRules || '',
            language: activeCamp.language || 'ne-NP',
            transferExt: activeCamp.transferExt || '',
            concurrency: activeCamp.concurrency || 1,
            scheduledAt: activeCamp.scheduledAt ? activeCamp.scheduledAt.slice(0, 16) : '',
            autoStart: activeCamp.autoStart !== false,
          });
        }
      } finally {
        setLoading(false);
      }
    },
    [activeCampaignId]
  );

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (!active) return;
      await loadWorkspace('');
    };
    void init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeCampaign = campaigns.find((c) => c.id === activeCampaignId) || null;

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setBanner(null);
    try {
      const parsedLeads = parseLeadLines(createForm.rawLeadsText);
      const res = await fetch('/api/org/cold-calling', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create-campaign',
          name: createForm.name,
          language: createForm.language,
          pitchScript: createForm.pitchScript,
          objectionRules: createForm.objectionRules,
          transferExt: createForm.transferExt,
          concurrency: createForm.concurrency,
          workingHoursStart: createForm.workingHoursStart,
          workingHoursEnd: createForm.workingHoursEnd,
          scheduledAt: createForm.scheduledAt ? new Date(createForm.scheduledAt).toISOString() : '',
          autoStart: createForm.autoStart,
          importFromCrm: createForm.importFromCrm,
          leads: parsedLeads,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ ok: false, text: data.error || 'Failed to create campaign.' });
        return;
      }
      setShowCreateModal(false);
      setCreateForm((prev) => ({ ...prev, name: '', rawLeadsText: '' }));
      setBanner({
        ok: true,
        text: `Campaign "${data.campaign.name}" created with ${data.addedLeads} verified lead(s).`,
      });
      await loadWorkspace(data.campaign.id);
    } finally {
      setCreating(false);
    }
  };

  const handleSavePitchSettings = async () => {
    if (!activeCampaign) return;
    setSavingPitch(true);
    setBanner(null);
    try {
      const res = await fetch('/api/org/cold-calling', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-campaign',
          campaignId: activeCampaign.id,
          ...pitchDraft,
          scheduledAt: pitchDraft.scheduledAt ? new Date(pitchDraft.scheduledAt).toISOString() : '',
        }),
      });
      if (res.ok) {
        setBanner({ ok: true, text: 'AI Cold Call pitch and pacing saved.' });
        await loadWorkspace(activeCampaign.id);
      }
    } finally {
      setSavingPitch(false);
    }
  };

  const handleAddLeads = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCampaign) return;
    const parsedLeads = parseLeadLines(extraLeadsText);
    const res = await fetch('/api/org/cold-calling', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'add-leads',
        campaignId: activeCampaign.id,
        leads: parsedLeads,
        importFromCrm: extraImportCrm,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setShowAddLeadsModal(false);
      setExtraLeadsText('');
      setExtraImportCrm(false);
      setBanner({ ok: true, text: `Added ${data.addedLeads} new lead(s) to queue.` });
      await loadWorkspace(activeCampaign.id);
    }
  };

  const handleRunDialBatch = async (singleLeadId?: string) => {
    if (!activeCampaign) return;
    setRunningBatch(true);
    setBanner(null);
    try {
      const res = await fetch('/api/org/cold-calling/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          campaignId: activeCampaign.id,
          ...(singleLeadId ? { leadId: singleLeadId } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ ok: false, text: data.error || 'Could not start cold calling.' });
      } else {
        setBanner({
          ok: data.started > 0,
          text:
            data.message ||
            `Batch dispatched: ${data.started} call(s) ringing now${
              data.failed > 0 ? `, ${data.failed} failed` : ''
            }.`,
        });
      }
      await loadWorkspace(activeCampaign.id);
    } finally {
      setRunningBatch(false);
    }
  };

  const handlePauseCampaign = async () => {
    if (!activeCampaign) return;
    const res = await fetch('/api/org/cold-calling', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update-campaign',
        campaignId: activeCampaign.id,
        status: 'PAUSED',
      }),
    });
    if (res.ok) {
      setBanner({ ok: true, text: 'Campaign paused.' });
      await loadWorkspace(activeCampaign.id);
    }
  };

  useEffect(() => {
    if (!activeCampaign?.scheduledAt || !activeCampaign.autoStart || activeCampaign.status !== 'PENDING') {
      return;
    }
    const timer = setInterval(() => {
      const dueAt = new Date(activeCampaign.scheduledAt!).getTime();
      if (!Number.isNaN(dueAt) && Date.now() >= dueAt && !runningBatch) {
        void handleRunDialBatch();
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [activeCampaign?.id, activeCampaign?.scheduledAt, activeCampaign?.autoStart, activeCampaign?.status, runningBatch]);

  const handleMarkDnc = async (leadId: string) => {
    const res = await fetch('/api/org/cold-calling', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark-dnc', leadId }),
    });
    if (res.ok) await loadWorkspace(activeCampaignId);
  };

  const handleDeleteLead = async (leadId: string) => {
    const res = await fetch(`/api/org/cold-calling?kind=lead&id=${encodeURIComponent(leadId)}`, {
      method: 'DELETE',
    });
    if (res.ok) await loadWorkspace(activeCampaignId);
  };

  const handleDeleteCampaign = async (id: string) => {
    if (!confirm('Delete this AI Cold Calling campaign and all its leads?')) return;
    const res = await fetch(`/api/org/cold-calling?kind=campaign&id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) await loadWorkspace('');
  };

  const totalLeads = leads.length;
  const hotLeadsCount = leads.filter((l) => l.outcome === 'HOT_LEAD' || l.outcome === 'CALLBACK').length;
  const missedOrDncCount = leads.filter(
    (l) => l.status === 'DNC' || l.status === 'FAILED' || l.outcome === 'NO_ANSWER'
  ).length;
  const completedCount = leads.filter((l) => l.status === 'COMPLETED').length;
  const progressPct = totalLeads > 0 ? Math.round((completedCount / totalLeads) * 100) : 0;

  const filteredLeads = leads.filter((l) => {
    const q = searchQuery.toLowerCase();
    const matchText =
      !q ||
      (l.name || '').toLowerCase().includes(q) ||
      l.phoneNumber.includes(q) ||
      (l.company || '').toLowerCase().includes(q);
    const matchFilter =
      outcomeFilter === 'ALL'
        ? true
        : outcomeFilter === 'DNC' || outcomeFilter === 'DIALING' || outcomeFilter === 'PENDING'
          ? l.status === outcomeFilter
          : l.outcome === outcomeFilter;
    return matchText && matchFilter;
  });

  if (loading) {
    return (
      <div className="p-12 flex justify-center items-center h-full">
        <div className="animate-spin rounded-full h-9 w-9 border-2 border-purple-700 border-t-transparent" />
      </div>
    );
  }

  return (
    <ClientModuleGate moduleSlug="ai_cold_calling" moduleTitle="AI Cold Calling">
    <div className="h-full flex flex-col gap-6 pb-10">
      {/* Header */}
      <div className="crystal-glass-box rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-700/12 border border-purple-700/20 text-[11px] font-bold uppercase tracking-wider text-purple-900 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-purple-700" /> Autonomous Outbound Outreach
          </span>
          <h1 className="text-3xl font-black text-[#1e1b4b] flex items-center gap-2.5 tracking-tight">
            <PhoneOutgoing className="w-7 h-7 text-purple-700" /> AI Cold Calling
          </h1>
          <p className="text-sm font-medium text-purple-950/70 mt-1">
            Launch automated Nepali/English AI outreach campaigns, qualify leads, and transfer hot prospects live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white/85 border border-purple-200 hover:bg-purple-50 text-xs font-black text-purple-900 transition-colors"
          >
            <BookOpen className="w-4 h-4" />
            <span>{showGuide ? 'Hide User Manual' : 'User Manual'}</span>
          </button>
          {campaigns.length > 0 && (
            <select
              value={activeCampaignId}
              onChange={(e) => {
                setActiveCampaignId(e.target.value);
                loadWorkspace(e.target.value);
              }}
              className="bg-white/85 border border-white/95 rounded-2xl px-4 py-2.5 text-sm font-bold text-[#1e1b4b] outline-none"
            >
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c._count?.leads ?? c.totalContacts} leads)
                </option>
              ))}
            </select>
          )}
          <Button
            onClick={() => setShowCreateModal(true)}
            className="rounded-2xl py-2.5 px-5 flex items-center gap-2"
          >
            <Plus className="w-4 h-4" /> New Cold Campaign
          </Button>
        </div>
      </div>

      {/* User Manual */}
      {showGuide && (
        <div className="crystal-glass-box rounded-3xl p-5 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs border border-purple-300">
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">1. Create Campaign</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Click &quot;+ New Cold Campaign&quot; to set up your outbound AI calling campaign. Add a name, choose the language (Nepali/English), and write your opening pitch script.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">2. Import Leads</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Paste phone numbers (one per line) or import from your Customer CRM. Each lead is validated and de-duplicated before entering the dial queue.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">3. AI Dialing &amp; Qualification</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              The AI engine dials each lead, delivers your pitch, handles objections based on your rules, and classifies outcomes (Hot Lead, Callback, No Answer, DNC).
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">4. Live Transfer &amp; CRM Sync</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Hot leads are instantly transferred to your chosen office extension via SIP REFER. All call results, transcripts, and AI summaries sync to Customer 360° CRM automatically.
            </p>
          </div>
        </div>
      )}

      {banner && (
        <div
          className={`p-4 rounded-2xl border text-sm font-semibold flex items-center justify-between gap-3 ${
            banner.ok
              ? 'crystal-glass-box border-purple-400/40 text-purple-950'
              : 'bg-gradient-to-r from-orange-500/15 to-rose-500/15 border-rose-400/40 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.ok ? (
              <CheckCircle2 className="w-5 h-5 text-purple-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button onClick={() => setBanner(null)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="crystal-glass-box rounded-3xl p-5">
          <div className="text-xs font-extrabold uppercase text-purple-950/65 tracking-wider flex items-center justify-between">
            <span>Lead Queue</span>
            <Users className="w-4 h-4 text-purple-700" />
          </div>
          <div className="text-3xl font-black text-[#1e1b4b] mt-2">{totalLeads}</div>
          <div className="mt-2 h-2 w-full rounded-full bg-purple-950/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-purple-700 to-violet-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="text-[11px] font-semibold text-purple-950/60 mt-1.5">
            {completedCount} of {totalLeads} calls completed ({progressPct}%)
          </p>
        </div>

        <div className="crystal-glass-box rounded-3xl p-5">
          <div className="text-xs font-extrabold uppercase text-purple-950/65 tracking-wider">
            Hot Leads &amp; Callbacks
          </div>
          <div className="text-3xl font-black text-purple-800 mt-2">{hotLeadsCount}</div>
          <p className="text-xs font-semibold text-purple-950/65 mt-1">
            Auto-qualified &amp; synced to Customer CRM
          </p>
        </div>

        <div className="crystal-glass-box rounded-3xl p-5 border-rose-200/80">
          <div className="text-xs font-extrabold uppercase text-purple-950/65 tracking-wider flex items-center justify-between">
            <span>No Answer / DNC</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-3xl font-black text-rose-700 mt-2">{missedOrDncCount}</div>
          <p className="text-xs font-semibold text-purple-950/65 mt-1">
            Skipped or unreachable numbers
          </p>
        </div>

        {/* White-labeled Voice Readiness Card */}
        <div className="crystal-glass-box rounded-3xl p-5">
          <div className="text-xs font-extrabold uppercase text-purple-950/65 tracking-wider flex items-center justify-between">
            <span>Service Readiness</span>
            <ShieldCheck className="w-4 h-4 text-purple-700" />
          </div>
          <div className="text-2xl font-black text-[#1e1b4b] mt-2">
            {serviceGuard.isLineActive ? 'Line Ready' : 'Line Pending'}
          </div>
          <p className="text-xs font-semibold text-purple-950/65 mt-1">
            {serviceGuard.remainingMinutes.toLocaleString()} min left • {serviceGuard.channelCapacity} channels
          </p>
          {serviceGuard.remainingMinutes <= 0 && (
            <Link href="/billing" className="text-xs font-bold text-rose-600 hover:underline mt-1 inline-block">
              Recharge minutes &rarr;
            </Link>
          )}
        </div>
      </div>

      <OutreachConnectorsPanel />

      {!activeCampaign ? (
        <div className="crystal-glass-box rounded-3xl p-12 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-purple-700/12 border border-purple-400/25 flex items-center justify-center mx-auto text-purple-800">
            <PhoneOutgoing className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-black text-[#1e1b4b]">Create Your First AI Cold Calling Campaign</h2>
          <p className="text-sm text-purple-950/70 max-w-lg mx-auto font-medium">
            Import numbers from Customer CRM or paste a list, write your Nepali/English AI opening pitch, and start automated outreach calls in seconds.
          </p>
          <Button onClick={() => setShowCreateModal(true)} className="px-6 py-3">
            Launch First Campaign
          </Button>
        </div>
      ) : (
        <>
          {/* Campaign Pitch Studio & Live Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 crystal-glass-box rounded-3xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black text-[#1e1b4b]">{activeCampaign.name} — AI Pitch Studio</h2>
                  <p className="text-xs text-purple-950/65 font-medium">
                    Use <code className="px-1.5 py-0.5 rounded bg-purple-700/10">{'{{name}}'}</code> to personalize the greeting for each lead.
                  </p>
                </div>
                <span
                  className={`text-[11px] font-black uppercase px-3 py-1 rounded-full ${
                    activeCampaign.status === 'RUNNING'
                      ? 'bg-purple-700 text-white'
                      : 'bg-white/80 text-purple-900 border border-purple-300/40'
                  }`}
                >
                  {activeCampaign.status}
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-purple-950/75 mb-1">
                    Opening Pitch Script
                  </label>
                  <textarea
                    value={pitchDraft.pitchScript}
                    onChange={(e) => setPitchDraft({ ...pitchDraft, pitchScript: e.target.value })}
                    className="w-full bg-white/85 border border-white/95 rounded-2xl p-3.5 text-sm text-[#1e1b4b] outline-none min-h-[82px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-purple-950/75 mb-1">
                    Objection Handling &amp; Qualification Rules
                  </label>
                  <textarea
                    value={pitchDraft.objectionRules}
                    onChange={(e) => setPitchDraft({ ...pitchDraft, objectionRules: e.target.value })}
                    className="w-full bg-white/85 border border-white/95 rounded-2xl p-3.5 text-sm text-[#1e1b4b] outline-none min-h-[70px]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase text-purple-950/75 mb-1">
                      Language
                    </label>
                    <select
                      value={pitchDraft.language}
                      onChange={(e) => setPitchDraft({ ...pitchDraft, language: e.target.value })}
                      className="w-full bg-white/85 border border-white/95 rounded-xl p-2.5 text-sm outline-none"
                    >
                      <option value="ne-NP">Nepali (नेपाली)</option>
                      <option value="en-US">English</option>
                      <option value="hi-IN">Hindi (हिन्दी)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-purple-950/75 mb-1">
                      Hot-Lead Live Transfer
                    </label>
                    <select
                      value={pitchDraft.transferExt}
                      onChange={(e) => setPitchDraft({ ...pitchDraft, transferExt: e.target.value })}
                      className="w-full bg-white/85 border border-white/95 rounded-xl p-2.5 text-sm outline-none"
                    >
                      <option value="">No Transfer (Log to CRM only)</option>
                      {extensions.map((ext) => (
                        <option key={ext.id} value={ext.extensionNumber}>
                          Ext {ext.extensionNumber} — {ext.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-purple-950/75 mb-1">
                      Batch Concurrency
                    </label>
                    <select
                      value={pitchDraft.concurrency}
                      onChange={(e) => setPitchDraft({ ...pitchDraft, concurrency: Number(e.target.value) })}
                      className="w-full bg-white/85 border border-white/95 rounded-xl p-2.5 text-sm outline-none"
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          {n} Call{n > 1 ? 's' : ''} / Batch
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white/60 border border-purple-200/70 rounded-2xl p-3.5">
                  <div>
                    <label
                      htmlFor="pitch-schedule-datetime"
                      className="block text-xs font-bold uppercase text-purple-950/75 mb-1"
                    >
                      Schedule Call Date &amp; Time (Optional)
                    </label>
                    <input
                      id="pitch-schedule-datetime"
                      type="datetime-local"
                      value={pitchDraft.scheduledAt}
                      onChange={(e) => setPitchDraft({ ...pitchDraft, scheduledAt: e.target.value })}
                      className="w-full bg-white border border-purple-200 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-2 text-xs font-bold text-[#1e1b4b] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pitchDraft.autoStart}
                        onChange={(e) => setPitchDraft({ ...pitchDraft, autoStart: e.target.checked })}
                        className="rounded border-purple-300 text-purple-700"
                      />
                      Auto-dispatch when scheduled time arrives
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap justify-between items-center pt-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleDeleteCampaign(activeCampaign.id)}
                    className="text-xs font-bold text-rose-600 hover:underline flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Campaign
                  </button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleSavePitchSettings}
                    disabled={savingPitch}
                  >
                    {savingPitch ? 'Saving...' : 'Save Pitch & Pacing'}
                  </Button>
                </div>
              </div>
            </div>

            {/* Live Dialer Control Card */}
            <div className="lg:col-span-4 crystal-glass-box rounded-3xl p-6 flex flex-col justify-between space-y-4">
              <div>
                <h3 className="text-lg font-black text-[#1e1b4b]">Live Dialer Control</h3>
                <p className="text-xs text-purple-950/65 font-medium mt-1">
                  Dispatches outbound AI calls through your organization&apos;s provisioned voice line &amp; syncs results to CRM.
                </p>
              </div>

              <div className="space-y-3">
                <Button
                  type="button"
                  onClick={() => handleRunDialBatch()}
                  disabled={runningBatch}
                  className="w-full py-3.5 flex items-center justify-center gap-2 text-sm font-bold"
                >
                  <Play className="w-4 h-4" />
                  {runningBatch ? 'Dialing Batch...' : `Dial Next Batch (${pitchDraft.concurrency})`}
                </Button>

                <div className="grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handlePauseCampaign}
                    className="flex items-center justify-center gap-1.5"
                  >
                    <Pause className="w-4 h-4" /> Pause
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => loadWorkspace(activeCampaign.id)}
                    className="flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-4 h-4" /> Refresh
                  </Button>
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowAddLeadsModal(true)}
                  className="w-full flex items-center justify-center gap-2"
                >
                  <Upload className="w-4 h-4" /> Add / Import More Leads
                </Button>
              </div>
            </div>
          </div>

          {/* Leads Outcome Table */}
          <div className="crystal-glass-box rounded-3xl overflow-hidden">
            <div className="p-4 border-b border-purple-950/10 flex flex-wrap items-center justify-between gap-3 bg-white/35">
              <div className="relative w-full max-w-sm">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-purple-900/50" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search lead name, phone, company..."
                  className="w-full bg-white/85 border border-white/95 rounded-xl pl-10 pr-4 py-2 text-sm outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {['ALL', 'PENDING', 'DIALING', 'HOT_LEAD', 'CALLBACK', 'NOT_INTERESTED', 'DNC'].map((f) => (
                  <button
                    key={f}
                    onClick={() => setOutcomeFilter(f)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors ${
                      outcomeFilter === f
                        ? 'bg-purple-700 text-white'
                        : 'bg-white/65 text-purple-950/75 hover:bg-white'
                    }`}
                  >
                    {f.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-white/40 text-purple-950/65 uppercase font-bold text-[11px] border-b border-purple-950/10">
                  <tr>
                    <th className="px-6 py-4">Lead</th>
                    <th className="px-6 py-4">Phone</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4">AI Outcome</th>
                    <th className="px-6 py-4">Attempts</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-950/10">
                  {filteredLeads.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-purple-950/60 font-medium">
                        No leads found for this filter. Click &quot;Add / Import More Leads&quot; to populate the queue.
                      </td>
                    </tr>
                  ) : (
                    filteredLeads.map((lead) => {
                      const isNegative =
                        lead.status === 'FAILED' ||
                        lead.status === 'DNC' ||
                        lead.outcome === 'NO_ANSWER' ||
                        lead.outcome === 'NOT_INTERESTED';
                      return (
                        <tr key={lead.id} className="hover:bg-white/45 transition-colors">
                          <td className="px-6 py-4">
                            <div className="font-bold text-[#1e1b4b]">{lead.name || 'Prospect'}</div>
                            {lead.company && (
                              <div className="text-xs text-purple-950/60">{lead.company}</div>
                            )}
                          </td>
                          <td className="px-6 py-4 font-mono text-xs font-bold text-purple-900">
                            {lead.phoneNumber}
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full ${
                                lead.status === 'DNC' || lead.status === 'FAILED'
                                  ? 'bg-rose-500/15 text-rose-800 border border-rose-400/35'
                                  : lead.status === 'DIALING'
                                    ? 'bg-purple-700 text-white'
                                    : 'bg-white/80 text-purple-900 border border-purple-300/40'
                              }`}
                            >
                              {lead.status}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                                lead.outcome === 'HOT_LEAD' || lead.outcome === 'CALLBACK'
                                  ? 'bg-purple-700/15 text-purple-900 border border-purple-400/40'
                                  : isNegative
                                    ? 'bg-gradient-to-r from-orange-500/15 to-rose-500/20 text-rose-800 border border-rose-400/35'
                                    : 'bg-white/60 text-purple-950/60'
                              }`}
                            >
                              {lead.outcome}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-xs font-bold text-purple-950/70">
                            {lead.attempts}
                          </td>
                          <td className="px-6 py-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {(lead.aiSummary || lead.transcript) && (
                                <button
                                  type="button"
                                  onClick={() => setTranscriptLead(lead)}
                                  className="px-2.5 py-1.5 rounded-xl bg-white/85 border border-purple-300/40 text-xs font-bold text-purple-900 inline-flex items-center gap-1"
                                >
                                  <FileText className="w-3.5 h-3.5" /> Notes
                                </button>
                              )}
                              {lead.status !== 'DNC' && (
                                <button
                                  type="button"
                                  onClick={() => handleRunDialBatch(lead.id)}
                                  className="px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-bold inline-flex items-center gap-1"
                                >
                                  <PhoneCall className="w-3.5 h-3.5" /> Call
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleMarkDnc(lead.id)}
                                className="p-2 text-amber-700 hover:bg-amber-500/15 rounded-xl"
                                title="Mark Do-Not-Call (DNC)"
                              >
                                <Ban className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteLead(lead.id)}
                                className="p-2 text-rose-600 hover:bg-rose-500/15 rounded-xl"
                                title="Delete lead"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Create Campaign Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-purple-950/35 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreateModal(false);
          }}
        >
          <div className="crystal-glass-box rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col">
            <div className="p-6 border-b border-purple-950/10 flex justify-between items-center bg-white/40">
              <h3 className="text-lg font-black text-[#1e1b4b]">Create AI Cold Calling Campaign</h3>
              <button type="button" aria-label="Close modal" onClick={() => setShowCreateModal(false)} className="p-1.5 rounded-lg text-purple-900">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCampaign} className="p-6 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-purple-950/75 mb-1">
                    Campaign Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={createForm.name}
                    onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                    placeholder="e.g. Kathmandu Enterprise Outreach"
                    className="w-full bg-white/85 border border-white/95 rounded-xl px-4 py-2.5 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-purple-950/75 mb-1">
                    Language
                  </label>
                  <select
                    value={createForm.language}
                    onChange={(e) => setCreateForm({ ...createForm, language: e.target.value })}
                    className="w-full bg-white/85 border border-white/95 rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  >
                    <option value="ne-NP">Nepali (नेपाली)</option>
                    <option value="en-US">English</option>
                    <option value="hi-IN">Hindi (हिन्दी)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-purple-950/75 mb-1">
                  AI Opening Pitch
                </label>
                <textarea
                  value={createForm.pitchScript}
                  onChange={(e) => setCreateForm({ ...createForm, pitchScript: e.target.value })}
                  className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none min-h-[76px]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-purple-950/75 mb-1">
                  Paste Leads (Optional: Name, 98XXXXXXXX, Company — one per line)
                </label>
                <textarea
                  value={createForm.rawLeadsText}
                  onChange={(e) => setCreateForm({ ...createForm, rawLeadsText: e.target.value })}
                  placeholder={'Ram Thapa, 9841000001, Everest Tech\nSita Gurung, 9851000002, Himalaya Mart'}
                  className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-xs font-mono outline-none min-h-[92px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white/60 border border-purple-200/70 rounded-2xl p-3.5">
                <div>
                  <label
                    htmlFor="create-schedule-datetime"
                    className="block text-xs font-bold uppercase text-purple-950/75 mb-1"
                  >
                    Schedule Call Date &amp; Time (Optional)
                  </label>
                  <input
                    id="create-schedule-datetime"
                    type="datetime-local"
                    value={createForm.scheduledAt}
                    onChange={(e) => setCreateForm({ ...createForm, scheduledAt: e.target.value })}
                    className="w-full bg-white border border-purple-200 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 text-xs font-bold text-[#1e1b4b] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createForm.autoStart}
                      onChange={(e) => setCreateForm({ ...createForm, autoStart: e.target.checked })}
                      className="rounded border-purple-300 text-purple-700"
                    />
                    Auto-dispatch at scheduled time
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm font-semibold text-[#1e1b4b] cursor-pointer">
                <input
                  type="checkbox"
                  checked={createForm.importFromCrm}
                  onChange={(e) => setCreateForm({ ...createForm, importFromCrm: e.target.checked })}
                  className="rounded border-purple-300 text-purple-700"
                />
                Also import valid phone numbers from Customer CRM ({crmContactsCount} available)
              </label>

              <div className="flex gap-3 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={creating} className="flex-1">
                  {creating ? 'Creating...' : 'Create Campaign'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Leads Modal */}
      {showAddLeadsModal && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-purple-950/35 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddLeadsModal(false);
          }}
        >
          <div className="crystal-glass-box rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="p-6 border-b border-purple-950/10 flex justify-between items-center bg-white/40">
              <h3 className="text-lg font-black text-[#1e1b4b]">Add Leads to Queue</h3>
              <button type="button" aria-label="Close modal" onClick={() => setShowAddLeadsModal(false)} className="p-1.5 rounded-lg text-purple-900">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddLeads} className="p-6 space-y-4">
              <textarea
                value={extraLeadsText}
                onChange={(e) => setExtraLeadsText(e.target.value)}
                placeholder={'Hari Adhikari, 9841222333, Nepal Corp\n9812345678'}
                className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-xs font-mono outline-none min-h-[120px]"
              />
              <label className="flex items-center gap-2 text-sm font-semibold text-[#1e1b4b] cursor-pointer">
                <input
                  type="checkbox"
                  checked={extraImportCrm}
                  onChange={(e) => setExtraImportCrm(e.target.checked)}
                />
                Import from Customer CRM Contacts ({crmContactsCount})
              </label>
              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowAddLeadsModal(false)}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button type="submit" className="flex-1">
                  Add Leads
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transcript / Summary Modal */}
      {transcriptLead && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-purple-950/35 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTranscriptLead(null);
          }}
        >
          <div className="crystal-glass-box rounded-3xl w-full max-w-lg p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-lg font-black text-[#1e1b4b]">
                  {transcriptLead.name || transcriptLead.phoneNumber}
                </h3>
                <p className="text-xs font-bold text-purple-800">{transcriptLead.outcome}</p>
              </div>
              <button type="button" aria-label="Close transcript modal" onClick={() => setTranscriptLead(null)} className="p-1.5 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            {transcriptLead.aiSummary && (
              <div className="p-3.5 rounded-2xl bg-white/75 border border-white/90 text-xs text-[#1e1b4b]">
                {transcriptLead.aiSummary}
              </div>
            )}
            {transcriptLead.transcript && (
              <pre className="p-3.5 rounded-2xl bg-white/65 border border-white/90 text-xs whitespace-pre-wrap font-sans max-h-64 overflow-y-auto text-purple-950/85">
                {transcriptLead.transcript}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
    </ClientModuleGate>
  );
}
