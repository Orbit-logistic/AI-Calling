'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart2,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  Mic,
  Pause,
  PhoneForwarded,
  PhoneOff,
  Play,
  RefreshCw,
  Settings2,
  Square,
  Upload,
  Users,
  Volume2,
} from 'lucide-react';

interface BroadcastMetrics {
  total: number;
  pending: number;
  ringing: number;
  completed: number;
  failed: number;
  dnc: number;
  answered: number;
}

interface BroadcastCampaign {
  id: string;
  name: string;
  type: string;
  status: string;
  pitchScript?: string | null;
  language: string;
  concurrency: number;
  totalContacts: number;
  processedCount: number;
  successCount: number;
  createdAt: string;
  metrics: BroadcastMetrics;
}

interface ExtensionOption {
  id: string;
  extensionNumber: string;
  label: string;
}

interface CsvLeadRow {
  name?: string;
  phoneNumber: string;
  company?: string;
}

export default function VoiceBroadcastingConfig() {
  const [activeTab, setActiveTab] = useState<'new' | 'active' | 'history'>('new');
  const [showManual, setShowManual] = useState(false);

  const [campaigns, setCampaigns] = useState<BroadcastCampaign[]>([]);
  const [extensions, setExtensions] = useState<ExtensionOption[]>([]);
  const [crmContactsCount, setCrmContactsCount] = useState(0);
  const [callerIds, setCallerIds] = useState<Array<{ id: string; label: string }>>([]);
  const [hasActiveTrunk, setHasActiveTrunk] = useState(false);

  // New Broadcast Form
  const [broadcastName, setBroadcastName] = useState('Customer Announcement Broadcast');
  const [audioMode, setAudioMode] = useState<'tts' | 'upload'>('tts');
  const [uploadedAudioName, setUploadedAudioName] = useState<string | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  const [voiceLanguage, setVoiceLanguage] = useState('ne-NP');
  const [voiceActor, setVoiceActor] = useState('Sophia (Natural Warm)');
  const [scriptText, setScriptText] = useState(
    'Hello {{first_name}}, this is an automated reminder from our office regarding your upcoming schedule.'
  );
  const [previewingAudio, setPreviewingAudio] = useState(false);

  const [audienceSource, setAudienceSource] = useState<'crm' | 'csv'>('crm');
  const [csvLeads, setCsvLeads] = useState<CsvLeadRow[]>([]);
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const [dtmfTransferEnabled, setDtmfTransferEnabled] = useState(true);
  const [transferExt, setTransferExt] = useState('');
  const [dtmfDncEnabled, setDtmfDncEnabled] = useState(true);

  const [selectedCallerId, setSelectedCallerId] = useState('');
  const [concurrency, setConcurrency] = useState(5);
  const [amdVoicemailDrop, setAmdVoicemailDrop] = useState(true);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const applyHubPayload = useCallback(
    (payload: {
      campaigns?: BroadcastCampaign[];
      extensions?: ExtensionOption[];
      crmContactsCount?: number;
      sipStatus?: {
        hasActiveTrunk?: boolean;
        callerIds?: Array<{ id: string; label: string }>;
      };
    }) => {
      const broadcasts = (payload.campaigns || []).filter((c) => c.type === 'VOICE_BROADCAST');
      setCampaigns(broadcasts);
      setExtensions(payload.extensions || []);
      setCrmContactsCount(payload.crmContactsCount || 0);
      setHasActiveTrunk(Boolean(payload.sipStatus?.hasActiveTrunk));
      const cids = payload.sipStatus?.callerIds || [];
      setCallerIds(cids);
      setSelectedCallerId((prev) => prev || cids[0]?.label || 'Default Organization Trunk');
      setTransferExt((prev) => prev || payload.extensions?.[0]?.extensionNumber || '');
    },
    []
  );

  const reloadHub = useCallback(async () => {
    const res = await fetch('/api/org/campaigns-hub', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    applyHubPayload(data);
  }, [applyHubPayload]);

  useEffect(() => {
    let active = true;
    fetch('/api/org/campaigns-hub', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) applyHubPayload(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [applyHubPayload]);

  const handleCsvSelect = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed: CsvLeadRow[] = [];
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.replace(/^["']|["']$/g, '').trim());
      if (i === 0 && /phone|mobile|number/i.test(cols.join(' '))) continue;
      const phoneCol = cols.find((c) => c.replace(/\D/g, '').length >= 7);
      if (phoneCol) {
        parsed.push({
          phoneNumber: phoneCol,
          name: cols[0] && cols[0] !== phoneCol ? cols[0] : undefined,
          company: cols[2] || undefined,
        });
      }
    }
    setCsvLeads(parsed);
    setCsvFileName(file.name);
    setAudienceSource('csv');
  };

  const handlePreviewAudio = async () => {
    if (!scriptText.trim()) return;
    setPreviewingAudio(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/proxy/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: scriptText
            .replace(/\{\{first_name\}\}/gi, 'Customer')
            .replace(/\{\{company\}\}/gi, 'Nexus'),
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setFeedback({
          type: 'err',
          text: err.error || 'TTS engine is not configured yet in /admin/ai-engines.',
        });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      void audio.play();
      setFeedback({ type: 'ok', text: 'Playing live TTS preview audio.' });
    } finally {
      setPreviewingAudio(false);
    }
  };

  const handleLaunchBroadcast = async (launchNow: boolean) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/org/campaigns-hub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_BROADCAST',
          name: broadcastName.trim() || 'Voice Broadcast Task',
          pitchScript: scriptText,
          language: voiceLanguage,
          concurrency,
          transferExt: dtmfTransferEnabled ? transferExt : null,
          isDncRespect: dtmfDncEnabled,
          importFromCrm: audienceSource === 'crm',
          leads: audienceSource === 'csv' ? csvLeads : [],
          launchNow,
        }),
      });
      const out = (await res.json()) as {
        success?: boolean;
        error?: string;
        dispatchResult?: { started?: number; failed?: number; error?: string };
      };
      if (!res.ok || !out.success) {
        setFeedback({ type: 'err', text: out.error || 'Failed to save broadcast task.' });
        return;
      }
      if (launchNow && out.dispatchResult?.error) {
        setFeedback({
          type: 'err',
          text: `Broadcast saved, but SIP dial reported: ${out.dispatchResult.error}`,
        });
      } else {
        setFeedback({
          type: 'ok',
          text: launchNow
            ? `Broadcast launched (${out.dispatchResult?.started || 0} calls dispatched).`
            : 'Broadcast queued as scheduled draft.',
        });
      }
      setActiveTab('active');
      await reloadHub();
    } finally {
      setBusy(false);
    }
  };

  const handleCampaignCommand = async (
    campaignId: string,
    command: 'PAUSE' | 'RESUME' | 'STOP' | 'RUN_BATCH' | 'RETRY_FAILED'
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/org/campaigns-hub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CAMPAIGN_ACTION', campaignId, command }),
      });
      const out = (await res.json()) as {
        success?: boolean;
        error?: string;
        dispatch?: { error?: string; started?: number };
      };
      if (!res.ok) {
        setFeedback({ type: 'err', text: out.error || 'Command failed.' });
      } else if (out.dispatch?.error) {
        setFeedback({ type: 'err', text: out.dispatch.error });
      } else {
        setFeedback({ type: 'ok', text: `Broadcast action (${command}) executed.` });
      }
      await reloadHub();
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    const header = 'Campaign Name,Status,Recipients,Completed,Failed,Created At';
    const rows = campaigns.map((c) =>
      `"${c.name.replace(/"/g, '""')}",${c.status},${c.metrics.total},${c.metrics.answered},${c.metrics.failed},${new Date(c.createdAt).toISOString()}`
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voice-broadcasts-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeBroadcasts = campaigns.filter(
    (c) => c.status === 'RUNNING' || c.status === 'PENDING' || c.status === 'PAUSED'
  );
  const recipientCount = audienceSource === 'crm' ? crmContactsCount : csvLeads.length;
  const estCostNpr = Math.max(0, recipientCount * 1.5);

  return (
    <div className="p-4 lg:p-6 w-full text-[#1e1b4b] space-y-6">
      {/* Curved Glossy Crystal Header + Navigation Tabs */}
      <div className="crystal-glass-box rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b] tracking-tight">
              Voice Broadcasting Tasks
            </h1>
            <p className="text-purple-950/75 font-medium text-xs sm:text-sm mt-1">
              Create automated AI announcements, target CRM or CSV audiences, configure DTMF transfers, and dispatch live batches.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white/85 border border-purple-200 hover:bg-purple-50 text-xs font-black text-purple-900 shrink-0"
          >
            <BookOpen className="w-4 h-4" />
            <span>{showManual ? 'Hide User Manual' : 'User Manual'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-5 border-t border-purple-900/10 pt-3">
          <button
            type="button"
            onClick={() => setActiveTab('new')}
            className={`flex items-center gap-2 text-xs sm:text-sm font-black px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'new'
                ? 'bg-gradient-to-r from-purple-700 to-violet-700 text-white shadow-sm'
                : 'text-purple-950/70 hover:bg-white/70 hover:text-purple-900'
            }`}
          >
            <Mic className="w-4 h-4" /> New Broadcast
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`flex items-center gap-2 text-xs sm:text-sm font-black px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'active'
                ? 'bg-gradient-to-r from-purple-700 to-violet-700 text-white shadow-sm'
                : 'text-purple-950/70 hover:bg-white/70 hover:text-purple-900'
            }`}
          >
            <Activity className="w-4 h-4" /> Active Broadcasts
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
              {activeBroadcasts.filter((b) => b.status === 'RUNNING').length} LIVE
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex items-center gap-2 text-xs sm:text-sm font-black px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'history'
                ? 'bg-gradient-to-r from-purple-700 to-violet-700 text-white shadow-sm'
                : 'text-purple-950/70 hover:bg-white/70 hover:text-purple-900'
            }`}
          >
            <BarChart2 className="w-4 h-4" /> History &amp; Reports
          </button>
        </div>
      </div>

      {showManual && (
        <div className="crystal-glass-box rounded-3xl border border-purple-300 p-5 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">1. Audio Source &amp; TTS</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Write your broadcast script with dynamic tags like {'{{first_name}}'} and click Preview Audio to test the AI voice, or attach a pre-recorded WAV/MP3 notice.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">2. Target Audience &amp; DNC Filter</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Broadcast directly to your Customer 360° CRM contact list or upload a CSV contact sheet. Numbers inside your Smart Dialer DNC list are automatically skipped.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">3. Interactive DTMF Handoff</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Enable Press 1 to immediately transfer interested recipients to an Office Extension via SIP REFER, and Press 2 to allow instant DNC opt-out.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">4. Launch &amp; Live Batch Monitor</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Set SIP concurrency channels, launch outbound batches to your active SIP Trunk, pause/resume anytime in Active Broadcasts, and export CSV reports in History.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-extrabold border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {activeTab === 'new' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column */}
          <div className="lg:col-span-2 space-y-6">
            <div className="crystal-glass-box rounded-3xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
                  <Volume2 className="w-5 h-5 text-purple-700" /> 1. Broadcast Name &amp; Audio Source
                </h3>
              </div>

              <input
                type="text"
                value={broadcastName}
                onChange={(e) => setBroadcastName(e.target.value)}
                placeholder="Broadcast Name"
                className="w-full rounded-xl bg-white border border-purple-200 px-3.5 py-2.5 text-sm font-bold text-[#1e1b4b] outline-none focus:border-purple-600"
              />

              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setAudioMode('tts')}
                  className={`text-left rounded-xl p-4 cursor-pointer relative border-2 transition-all ${
                    audioMode === 'tts'
                      ? 'border-purple-600 bg-purple-50/70'
                      : 'border-purple-200 bg-white hover:bg-purple-50/40'
                  }`}
                >
                  {audioMode === 'tts' && (
                    <CheckCircle2 className="w-5 h-5 text-purple-700 absolute top-3 right-3" />
                  )}
                  <Mic className="w-7 h-7 text-purple-700 mb-2" />
                  <div className="font-black text-sm text-[#1e1b4b]">Text-to-Speech (AI)</div>
                  <div className="text-xs font-medium text-purple-950/65 mt-0.5">
                    Generate natural voice from script
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAudioMode('upload');
                    audioInputRef.current?.click();
                  }}
                  className={`text-left rounded-xl p-4 cursor-pointer relative border-2 transition-all ${
                    audioMode === 'upload'
                      ? 'border-purple-600 bg-purple-50/70'
                      : 'border-purple-200 bg-white hover:bg-purple-50/40'
                  }`}
                >
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept="audio/*,.wav,.mp3"
                    onChange={(e) => setUploadedAudioName(e.target.files?.[0]?.name || null)}
                    className="hidden"
                  />
                  <Upload className="w-7 h-7 text-purple-700 mb-2" />
                  <div className="font-black text-sm text-[#1e1b4b]">
                    {uploadedAudioName ? `Audio: ${uploadedAudioName}` : 'Upload Pre-recorded'}
                  </div>
                  <div className="text-xs font-medium text-purple-950/65 mt-0.5">
                    Select MP3 or WAV prompt file
                  </div>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black uppercase text-purple-950/70 mb-1.5">
                    Voice Language
                  </label>
                  <select
                    value={voiceLanguage}
                    onChange={(e) => setVoiceLanguage(e.target.value)}
                    className="w-full bg-white border border-purple-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#1e1b4b] outline-none"
                  >
                    <option value="ne-NP">Nepali - Natural</option>
                    <option value="en-US">English (US) - Professional</option>
                    <option value="en-GB">English (UK) - Formal</option>
                    <option value="hi-IN">Hindi - Conversational</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-black uppercase text-purple-950/70 mb-1.5">
                    AI Voice Profile
                  </label>
                  <select
                    value={voiceActor}
                    onChange={(e) => setVoiceActor(e.target.value)}
                    className="w-full bg-white border border-purple-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#1e1b4b] outline-none"
                  >
                    <option>Sophia (Natural Warm)</option>
                    <option>Nisha (Helpful Desk)</option>
                    <option>Aarav (Clear Announcement)</option>
                    <option>Ethan (Executive Tone)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-purple-950/70 mb-1.5">
                  Broadcast Script
                </label>
                <textarea
                  rows={4}
                  value={scriptText}
                  onChange={(e) => setScriptText(e.target.value)}
                  className="w-full bg-white border border-purple-200 rounded-xl p-3.5 text-sm font-medium text-[#1e1b4b] focus:border-purple-600 outline-none resize-y"
                />
                <div className="flex flex-wrap justify-between items-center mt-2 gap-2">
                  <span className="text-[11px] font-semibold text-purple-950/65">
                    Supported tags: {'{{first_name}}'}, {'{{company}}'}
                  </span>
                  <button
                    type="button"
                    disabled={previewingAudio}
                    onClick={() => void handlePreviewAudio()}
                    className="text-xs font-black text-purple-700 flex items-center gap-1 hover:underline"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {previewingAudio ? 'Generating Preview...' : 'Preview Audio'}
                  </button>
                </div>
              </div>
            </div>

            {/* Target Audience */}
            <div className="crystal-glass-box rounded-3xl p-6 space-y-4">
              <h3 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
                <Users className="w-5 h-5 text-purple-700" /> 2. Target Audience
              </h3>

              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,.txt"
                onChange={(e) => void handleCsvSelect(e.target.files?.[0] || null)}
                className="hidden"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setAudienceSource('crm')}
                  className={`p-4 rounded-xl border-2 text-left transition-all ${
                    audienceSource === 'crm'
                      ? 'border-purple-600 bg-purple-50/70'
                      : 'border-purple-200 bg-white'
                  }`}
                >
                  <div className="font-black text-sm text-[#1e1b4b]">Customer 360° CRM List</div>
                  <div className="text-xs font-semibold text-purple-950/65 mt-0.5">
                    {crmContactsCount} phone contacts ready in CRM
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  className={`p-4 rounded-xl border-2 text-left transition-all ${
                    audienceSource === 'csv'
                      ? 'border-purple-600 bg-purple-50/70'
                      : 'border-purple-200 bg-white'
                  }`}
                >
                  <div className="font-black text-sm text-[#1e1b4b]">
                    {csvFileName ? `CSV: ${csvFileName}` : 'Upload Custom CSV List'}
                  </div>
                  <div className="text-xs font-semibold text-purple-950/65 mt-0.5">
                    {csvLeads.length > 0
                      ? `${csvLeads.length} valid numbers loaded`
                      : 'Click to upload .csv with phone column'}
                  </div>
                </button>
              </div>
            </div>

            {/* Interactive DTMF */}
            <div className="crystal-glass-box rounded-3xl p-6 space-y-4">
              <div>
                <h3 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
                  <Settings2 className="w-5 h-5 text-purple-700" /> Interactive Options (DTMF)
                </h3>
                <p className="text-xs font-medium text-purple-950/65 mt-0.5">
                  Configure key actions or spoken handoff rules during broadcast playback.
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3 bg-purple-50/50 p-3.5 rounded-xl border border-purple-200">
                  <div className="w-8 h-8 rounded-lg bg-purple-700 text-white flex items-center justify-center font-black shrink-0">
                    1
                  </div>
                  <div className="flex-1 min-w-[180px]">
                    <div className="text-xs font-black text-[#1e1b4b]">Transfer to Live Desk</div>
                    <select
                      value={transferExt}
                      onChange={(e) => setTransferExt(e.target.value)}
                      className="mt-1 rounded-lg bg-white border border-purple-200 px-2.5 py-1 text-xs font-bold text-[#1e1b4b] outline-none"
                    >
                      <option value="">No Transfer</option>
                      {extensions.map((ext) => (
                        <option key={ext.id} value={ext.extensionNumber}>
                          Ext {ext.extensionNumber} — {ext.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDtmfTransferEnabled((v) => !v)}
                    className={`w-11 h-6 rounded-full relative transition-colors ${
                      dtmfTransferEnabled ? 'bg-purple-700' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${
                        dtmfTransferEnabled ? 'right-1' : 'left-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center gap-3 bg-purple-50/50 p-3.5 rounded-xl border border-purple-200">
                  <div className="w-8 h-8 rounded-lg bg-purple-700 text-white flex items-center justify-center font-black shrink-0">
                    2
                  </div>
                  <div className="flex-1">
                    <div className="text-xs font-black text-[#1e1b4b]">
                      Respect DNC Registry &amp; Opt-out
                    </div>
                    <div className="text-[11px] font-medium text-purple-950/65">
                      Automatically skips any number blocked in Smart Dialer DNC List
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDtmfDncEnabled((v) => !v)}
                    className={`w-11 h-6 rounded-full relative transition-colors ${
                      dtmfDncEnabled ? 'bg-purple-700' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${
                        dtmfDncEnabled ? 'right-1' : 'left-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="space-y-6">
            <div className="crystal-glass-box rounded-3xl p-6 space-y-5">
              <h3 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
                <Settings2 className="w-5 h-5 text-purple-700" /> 3. Broadcast Settings
              </h3>

              <div>
                <label className="block text-xs font-black uppercase text-purple-950/70 mb-1.5">
                  Outbound SIP Line / Caller ID
                </label>
                <select
                  value={selectedCallerId}
                  onChange={(e) => setSelectedCallerId(e.target.value)}
                  className="w-full bg-white border border-purple-200 rounded-xl px-3.5 py-2.5 text-xs font-black text-[#1e1b4b] outline-none"
                >
                  {callerIds.length === 0 ? (
                    <option value="">No Active Trunk Provisioned</option>
                  ) : (
                    callerIds.map((c) => (
                      <option key={c.id} value={c.label}>
                        {c.label}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-purple-950/70 mb-1.5">
                  Concurrent Channels ({concurrency})
                </label>
                <input
                  type="range"
                  min={1}
                  max={50}
                  value={concurrency}
                  onChange={(e) => setConcurrency(Number(e.target.value))}
                  className="w-full accent-purple-700"
                />
                <div className="flex justify-between text-[11px] font-bold text-purple-950/65 mt-1">
                  <span>1 Channel</span>
                  <span className="text-purple-800 font-black">{concurrency} Simultaneous</span>
                  <span>50 Max</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-xs font-black text-[#1e1b4b]">
                  Answering Machine Voicemail Drop
                </span>
                <button
                  type="button"
                  onClick={() => setAmdVoicemailDrop((v) => !v)}
                  className={`w-11 h-6 rounded-full relative transition-colors ${
                    amdVoicemailDrop ? 'bg-purple-700' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${
                      amdVoicemailDrop ? 'right-1' : 'left-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="crystal-glass-box border border-purple-300 rounded-3xl p-6 space-y-4">
              <div className="flex justify-between items-center">
                <div className="text-xs font-black uppercase text-purple-900">
                  Selected Recipients ({recipientCount})
                </div>
                <div className="text-xl font-black text-[#1e1b4b]">
                  Rs. {estCostNpr.toFixed(2)}
                </div>
              </div>
              <div className="text-[11px] font-bold text-purple-950/70">
                {hasActiveTrunk
                  ? 'SIP Trunk ready for instant outbound dispatch.'
                  : 'Connect an active SIP Trunk via Admin to place real PSTN calls.'}
              </div>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleLaunchBroadcast(true)}
                  className="w-full bg-gradient-to-r from-purple-700 to-violet-700 hover:opacity-95 text-white text-xs font-black py-3 rounded-xl flex items-center justify-center gap-2 shadow-md disabled:opacity-60"
                >
                  <Play className="w-4 h-4" /> Launch Broadcast Now
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleLaunchBroadcast(false)}
                  className="w-full bg-white border border-purple-300 text-purple-900 hover:bg-purple-50 text-xs font-black py-3 rounded-xl flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Clock className="w-4 h-4" /> Save Draft / Queue Later
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Broadcasts */}
      {activeTab === 'active' && (
        <div className="space-y-4">
          {activeBroadcasts.length === 0 ? (
            <div className="bg-white/90 border border-purple-200 rounded-2xl p-10 text-center space-y-2">
              <div className="text-sm font-black text-[#1e1b4b]">No active voice broadcasts running</div>
              <div className="text-xs font-medium text-purple-950/65">
                Create and launch a broadcast from the New Broadcast tab to see real-time batch progress here.
              </div>
            </div>
          ) : (
            activeBroadcasts.map((bc) => {
              const total = Math.max(bc.metrics.total, 1);
              const done = bc.metrics.answered + bc.metrics.failed + bc.metrics.dnc;
              const pct = Math.min(100, Math.round((done / total) * 100));
              return (
                <div
                  key={bc.id}
                  className="crystal-glass-box rounded-3xl p-6 space-y-5"
                >
                  <div className="flex flex-wrap justify-between items-start gap-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-purple-100 text-purple-900">
                          {bc.status}
                        </span>
                        <h3 className="text-lg font-black text-[#1e1b4b]">{bc.name}</h3>
                      </div>
                      <p className="text-xs font-medium text-purple-950/65 mt-1">
                        Created {new Date(bc.createdAt).toLocaleString()} • {bc.metrics.total} Total Recipients
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleCampaignCommand(bc.id, 'RUN_BATCH')}
                        className="px-3.5 py-2 rounded-xl bg-purple-700 text-white text-xs font-black inline-flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5" /> Dial Next Batch
                      </button>
                      {bc.status === 'RUNNING' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCampaignCommand(bc.id, 'PAUSE')}
                          className="px-3.5 py-2 rounded-xl bg-amber-100 text-amber-900 text-xs font-black inline-flex items-center gap-1.5"
                        >
                          <Pause className="w-3.5 h-3.5" /> Pause
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCampaignCommand(bc.id, 'RESUME')}
                          className="px-3.5 py-2 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-black inline-flex items-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5" /> Resume
                        </button>
                      )}
                      {bc.metrics.failed > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCampaignCommand(bc.id, 'RETRY_FAILED')}
                          className="px-3.5 py-2 rounded-xl bg-indigo-50 text-indigo-800 text-xs font-black inline-flex items-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Retry Failed
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleCampaignCommand(bc.id, 'STOP')}
                        className="px-3.5 py-2 rounded-xl bg-rose-100 text-rose-800 text-xs font-black inline-flex items-center gap-1.5"
                      >
                        <Square className="w-3.5 h-3.5" /> Stop
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-black mb-1.5">
                      <span>Progress: {pct}%</span>
                      <span>
                        {done} / {bc.metrics.total} Processed
                      </span>
                    </div>
                    <div className="h-3 w-full bg-purple-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-purple-700 to-violet-600 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <div className="bg-purple-50/60 border border-purple-200 rounded-xl p-3">
                      <div className="font-bold text-purple-950/65 uppercase">Pending</div>
                      <div className="text-xl font-black text-[#1e1b4b]">{bc.metrics.pending}</div>
                    </div>
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                      <div className="font-bold text-emerald-700 uppercase flex items-center gap-1">
                        <PhoneForwarded className="w-3 h-3" /> Completed
                      </div>
                      <div className="text-xl font-black text-emerald-800">{bc.metrics.answered}</div>
                    </div>
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                      <div className="font-bold text-amber-700 uppercase">DNC Blocked</div>
                      <div className="text-xl font-black text-amber-800">{bc.metrics.dnc}</div>
                    </div>
                    <div className="bg-rose-50 border border-rose-200 rounded-xl p-3">
                      <div className="font-bold text-rose-700 uppercase flex items-center gap-1">
                        <PhoneOff className="w-3 h-3" /> Failed / No Answer
                      </div>
                      <div className="text-xl font-black text-rose-800">{bc.metrics.failed}</div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* History & Reports */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center crystal-glass-box rounded-3xl p-4">
            <div className="text-xs font-black text-[#1e1b4b]">
              All Saved Voice Broadcast Campaigns ({campaigns.length})
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-2 bg-purple-700 text-white text-xs font-black px-4 py-2 rounded-xl hover:opacity-95"
            >
              <Download className="w-4 h-4" /> Export CSV Report
            </button>
          </div>

          <div className="crystal-glass-box rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-purple-50 text-purple-950/65 uppercase font-black border-b border-purple-900/10">
                  <tr>
                    <th className="px-5 py-3.5">Broadcast Name</th>
                    <th className="px-5 py-3.5">Created Date</th>
                    <th className="px-5 py-3.5">Recipients</th>
                    <th className="px-5 py-3.5">Answered / Completed</th>
                    <th className="px-5 py-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-900/10">
                  {campaigns.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center font-semibold text-purple-950/60">
                        No voice broadcast history found yet.
                      </td>
                    </tr>
                  ) : (
                    campaigns.map((camp) => (
                      <tr key={camp.id} className="hover:bg-purple-50/40">
                        <td className="px-5 py-3.5 font-black text-[#1e1b4b]">{camp.name}</td>
                        <td className="px-5 py-3.5 font-semibold text-slate-600">
                          {new Date(camp.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-5 py-3.5 font-mono font-bold">{camp.metrics.total}</td>
                        <td className="px-5 py-3.5 font-mono font-bold text-emerald-700">
                          {camp.metrics.answered}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-900 font-black uppercase text-[10px]">
                            {camp.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
