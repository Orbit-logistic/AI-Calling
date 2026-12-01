'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart2,
  BookOpen,
  Check,
  HardDrive,
  ListX,
  Pause,
  PhoneForwarded,
  Play,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Sliders,
  Trash2,
  UploadCloud,
  Users,
} from 'lucide-react';

interface RetryRule {
  id: number;
  status: string;
  interval: string;
  retries: number;
  active: boolean;
}

export default function SmartDialerConfig() {
  const [activeSection, setActiveSection] = useState<'engine' | 'amd' | 'retry' | 'dnc'>('engine');
  const [showManual, setShowManual] = useState(false);

  const [isPaused, setIsPaused] = useState(false);
  const [pacingMode, setPacingMode] = useState<'predictive' | 'power' | 'progressive' | 'preview'>('predictive');
  const [maxConcurrency, setMaxConcurrency] = useState(10);
  const [dialLevel, setDialLevel] = useState(2.0);

  const [amdEnabled, setAmdEnabled] = useState(true);
  const [amdSensitivityMs, setAmdSensitivityMs] = useState(1500);
  const [amdAction, setAmdAction] = useState<'HANGUP' | 'VOICEMAIL_DROP'>('HANGUP');

  const [retryRules, setRetryRules] = useState<RetryRule[]>([
    { id: 1, status: 'Busy', interval: '15 Minutes', retries: 3, active: true },
    { id: 2, status: 'No Answer', interval: '2 Hours', retries: 2, active: true },
    { id: 3, status: 'Voicemail', interval: 'None (Do Not Retry)', retries: 0, active: false },
  ]);

  const [dncNumbers, setDncNumbers] = useState<string[]>([]);
  const [nationalDncSync, setNationalDncSync] = useState(true);
  const [lastDncSyncAt, setLastDncSyncAt] = useState<string | null>(null);
  const [manualNumber, setManualNumber] = useState('');
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  // Live metrics from SIP & DB
  const [liveChannels, setLiveChannels] = useState(0);
  const [channelCapacity, setChannelCapacity] = useState(0);
  const [availableAgents, setAvailableAgents] = useState(0);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const applyPayload = useCallback(
    (data: {
      dialerConfig?: {
        isPaused?: boolean;
        pacingMode?: 'predictive' | 'power' | 'progressive' | 'preview';
        maxConcurrency?: number;
        dialLevel?: number;
        amdEnabled?: boolean;
        amdSensitivityMs?: number;
        amdAction?: 'HANGUP' | 'VOICEMAIL_DROP';
        nationalDncSync?: boolean;
        retryRules?: RetryRule[];
        dncNumbers?: string[];
        lastDncSyncAt?: string;
      };
      extensions?: Array<{ status?: string }>;
      sipStatus?: { liveSipCallsCount?: number; channelCapacity?: number };
    }) => {
      const cfg = data.dialerConfig;
      if (cfg) {
        setIsPaused(Boolean(cfg.isPaused));
        if (cfg.pacingMode) setPacingMode(cfg.pacingMode);
        if (typeof cfg.maxConcurrency === 'number') setMaxConcurrency(cfg.maxConcurrency);
        if (typeof cfg.dialLevel === 'number') setDialLevel(cfg.dialLevel);
        setAmdEnabled(cfg.amdEnabled ?? true);
        if (typeof cfg.amdSensitivityMs === 'number') setAmdSensitivityMs(cfg.amdSensitivityMs);
        if (cfg.amdAction) setAmdAction(cfg.amdAction);
        setNationalDncSync(cfg.nationalDncSync ?? true);
        if (Array.isArray(cfg.retryRules)) setRetryRules(cfg.retryRules);
        if (Array.isArray(cfg.dncNumbers)) setDncNumbers(cfg.dncNumbers);
        setLastDncSyncAt(cfg.lastDncSyncAt || null);
      }
      setLiveChannels(data.sipStatus?.liveSipCallsCount || 0);
      setChannelCapacity(data.sipStatus?.channelCapacity || 0);
      setAvailableAgents(
        (data.extensions || []).filter((e) => e.status === 'ONLINE').length
      );
    },
    []
  );

  useEffect(() => {
    let active = true;
    fetch('/api/org/campaigns-hub', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) applyPayload(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [applyPayload]);

  const handleSaveConfig = async (overridePaused?: boolean) => {
    setSaving(true);
    setFeedback(null);
    const nextPaused = typeof overridePaused === 'boolean' ? overridePaused : isPaused;
    try {
      const res = await fetch('/api/org/campaigns-hub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_DIALER_CONFIG',
          isPaused: nextPaused,
          pacingMode,
          maxConcurrency,
          dialLevel,
          amdEnabled,
          amdSensitivityMs,
          amdAction,
          nationalDncSync,
          retryRules,
        }),
      });
      const out = (await res.json()) as { success?: boolean; dialerConfig?: typeof out; error?: string };
      if (!res.ok || !out.success) {
        setFeedback(out.error || 'Failed to save Smart Dialer configuration.');
        return;
      }
      if (typeof overridePaused === 'boolean') setIsPaused(nextPaused);
      setFeedback('Smart Dialer Engine, AMD, Retry Policies & DNC settings saved to database.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddRule = () => {
    setRetryRules((prev) => [
      ...prev,
      {
        id: Date.now(),
        status: 'Custom Outcome',
        interval: '30 Minutes',
        retries: 1,
        active: true,
      },
    ]);
  };

  const handleAddManualDnc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualNumber.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/org/campaigns-hub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ADD_DNC', number: manualNumber.trim() }),
      });
      const out = (await res.json()) as { success?: boolean; dialerConfig?: { dncNumbers?: string[]; lastDncSyncAt?: string }; error?: string };
      if (res.ok && out.success) {
        setManualNumber('');
        if (out.dialerConfig?.dncNumbers) setDncNumbers(out.dialerConfig.dncNumbers);
        if (out.dialerConfig?.lastDncSyncAt) setLastDncSyncAt(out.dialerConfig.lastDncSyncAt);
        setFeedback('Phone number added to company Do-Not-Call (DNC) blacklist.');
      } else {
        setFeedback(out.error || 'Invalid phone number.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDncCsvUpload = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const nums = text
      .split(/[\r\n,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.replace(/\D/g, '').length >= 7);
    if (nums.length === 0) {
      setFeedback('No valid phone numbers found in uploaded file.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/org/campaigns-hub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'BULK_DNC', numbers: nums }),
      });
      const out = (await res.json()) as {
        success?: boolean;
        added?: number;
        dialerConfig?: { dncNumbers?: string[]; lastDncSyncAt?: string };
      };
      if (res.ok && out.success) {
        if (out.dialerConfig?.dncNumbers) setDncNumbers(out.dialerConfig.dncNumbers);
        if (out.dialerConfig?.lastDncSyncAt) setLastDncSyncAt(out.dialerConfig.lastDncSyncAt);
        setFeedback(`Imported ${out.added || nums.length} numbers into company DNC List.`);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveDnc = async (number: string) => {
    const res = await fetch('/api/org/campaigns-hub', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'REMOVE_DNC', number }),
    });
    const out = (await res.json()) as { success?: boolean; dialerConfig?: { dncNumbers?: string[] } };
    if (res.ok && out.success && out.dialerConfig?.dncNumbers) {
      setDncNumbers(out.dialerConfig.dncNumbers);
      setFeedback(`Removed ${number} from DNC list.`);
    }
  };

  return (
    <div className="p-4 lg:p-6 space-y-6 text-[#1e1b4b]">
      {/* Curved Glossy Crystal Header */}
      <div className="crystal-glass-box rounded-3xl p-5 sm:p-6 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b] tracking-tight">
            {activeSection === 'engine' && 'Dialer Engine & Pacing Control'}
            {activeSection === 'amd' && 'Answering Machine Detection (AMD)'}
            {activeSection === 'retry' && 'Call Retry Policies'}
            {activeSection === 'dnc' && 'Do Not Call (DNC) Registry'}
          </h1>
          <p className="text-xs sm:text-sm font-medium text-purple-950/75 mt-1">
            {activeSection === 'engine' &&
              'Configure concurrency limits, dialing mode, and trunk safety guardrails across all outbound campaigns.'}
            {activeSection === 'amd' &&
              'Detect automated voicemails early and decide whether to hang up or play an automated message.'}
            {activeSection === 'retry' &&
              'Set automatic retry intervals and max attempt limits when calls are busy or unanswered.'}
            {activeSection === 'dnc' &&
              'Block opted-out or restricted phone numbers across Voice Broadcasting and AI Cold Calling.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="px-4 py-2.5 rounded-2xl bg-white/85 border border-purple-200 hover:bg-purple-50 text-xs font-black text-purple-900 inline-flex items-center gap-1.5"
          >
            <BookOpen className="h-4 w-4" />
            <span>{showManual ? 'Hide User Manual' : 'User Manual'}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveConfig(!isPaused)}
            className={`px-4 py-2.5 text-xs font-black rounded-2xl inline-flex items-center gap-1.5 transition-colors ${
              isPaused
                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                : 'bg-rose-100 text-rose-800 hover:bg-rose-200'
            }`}
          >
            {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            {isPaused ? 'Resume Dialer' : 'Pause Dialer'}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveConfig()}
            className="px-5 py-2.5 bg-gradient-to-r from-purple-700 to-violet-700 hover:opacity-95 text-white text-xs font-black rounded-2xl inline-flex items-center gap-2 shadow-lg"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Config'}
          </button>
        </div>
      </div>

      {showManual && (
        <div className="crystal-glass-box rounded-3xl border border-purple-300 p-5 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">Dialer Engine</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Controls Max Concurrent Channels and Pacing Mode. When paused, all outbound campaigns and broadcasts immediately hold new dials.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">AMD Settings</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Analyzes initial greeting audio (ms) to distinguish a live human from voicemail carriers, then either drops the call or plays a drop message.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">Retry Policies</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Defines wait intervals and retry caps for Busy, No Answer, or Voicemail outcomes so valid leads are re-queued safely.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">DNC Lists</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Every phone number added via manual input or CSV upload is automatically marked DNC and skipped across all Campaigns and Voice Broadcasts.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div className="crystal-glass-box rounded-2xl border border-emerald-300 px-4 py-3 text-xs font-extrabold text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Navigation Panel — Luminous Translucent Crystal Nav */}
        <div className="lg:col-span-3 crystal-glass-box rounded-3xl p-5 flex flex-col gap-5">
          <h2 className="text-base font-black flex items-center gap-2 text-[#1e1b4b]">
            <PhoneForwarded className="h-5 w-5 text-purple-700" />
            <span>Smart Dialer</span>
          </h2>

          <div className="space-y-2">
            {[
              { id: 'engine' as const, label: 'Dialer Engine' },
              { id: 'amd' as const, label: 'AMD Settings' },
              { id: 'retry' as const, label: 'Retry Policies' },
              { id: 'dnc' as const, label: `DNC Lists (${dncNumbers.length})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full text-left px-4 py-3 font-black rounded-2xl border transition-all text-xs ${
                  activeSection === item.id
                    ? 'bg-gradient-to-r from-purple-700 to-violet-700 text-white border-purple-600 shadow-md'
                    : 'bg-white/70 border-purple-200/70 text-[#1e1b4b] hover:bg-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="p-4 bg-white/80 rounded-2xl border border-purple-200/80">
            <div className="text-[10px] font-black uppercase tracking-wider text-purple-950/60 mb-1">
              Engine Status
            </div>
            <div
              className={`flex items-center gap-2 text-xs font-black ${
                isPaused ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  isPaused ? 'bg-amber-500' : 'bg-emerald-500 animate-pulse'
                }`}
              />
              {isPaused ? 'PAUSED BY ADMIN' : 'ACTIVE & READY'}
            </div>
          </div>
        </div>

        {/* Right Workspace Cards */}
        <div className="lg:col-span-9 space-y-6">
          {/* DIALER ENGINE */}
          {activeSection === 'engine' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="crystal-glass-box p-5 rounded-3xl">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-black text-purple-950/65 uppercase">
                      Live Active SIP Calls
                    </span>
                    <BarChart2 className="h-4 w-4 text-purple-700" />
                  </div>
                  <div className="text-3xl font-black text-[#1e1b4b]">{liveChannels}</div>
                  <div className="text-xs font-bold text-purple-800 mt-1">
                    Trunk Capacity: {channelCapacity} channels
                  </div>
                </div>

                <div className="crystal-glass-box p-5 rounded-3xl">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-black text-purple-950/65 uppercase">
                      Max Concurrency Cap
                    </span>
                    <Sliders className="h-4 w-4 text-violet-700" />
                  </div>
                  <div className="text-3xl font-black text-[#1e1b4b]">{maxConcurrency}</div>
                  <div className="text-xs font-bold text-purple-800 mt-1">
                    Mode: {pacingMode.toUpperCase()}
                  </div>
                </div>

                <div className="crystal-glass-box p-5 rounded-3xl">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-black text-purple-950/65 uppercase">
                      Online Office Desks
                    </span>
                    <Users className="h-4 w-4 text-emerald-600" />
                  </div>
                  <div className="text-3xl font-black text-[#1e1b4b]">{availableAgents}</div>
                  <div className="text-xs font-bold text-emerald-700 mt-1">
                    Ready for live transfer
                  </div>
                </div>
              </div>

              <div className="crystal-glass-box rounded-3xl p-6">
                <h3 className="text-base font-black text-[#1e1b4b] mb-4">Pacing Mode</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {[
                    {
                      id: 'predictive' as const,
                      label: 'Predictive',
                      desc: 'Scales outbound rate automatically based on available desks and trunk slots.',
                    },
                    {
                      id: 'power' as const,
                      label: 'Power',
                      desc: 'Dials a fixed multiple of lines per available staff extension.',
                    },
                    {
                      id: 'progressive' as const,
                      label: 'Progressive',
                      desc: 'Places strictly one call per available extension with near-zero drop risk.',
                    },
                    {
                      id: 'preview' as const,
                      label: 'Preview',
                      desc: 'Requires team review of each CRM lead before dialing initiates.',
                    },
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setPacingMode(mode.id)}
                      className={`text-left p-4 rounded-2xl border-2 transition-all ${
                        pacingMode === mode.id
                          ? 'border-purple-600 bg-purple-50/85 shadow-sm'
                          : 'border-white/90 bg-white/75 hover:border-purple-300'
                      }`}
                    >
                      <div className="font-black text-sm text-[#1e1b4b] mb-1">{mode.label}</div>
                      <div className="text-xs font-medium text-purple-950/70">{mode.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="crystal-glass-box rounded-3xl p-6 space-y-6">
                <h3 className="text-base font-black text-[#1e1b4b]">Dialing Algorithm Limits</h3>
                <div className="space-y-5 max-w-2xl">
                  <div>
                    <div className="flex justify-between text-xs font-black text-[#1e1b4b] mb-2">
                      <span>Max Concurrent Calls Allowed</span>
                      <span className="text-purple-700">{maxConcurrency} channels</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={100}
                      value={maxConcurrency}
                      onChange={(e) => setMaxConcurrency(Number(e.target.value))}
                      className="w-full accent-purple-700"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-black text-[#1e1b4b] mb-2">
                      <span>Dial Level (Calls per Desk)</span>
                      <span className="text-purple-700">{dialLevel.toFixed(1)}x</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      step={0.5}
                      value={dialLevel}
                      onChange={(e) => setDialLevel(Number(e.target.value))}
                      className="w-full accent-purple-700"
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {/* AMD SETTINGS */}
          {activeSection === 'amd' && (
            <div className="space-y-6">
              <div className="crystal-glass-box rounded-3xl p-6 space-y-5">
                <h3 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
                  <Settings2 className="w-5 h-5 text-purple-700" /> Answering Machine Detection
                </h3>

                <div className="flex items-center justify-between p-4 bg-white/80 border border-purple-200 rounded-2xl">
                  <div>
                    <div className="font-black text-sm text-[#1e1b4b]">Enable AMD Screening</div>
                    <div className="text-xs font-medium text-purple-950/70">
                      Analyze greeting cadence in the first 1–3 seconds to detect carrier voicemail.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAmdEnabled((v) => !v)}
                    className={`w-12 h-6 rounded-full relative transition-colors ${
                      amdEnabled ? 'bg-purple-700' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${
                        amdEnabled ? 'right-1' : 'left-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="max-w-2xl">
                  <div className="flex justify-between text-xs font-black text-[#1e1b4b] mb-2">
                    <span>Detection Window (Sensitivity)</span>
                    <span className="text-purple-700">{amdSensitivityMs} ms</span>
                  </div>
                  <input
                    type="range"
                    min={500}
                    max={3000}
                    step={100}
                    value={amdSensitivityMs}
                    onChange={(e) => setAmdSensitivityMs(Number(e.target.value))}
                    className="w-full accent-purple-700"
                  />
                </div>
              </div>

              <div className="crystal-glass-box rounded-3xl p-6 space-y-4">
                <h3 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
                  <HardDrive className="w-5 h-5 text-purple-700" /> Action When Machine Detected
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => setAmdAction('HANGUP')}
                    className={`text-left p-4 rounded-2xl border-2 transition-all ${
                      amdAction === 'HANGUP'
                        ? 'border-purple-600 bg-purple-50/85'
                        : 'border-white/90 bg-white/75'
                    }`}
                  >
                    <div className="font-black text-sm text-[#1e1b4b]">Drop Call Immediately</div>
                    <div className="text-xs font-medium text-purple-950/70 mt-1">
                      Disconnect voicemail lines immediately to conserve voice minutes and trunk ports.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAmdAction('VOICEMAIL_DROP')}
                    className={`text-left p-4 rounded-2xl border-2 transition-all ${
                      amdAction === 'VOICEMAIL_DROP'
                        ? 'border-purple-600 bg-purple-50/85'
                        : 'border-white/90 bg-white/75'
                    }`}
                  >
                    <div className="font-black text-sm text-[#1e1b4b]">Leave Voicemail Message</div>
                    <div className="text-xs font-medium text-purple-950/70 mt-1">
                      Deliver your broadcast script automatically into the recipient&apos;s voicemail box.
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* RETRY POLICIES */}
          {activeSection === 'retry' && (
            <div className="crystal-glass-box rounded-3xl overflow-hidden">
              <div className="p-5 border-b border-purple-900/10 bg-white/55 flex flex-wrap justify-between items-center gap-3">
                <h3 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
                  <RefreshCw className="w-5 h-5 text-purple-700" /> Retry Matrix
                </h3>
                <button
                  type="button"
                  onClick={handleAddRule}
                  className="text-xs font-black text-purple-800 bg-white border border-purple-300 px-3 py-1.5 rounded-xl flex items-center gap-1 hover:bg-purple-50"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Custom Rule
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-purple-50/50 border-b border-purple-900/10 text-purple-950/65 uppercase font-black">
                    <tr>
                      <th className="px-5 py-3.5">Call Outcome</th>
                      <th className="px-5 py-3.5">Retry Interval</th>
                      <th className="px-5 py-3.5">Max Retries</th>
                      <th className="px-5 py-3.5">State</th>
                      <th className="px-5 py-3.5 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-purple-900/10">
                    {retryRules.map((rule) => (
                      <tr key={rule.id}>
                        <td className="px-5 py-3.5">
                          <input
                            type="text"
                            value={rule.status}
                            onChange={(e) =>
                              setRetryRules((prev) =>
                                prev.map((r) =>
                                  r.id === rule.id ? { ...r, status: e.target.value } : r
                                )
                              )
                            }
                            className="bg-white/90 border border-purple-200 rounded-lg px-2.5 py-1 font-bold text-[#1e1b4b]"
                          />
                        </td>
                        <td className="px-5 py-3.5">
                          <select
                            value={rule.interval}
                            onChange={(e) =>
                              setRetryRules((prev) =>
                                prev.map((r) =>
                                  r.id === rule.id ? { ...r, interval: e.target.value } : r
                                )
                              )
                            }
                            className="bg-white/90 border border-purple-200 rounded-lg px-2.5 py-1 font-bold text-[#1e1b4b]"
                          >
                            <option>15 Minutes</option>
                            <option>30 Minutes</option>
                            <option>1 Hour</option>
                            <option>2 Hours</option>
                            <option>4 Hours</option>
                            <option>Next Day</option>
                            <option>None (Do Not Retry)</option>
                          </select>
                        </td>
                        <td className="px-5 py-3.5">
                          <input
                            type="number"
                            min={0}
                            max={10}
                            value={rule.retries}
                            onChange={(e) =>
                              setRetryRules((prev) =>
                                prev.map((r) =>
                                  r.id === rule.id ? { ...r, retries: Number(e.target.value) } : r
                                )
                              )
                            }
                            className="w-16 bg-white/90 border border-purple-200 rounded-lg px-2.5 py-1 font-bold text-[#1e1b4b]"
                          />
                        </td>
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() =>
                              setRetryRules((prev) =>
                                prev.map((r) =>
                                  r.id === rule.id ? { ...r, active: !r.active } : r
                                )
                              )
                            }
                            className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                              rule.active
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {rule.active ? 'Active' : 'Disabled'}
                          </button>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setRetryRules((prev) => prev.filter((r) => r.id !== rule.id))
                            }
                            className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* DNC LISTS */}
          {activeSection === 'dnc' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="crystal-glass-box rounded-3xl border-2 border-dashed border-purple-300 p-6 flex flex-col items-center justify-center text-center">
                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv,.txt"
                    onChange={(e) => void handleDncCsvUpload(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  <UploadCloud className="w-8 h-8 text-purple-700 mb-2" />
                  <div className="font-black text-sm text-[#1e1b4b] mb-1">Upload DNC CSV / TXT</div>
                  <div className="text-xs font-medium text-purple-950/65 mb-4">
                    Bulk-import numbers to exclude from all outbound dialing
                  </div>
                  <button
                    type="button"
                    onClick={() => csvInputRef.current?.click()}
                    className="px-4 py-2 bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black rounded-xl hover:opacity-95 shadow-sm"
                  >
                    Browse &amp; Import CSV
                  </button>
                </div>

                <form
                  onSubmit={handleAddManualDnc}
                  className="crystal-glass-box rounded-3xl p-6 flex flex-col justify-center space-y-3"
                >
                  <div className="flex items-center gap-2 font-black text-sm text-[#1e1b4b]">
                    <ListX className="w-5 h-5 text-purple-700" />
                    <span>Add DNC Number Manually</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={manualNumber}
                      onChange={(e) => setManualNumber(e.target.value)}
                      placeholder="e.g., 9801234567"
                      className="flex-1 rounded-xl bg-white/90 border border-purple-200 px-3 py-2 text-xs font-bold text-[#1e1b4b] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black rounded-xl shadow-sm"
                    >
                      Add
                    </button>
                  </div>
                </form>
              </div>

              <div className="crystal-glass-box rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-900/10 pb-3">
                  <div>
                    <div className="font-black text-sm text-[#1e1b4b]">
                      Blocked Do-Not-Call Numbers ({dncNumbers.length})
                    </div>
                    <div className="text-[11px] font-medium text-purple-950/65">
                      {lastDncSyncAt
                        ? `Last updated: ${new Date(lastDncSyncAt).toLocaleString()}`
                        : 'Respect DNC enforcement automatically skips blocked numbers on dispatch.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNationalDncSync((v) => !v)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black border ${
                      nationalDncSync
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-slate-100 border-slate-300 text-slate-700'
                    }`}
                  >
                    DNC Protection: {nationalDncSync ? 'ENFORCED' : 'OFF'}
                  </button>
                </div>

                {dncNumbers.length === 0 ? (
                  <div className="text-xs font-semibold text-purple-950/60 py-4 text-center">
                    No numbers added to your organization&apos;s DNC list yet.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {dncNumbers.map((num) => (
                      <span
                        key={num}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/85 border border-purple-200 text-xs font-mono font-bold text-[#1e1b4b]"
                      >
                        {num}
                        <button
                          type="button"
                          onClick={() => void handleRemoveDnc(num)}
                          className="text-rose-700 hover:text-rose-900"
                          title="Remove from DNC"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
