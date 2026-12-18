'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Pause,
  PhoneOutgoing,
  Play,
  Plus,
  RefreshCw,
  Settings,
  Square,
  Users,
  X,
} from 'lucide-react';

interface CampaignRow {
  id: string;
  name: string;
  type: string;
  status: string;
  objectionRules?: string | null;
  transferExt?: string | null;
  createdAt: string;
  metrics: {
    total: number;
    pending: number;
    ringing: number;
    completed: number;
    failed: number;
    dnc: number;
    answered: number;
  };
}

interface ExtensionOption {
  id: string;
  extensionNumber: string;
  label: string;
  status: string;
}

interface CsvLeadRow {
  name?: string;
  phoneNumber: string;
  company?: string;
}

export default function CampaignsConfig() {
  const [activeTab, setActiveTab] = useState<'live' | 'campaigns' | 'settings'>('live');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showManual, setShowManual] = useState(false);

  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [extensions, setExtensions] = useState<ExtensionOption[]>([]);
  const [crmContactsCount, setCrmContactsCount] = useState(0);
  const [liveSipCallsCount, setLiveSipCallsCount] = useState(0);
  const [dialerSummary, setDialerSummary] = useState({
    pacingMode: 'predictive',
    maxConcurrency: 10,
    isPaused: false,
    dncCount: 0,
  });

  // Create Campaign Modal State
  const [newName, setNewName] = useState('');
  const [dialerType, setDialerType] = useState('Predictive');
  const [transferExt, setTransferExt] = useState('');
  const [pitchScript, setPitchScript] = useState(
    'Hello {{first_name}}, we are calling from our team to follow up on your inquiry.'
  );
  const [leadSource, setLeadSource] = useState<'crm' | 'csv'>('crm');
  const [csvLeads, setCsvLeads] = useState<CsvLeadRow[]>([]);
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const applyHub = useCallback(
    (data: {
      campaigns?: CampaignRow[];
      extensions?: ExtensionOption[];
      crmContactsCount?: number;
      sipStatus?: { liveSipCallsCount?: number };
      dialerConfig?: {
        pacingMode?: string;
        maxConcurrency?: number;
        isPaused?: boolean;
        dncNumbers?: string[];
      };
    }) => {
      setCampaigns(data.campaigns || []);
      setExtensions(data.extensions || []);
      setCrmContactsCount(data.crmContactsCount || 0);
      setLiveSipCallsCount(data.sipStatus?.liveSipCallsCount || 0);
      if (data.dialerConfig) {
        setDialerSummary({
          pacingMode: data.dialerConfig.pacingMode || 'predictive',
          maxConcurrency: data.dialerConfig.maxConcurrency || 10,
          isPaused: Boolean(data.dialerConfig.isPaused),
          dncCount: Array.isArray(data.dialerConfig.dncNumbers)
            ? data.dialerConfig.dncNumbers.length
            : 0,
        });
      }
      setTransferExt((prev) => prev || data.extensions?.[0]?.extensionNumber || '');
    },
    []
  );

  const reloadHub = useCallback(async () => {
    const res = await fetch('/api/org/campaigns-hub', { cache: 'no-store' });
    if (!res.ok) return;
    applyHub(await res.json());
  }, [applyHub]);

  useEffect(() => {
    let active = true;
    fetch('/api/org/campaigns-hub', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) applyHub(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [applyHub]);

  useEffect(() => {
    if (!showCreateModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCreateModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCreateModal]);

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
      const phone = cols.find((c) => c.replace(/\D/g, '').length >= 7);
      if (phone) {
        parsed.push({
          phoneNumber: phone,
          name: cols[0] && cols[0] !== phone ? cols[0] : undefined,
        });
      }
    }
    setCsvLeads(parsed);
    setCsvFileName(file.name);
    setLeadSource('csv');
  };

  const handleCreateCampaign = async (launchNow: boolean) => {
    if (!newName.trim()) {
      setToast({ type: 'err', text: 'Please enter a Campaign Name.' });
      return;
    }
    setBusy(true);
    setToast(null);
    try {
      const res = await fetch('/api/org/campaigns-hub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_CAMPAIGN',
          name: newName.trim(),
          pacingMode: dialerType,
          transferExt: transferExt || null,
          pitchScript,
          importFromCrm: leadSource === 'crm',
          leads: leadSource === 'csv' ? csvLeads : [],
          launchNow,
        }),
      });
      const out = (await res.json()) as {
        success?: boolean;
        error?: string;
        dispatchResult?: { started?: number; error?: string };
      };
      if (!res.ok || !out.success) {
        setToast({ type: 'err', text: out.error || 'Could not create campaign.' });
        return;
      }
      setShowCreateModal(false);
      setNewName('');
      if (launchNow && out.dispatchResult?.error) {
        setToast({
          type: 'err',
          text: `Campaign created, but dial returned: ${out.dispatchResult.error}`,
        });
      } else {
        setToast({
          type: 'ok',
          text: launchNow
            ? `Campaign created & launched (${out.dispatchResult?.started || 0} calls initiated).`
            : 'Campaign created and ready in queue.',
        });
      }
      await reloadHub();
    } finally {
      setBusy(false);
    }
  };

  const handleCommand = async (
    campaignId: string,
    command: 'PAUSE' | 'RESUME' | 'STOP' | 'RUN_BATCH' | 'RETRY_FAILED'
  ) => {
    setBusy(true);
    setToast(null);
    try {
      const res = await fetch('/api/org/campaigns-hub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CAMPAIGN_ACTION', campaignId, command }),
      });
      const out = (await res.json()) as {
        error?: string;
        dispatch?: { error?: string; started?: number };
      };
      if (!res.ok) {
        setToast({ type: 'err', text: out.error || 'Action failed.' });
      } else if (out.dispatch?.error) {
        setToast({ type: 'err', text: out.dispatch.error });
      } else {
        setToast({ type: 'ok', text: `Campaign ${command.toLowerCase()} completed.` });
      }
      await reloadHub();
    } finally {
      setBusy(false);
    }
  };

  const onlineAgents = extensions.filter((e) => e.status === 'ONLINE').length;
  const totalRinging = campaigns.reduce((s, c) => s + c.metrics.ringing, 0) + liveSipCallsCount;
  const totalConnected = campaigns.reduce((s, c) => s + c.metrics.answered, 0);
  const totalFailed = campaigns.reduce((s, c) => s + c.metrics.failed, 0);
  const dropPct =
    totalConnected + totalFailed > 0
      ? ((totalFailed / (totalConnected + totalFailed)) * 100).toFixed(1)
      : '0.0';

  return (
    <div className="p-4 lg:p-6 w-full text-[#1e1b4b] space-y-6">
      {/* Curved Glossy Crystal Header */}
      <div className="crystal-glass-box rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b] tracking-tight">
              Outbound Campaigns Manager
            </h1>
            <p className="text-purple-950/75 font-medium text-xs sm:text-sm mt-1">
              Create, launch, monitor, pause, and retry AI Cold Calling &amp; Voice Broadcast campaigns in real time.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowManual((v) => !v)}
              className="px-4 py-2.5 rounded-2xl bg-white/85 border border-purple-200 hover:bg-purple-50 text-xs font-black text-purple-900 inline-flex items-center gap-1.5"
            >
              <BookOpen className="w-4 h-4" />
              <span>{showManual ? 'Hide User Manual' : 'User Manual'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="bg-gradient-to-r from-purple-700 to-violet-700 hover:opacity-95 text-white text-xs font-black py-2.5 px-5 rounded-2xl flex items-center gap-2 shadow-lg"
            >
              <Plus className="w-4 h-4" /> Create Campaign
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-purple-900/10 pt-3">
          {[
            { id: 'live' as const, label: 'Live Monitor' },
            { id: 'campaigns' as const, label: `All Campaigns (${campaigns.length})` },
            { id: 'settings' as const, label: 'Dialer Settings' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`text-xs sm:text-sm font-black px-3.5 py-2 rounded-xl transition-all ${
                activeTab === tab.id
                  ? 'bg-gradient-to-r from-purple-700 to-violet-700 text-white shadow-sm'
                  : 'text-purple-950/70 hover:bg-white/70 hover:text-purple-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {showManual && (
        <div className="crystal-glass-box rounded-3xl border border-purple-300 p-5 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">1. Live Monitor</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Tracks active outbound SIP dialing, online staff extensions, connected outcomes, and live drop ratios in real time.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">2. Create &amp; Import Leads</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Click + Create Campaign to define a campaign script, handoff extension, and import contacts from Customer 360° CRM or a CSV upload.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">3. Start, Pause, Stop &amp; Retry</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Control every campaign row individually: dispatch batches, pause dialing, stop, or retry failed numbers under your configured Retry Policies.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">4. Smart Dialer Sync</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Automatically respects Smart Dialer Pacing Mode, Max Concurrency limits, AMD detection, and DNC Registry exclusions.
            </p>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-extrabold border flex items-center gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* LIVE MONITOR & ALL CAMPAIGNS */}
      {(activeTab === 'live' || activeTab === 'campaigns') && (
        <div className="space-y-6">
          {activeTab === 'live' && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="crystal-glass-box rounded-3xl p-5">
                <div className="text-[11px] font-black text-purple-950/65 uppercase">
                  Online Staff Desks
                </div>
                <div className="text-2xl font-black text-[#1e1b4b] mt-2 flex items-center justify-between">
                  {onlineAgents} <Users className="w-5 h-5 text-purple-700" />
                </div>
              </div>
              <div className="crystal-glass-box rounded-3xl p-5">
                <div className="text-[11px] font-black text-purple-950/65 uppercase">
                  Active / Dialing Now
                </div>
                <div className="text-2xl font-black text-[#1e1b4b] mt-2 flex items-center justify-between">
                  {totalRinging} <PhoneOutgoing className="w-5 h-5 text-emerald-600" />
                </div>
              </div>
              <div className="crystal-glass-box rounded-3xl p-5">
                <div className="text-[11px] font-black text-purple-950/65 uppercase">
                  Total Connected
                </div>
                <div className="text-2xl font-black text-[#1e1b4b] mt-2 flex items-center justify-between">
                  {totalConnected} <Activity className="w-5 h-5 text-indigo-600" />
                </div>
              </div>
              <div className="crystal-glass-box rounded-3xl p-5">
                <div className="text-[11px] font-black text-purple-950/65 uppercase">
                  Failure / Drop Rate
                </div>
                <div className="text-2xl font-black text-[#1e1b4b] mt-2 flex items-center justify-between">
                  {dropPct}% <BarChart3 className="w-5 h-5 text-rose-600" />
                </div>
              </div>
            </div>
          )}

          <div className="crystal-glass-box rounded-3xl overflow-hidden">
            <div className="p-5 border-b border-purple-200 bg-purple-50/50 flex justify-between items-center">
              <h3 className="font-black text-sm text-[#1e1b4b]">
                {activeTab === 'live'
                  ? 'Active Outbound Campaigns Dashboard'
                  : 'All Organization Campaigns'}
              </h3>
              <span className="text-[11px] font-bold text-purple-800">
                Dialer Status: {dialerSummary.isPaused ? 'PAUSED' : 'READY'}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-purple-50/70 text-purple-950/65 uppercase text-[10px] font-black border-b border-purple-200">
                  <tr>
                    <th className="px-5 py-3">Campaign Name</th>
                    <th className="px-5 py-3">Type</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-center">Pending</th>
                    <th className="px-5 py-3 text-center">Dialing</th>
                    <th className="px-5 py-3 text-center">Completed</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-900/10">
                  {campaigns.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center font-semibold text-purple-950/60">
                        No campaigns created yet. Click &ldquo;+ Create Campaign&rdquo; above to launch your first outbound batch.
                      </td>
                    </tr>
                  ) : (
                    campaigns.map((camp) => (
                      <tr key={camp.id} className="hover:bg-purple-50/40">
                        <td className="px-5 py-3.5 font-black text-[#1e1b4b]">{camp.name}</td>
                        <td className="px-5 py-3.5">
                          <span className="bg-purple-100 text-purple-900 px-2 py-0.5 rounded font-black uppercase text-[10px]">
                            {camp.type}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              camp.status === 'RUNNING'
                                ? 'bg-emerald-100 text-emerald-800'
                                : camp.status === 'PAUSED'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {camp.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-center font-mono font-bold">
                          {camp.metrics.pending}
                        </td>
                        <td className="px-5 py-3.5 text-center font-mono font-bold text-indigo-700">
                          {camp.metrics.ringing}
                        </td>
                        <td className="px-5 py-3.5 text-center font-mono font-bold text-emerald-700">
                          {camp.metrics.answered}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            {camp.status === 'RUNNING' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleCommand(camp.id, 'PAUSE')}
                                className="p-1.5 bg-amber-100 text-amber-800 hover:bg-amber-200 rounded-lg"
                                title="Pause Campaign"
                              >
                                <Pause className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleCommand(camp.id, 'RUN_BATCH')}
                                className="p-1.5 bg-emerald-100 text-emerald-800 hover:bg-emerald-200 rounded-lg"
                                title="Start / Dial Batch"
                              >
                                <Play className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {camp.metrics.failed > 0 && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleCommand(camp.id, 'RETRY_FAILED')}
                                className="p-1.5 bg-indigo-100 text-indigo-800 hover:bg-indigo-200 rounded-lg"
                                title="Retry Failed Leads"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleCommand(camp.id, 'STOP')}
                              className="p-1.5 bg-rose-100 text-rose-800 hover:bg-rose-200 rounded-lg"
                              title="Stop Campaign"
                            >
                              <Square className="w-3.5 h-3.5" />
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
        </div>
      )}

      {/* DIALER SETTINGS SUMMARY TAB */}
      {activeTab === 'settings' && (
        <div className="crystal-glass-box rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-900/10 pb-3">
            <div>
              <h3 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
                <Settings className="w-5 h-5 text-purple-700" /> Linked Smart Dialer Policy
              </h3>
              <p className="text-xs font-medium text-purple-950/70">
                Active engine rules currently enforced across all campaigns in this workspace.
              </p>
            </div>
            <Link
              href="/capabilities/smart-dialer"
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black"
            >
              Configure Full Smart Dialer →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-purple-50 border border-purple-200">
              <div className="font-bold text-purple-950/65 uppercase">Engine State</div>
              <div className="text-base font-black text-[#1e1b4b] mt-1">
                {dialerSummary.isPaused ? 'PAUSED' : 'ACTIVE'}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-purple-50 border border-purple-200">
              <div className="font-bold text-purple-950/65 uppercase">Pacing Mode</div>
              <div className="text-base font-black text-[#1e1b4b] mt-1 uppercase">
                {dialerSummary.pacingMode}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-purple-50 border border-purple-200">
              <div className="font-bold text-purple-950/65 uppercase">Max Concurrency</div>
              <div className="text-base font-black text-[#1e1b4b] mt-1">
                {dialerSummary.maxConcurrency} channels
              </div>
            </div>
            <div className="p-4 rounded-xl bg-purple-50 border border-purple-200">
              <div className="font-bold text-purple-950/65 uppercase">DNC Exclusions</div>
              <div className="text-base font-black text-[#1e1b4b] mt-1">
                {dialerSummary.dncCount} blocked numbers
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE CAMPAIGN MODAL */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140e36]/60 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreateModal(false);
          }}
        >
          <div className="bg-white border border-purple-200 rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden">
            <div className="p-5 border-b border-purple-200 flex justify-between items-center bg-purple-50/70">
              <h2 className="text-lg font-black text-[#1e1b4b]">Create New Outbound Campaign</h2>
              <button
                type="button"
                aria-label="Close campaign modal"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-full hover:bg-purple-100 text-purple-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto text-xs">
              <div>
                <label className="block font-black text-[#1e1b4b] mb-1.5">Campaign Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Q4 Renewal Follow-Up"
                  className="w-full rounded-xl border border-purple-200 px-3.5 py-2.5 text-sm font-bold text-[#1e1b4b] outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-black text-[#1e1b4b] mb-1.5">Dialer Mode</label>
                  <select
                    value={dialerType}
                    onChange={(e) => setDialerType(e.target.value)}
                    className="w-full rounded-xl border border-purple-200 px-3.5 py-2.5 font-bold text-[#1e1b4b] outline-none"
                  >
                    <option value="Predictive">Predictive (AI-paced)</option>
                    <option value="Progressive">Progressive (1-to-1)</option>
                    <option value="Preview">Preview (Manual)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-black text-[#1e1b4b] mb-1.5">
                    Target Handoff Desk
                  </label>
                  <select
                    value={transferExt}
                    onChange={(e) => setTransferExt(e.target.value)}
                    className="w-full rounded-xl border border-purple-200 px-3.5 py-2.5 font-bold text-[#1e1b4b] outline-none"
                  >
                    <option value="">AI Handles Entire Call</option>
                    {extensions.map((ext) => (
                      <option key={ext.id} value={ext.extensionNumber}>
                        Ext {ext.extensionNumber} — {ext.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-black text-[#1e1b4b] mb-1.5">Opening Pitch Script</label>
                <textarea
                  rows={3}
                  value={pitchScript}
                  onChange={(e) => setPitchScript(e.target.value)}
                  className="w-full rounded-xl border border-purple-200 px-3.5 py-2.5 font-medium text-[#1e1b4b] outline-none"
                />
              </div>

              <div>
                <label className="block font-black text-[#1e1b4b] mb-2">
                  Contact List (Lead Source)
                </label>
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
                    onClick={() => setLeadSource('crm')}
                    className={`p-4 rounded-xl border-2 text-left ${
                      leadSource === 'crm'
                        ? 'border-purple-600 bg-purple-50/70'
                        : 'border-purple-200 bg-white'
                    }`}
                  >
                    <div className="font-black text-[#1e1b4b]">Import Customer 360° CRM</div>
                    <div className="text-[11px] text-purple-950/70 mt-0.5">
                      {crmContactsCount} phone contacts available
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => csvInputRef.current?.click()}
                    className={`p-4 rounded-xl border-2 text-left ${
                      leadSource === 'csv'
                        ? 'border-purple-600 bg-purple-50/70'
                        : 'border-purple-200 bg-white'
                    }`}
                  >
                    <div className="font-black text-[#1e1b4b]">
                      {csvFileName ? `CSV: ${csvFileName}` : 'Upload CSV Lead List'}
                    </div>
                    <div className="text-[11px] text-purple-950/70 mt-0.5">
                      {csvLeads.length > 0
                        ? `${csvLeads.length} numbers ready`
                        : 'Click to pick CSV file'}
                    </div>
                  </button>
                </div>
              </div>
            </div>

            <div className="p-5 border-t border-purple-200 bg-purple-50/50 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 font-black text-xs rounded-xl bg-white border border-purple-200 text-purple-900"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreateCampaign(false)}
                className="px-4 py-2 font-black text-xs rounded-xl bg-white border border-purple-400 text-purple-900"
              >
                Save Queue
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreateCampaign(true)}
                className="px-5 py-2 font-black text-xs rounded-xl bg-gradient-to-r from-purple-700 to-violet-700 text-white shadow-md"
              >
                {busy ? 'Launching...' : 'Launch Campaign'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
