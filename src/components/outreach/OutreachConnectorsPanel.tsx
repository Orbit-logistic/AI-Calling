'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Webhook,
  ShieldAlert,
  Clock,
  CheckCircle2,
  Play,
  Plus,
  RefreshCw,
  X,
  Lock,
  Unlock,
  Copy,
} from 'lucide-react';
import { Button } from '@/components/Button';

interface ExternalSourceItem {
  id: string;
  name: string;
  mode: string;
  endpointUrl: string | null;
  industryHint: string | null;
  lastSyncedAt: string | null;
  isActive: boolean;
  _count?: { contacts: number };
}

interface ColdCampaignItem {
  id: string;
  name: string;
  targetBuckets: string[];
  autoDialEnabled: boolean;
  requireApproval: boolean;
  quietHoursJson: { start?: string; end?: string; tz?: string };
  maxAttempts: number;
  concurrencyCap: number;
  status: string;
}

interface OutreachContactRow {
  id: string;
  fullName: string;
  phone: string;
  category: string;
  status: string;
  dueDate: string | null;
  dateBucket: string;
  consentStatus: string;
  attempts: number;
}

export function OutreachConnectorsPanel() {
  const [loading, setLoading] = useState(true);
  const [autoColdCallEnabled, setAutoColdCallEnabled] = useState(false);
  const [sources, setSources] = useState<ExternalSourceItem[]>([]);
  const [coldCampaigns, setColdCampaigns] = useState<ColdCampaignItem[]>([]);
  const [contacts, setContacts] = useState<OutreachContactRow[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    buckets: { overdue: 0, due_today: 0, upcoming: 0 },
    consent: { granted: 0, dnc: 0, revoked: 0, pending: 0 },
  });
  const [bucketFilter, setBucketFilter] = useState<'all' | 'overdue' | 'due_today' | 'upcoming'>('all');
  const [notice, setNotice] = useState<string | null>(null);
  const [createdSecret, setCreatedSecret] = useState<{ sourceId: string; secret: string } | null>(null);

  const [showSourceModal, setShowSourceModal] = useState(false);
  const [sourceForm, setSourceForm] = useState({
    name: '',
    mode: 'webhook_push' as 'webhook_push' | 'pull_api' | 'local_agent',
    endpointUrl: '',
  });

  const [showCampaignModal, setShowCampaignModal] = useState(false);
  const [campForm, setCampForm] = useState({
    name: '',
    targetBuckets: ['overdue', 'due_today'] as Array<'overdue' | 'due_today' | 'upcoming'>,
    requireApproval: true,
    autoDialEnabled: false,
    quietStart: '19:00',
    quietEnd: '09:30',
    maxAttempts: 3,
    concurrencyCap: 2,
    pitchScript:
      'नमस्ते {{name}} ज्यू, तपाईंको बाँकी सेवा वा अपोइन्टमेन्ट सम्बन्धी जानकारीका लागि Nexus AI बाट फोन गरिएको हो।',
  });

  const loadData = useCallback(async () => {
    try {
      const res = await fetch('/api/integrations/sources', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setAutoColdCallEnabled(Boolean(data.autoColdCallEnabled));
        setSources(data.sources || []);
        setColdCampaigns(data.coldCampaigns || []);
        setContacts(data.contacts || []);
        if (data.summary) setSummary(data.summary);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!showSourceModal && !showCampaignModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSourceModal(false);
        setShowCampaignModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSourceModal, showCampaignModal]);

  const toggleOrgPolicy = async () => {
    const nextVal = !autoColdCallEnabled;
    const res = await fetch('/api/integrations/sources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'toggle_org_policy', autoColdCallEnabled: nextVal }),
    });
    if (res.ok) {
      setAutoColdCallEnabled(nextVal);
      setNotice(
        nextVal
          ? 'Tenant Auto Cold Calling policy enabled (still gated by consent, balance, quiet hours & calendar).'
          : 'Tenant Auto Cold Calling policy paused.'
      );
    }
  };

  const handleCreateSource = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/integrations/sources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create_source', ...sourceForm }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      setCreatedSecret({ sourceId: data.source.id, secret: data.signingSecret });
      setSourceForm({ name: '', mode: 'webhook_push', endpointUrl: '' });
      setShowSourceModal(false);
      setNotice(`External connector "${data.source.name}" created. Save the HMAC secret shown below.`);
      await loadData();
    } else {
      setNotice(data.error || 'Could not create external source.');
    }
  };

  const handlePullSource = async (sourceId: string) => {
    const res = await fetch('/api/integrations/contacts-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'pull', sourceId }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      setNotice(
        `Synced ${data.totalProcessed} contacts (Overdue: ${data.buckets?.overdue || 0}, Today: ${data.buckets?.due_today || 0}, Upcoming: ${data.buckets?.upcoming || 0}).`
      );
      await loadData();
    } else {
      setNotice(data.error || 'Connector pull failed.');
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/integrations/sources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_cold_campaign',
        ...campForm,
        status: campForm.requireApproval ? 'draft' : 'active',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      setShowCampaignModal(false);
      setNotice(`Cold Campaign "${data.campaign.name}" created.`);
      await loadData();
    } else {
      setNotice(data.error || 'Failed to create campaign.');
    }
  };

  const toggleCampaignActive = async (c: ColdCampaignItem) => {
    const nextActive = c.status !== 'active';
    const res = await fetch('/api/integrations/sources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_cold_campaign',
        campaignId: c.id,
        status: nextActive ? 'active' : 'paused',
        requireApproval: false,
        autoDialEnabled: nextActive,
      }),
    });
    if (res.ok) await loadData();
  };

  const runEligibleBatch = async (campaignId?: string) => {
    const res = await fetch('/api/outreach/auto-dial/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(campaignId ? { campaignId } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const first = data.results?.[0];
      if (data.skipped || first?.skipped) {
        setNotice(first?.message || data.message || 'Auto-dial cycle deferred by policy guard.');
      } else {
        setNotice(
          `Batch executed: claimed ${first?.claimed || 0}, dialed ${first?.dialed || 0} consented contacts.`
        );
      }
      await loadData();
    } else {
      setNotice(data.error || 'Auto-dial check failed.');
    }
  };

  const filteredContacts = contacts.filter((c) =>
    bucketFilter === 'all' ? true : c.dateBucket === bucketFilter
  );

  return (
    <section
      aria-label="External Contacts Ingestion and Permission-Gated Auto Cold Calling"
      className="crystal-glass-box rounded-3xl p-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-purple-800">
            <Webhook className="w-4 h-4" />
            <span>External CRM / ERP Sync &amp; 3-Way Date Buckets</span>
          </div>
          <h2 className="text-xl font-black text-[#1e1b4b] mt-1">
            Consent-Gated Outreach &amp; Auto-Dial Policy
          </h2>
          <p className="text-xs font-medium text-purple-950/70">
            Pull/webhook contacts from Hospital, Bank or Local Intranet ERPs into Overdue, Due Today &amp; Upcoming queues with Nepal quiet-hours ({campForm.quietStart}–{campForm.quietEnd} NPT) &amp; Google Calendar guard.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleOrgPolicy}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition ${
              autoColdCallEnabled
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-900'
                : 'bg-white/60 border-purple-300/60 text-purple-900'
            }`}
          >
            {autoColdCallEnabled ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>Auto-Dial Policy: {autoColdCallEnabled ? 'ON' : 'OFF'}</span>
          </button>

          <Button type="button" onClick={() => setShowSourceModal(true)} className="text-xs px-3.5 py-2">
            <Plus className="w-3.5 h-3.5 mr-1 inline" /> Connect Site
          </Button>
          <Button type="button" onClick={() => setShowCampaignModal(true)} className="text-xs px-3.5 py-2">
            <Plus className="w-3.5 h-3.5 mr-1 inline" /> Auto-Dial Rule
          </Button>
          <button
            type="button"
            onClick={() => void runEligibleBatch()}
            className="px-3.5 py-2 rounded-xl bg-purple-900 text-white text-xs font-bold hover:bg-purple-800 flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" /> Run Eligible Check
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-2xl bg-purple-700/10 border border-purple-400/30 text-xs font-semibold text-purple-950 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {createdSecret && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 text-xs space-y-1.5">
          <div className="font-bold text-amber-950">One-Time HMAC Signing Credentials (POST /api/integrations/contacts-sync)</div>
          <div className="font-mono text-[11px] break-all">
            x-source-id: {createdSecret.sourceId} | secret: {createdSecret.secret}
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(`x-source-id=${createdSecret.sourceId}\nSECRET=${createdSecret.secret}`);
            }}
            className="inline-flex items-center gap-1 text-amber-900 font-bold hover:underline"
          >
            <Copy className="w-3 h-3" /> Copy Credentials
          </button>
        </div>
      )}

      {/* 3-Way Date Buckets + Consent Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => setBucketFilter(bucketFilter === 'overdue' ? 'all' : 'overdue')}
          className={`p-3 rounded-2xl border text-left transition ${
            bucketFilter === 'overdue' ? 'bg-rose-500/15 border-rose-400' : 'bg-white/55 border-white/70'
          }`}
        >
          <div className="text-[11px] font-bold uppercase text-rose-800">1. Overdue / Missed</div>
          <div className="text-2xl font-black text-rose-900">{summary.buckets.overdue}</div>
        </button>

        <button
          type="button"
          onClick={() => setBucketFilter(bucketFilter === 'due_today' ? 'all' : 'due_today')}
          className={`p-3 rounded-2xl border text-left transition ${
            bucketFilter === 'due_today' ? 'bg-amber-500/15 border-amber-400' : 'bg-white/55 border-white/70'
          }`}
        >
          <div className="text-[11px] font-bold uppercase text-amber-800">2. Due Today</div>
          <div className="text-2xl font-black text-amber-900">{summary.buckets.due_today}</div>
        </button>

        <button
          type="button"
          onClick={() => setBucketFilter(bucketFilter === 'upcoming' ? 'all' : 'upcoming')}
          className={`p-3 rounded-2xl border text-left transition ${
            bucketFilter === 'upcoming' ? 'bg-indigo-500/15 border-indigo-400' : 'bg-white/55 border-white/70'
          }`}
        >
          <div className="text-[11px] font-bold uppercase text-indigo-800">3. Upcoming</div>
          <div className="text-2xl font-black text-indigo-900">{summary.buckets.upcoming}</div>
        </button>

        <div className="p-3 rounded-2xl border bg-white/55 border-white/70">
          <div className="text-[11px] font-bold uppercase text-emerald-800 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Opted-In
          </div>
          <div className="text-2xl font-black text-emerald-900">{summary.consent.granted}</div>
        </div>

        <div className="p-3 rounded-2xl border bg-white/55 border-white/70">
          <div className="text-[11px] font-bold uppercase text-slate-700 flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5" /> DNC / Blocked
          </div>
          <div className="text-2xl font-black text-slate-900">
            {summary.consent.dnc + summary.consent.revoked}
          </div>
        </div>
      </div>

      {/* Connected Sources & Active Rules */}
      {!loading && (sources.length > 0 || coldCampaigns.length > 0 || filteredContacts.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white/50 border border-white/70 p-4 space-y-2">
            <div className="text-xs font-extrabold uppercase text-purple-950/70">
              Connected Sites &amp; Policy Rules
            </div>
            {sources.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-purple-950/10">
                <div>
                  <span className="font-bold text-[#1e1b4b]">{s.name}</span>{' '}
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 font-bold">
                    {s.mode}
                  </span>
                </div>
                {s.mode !== 'webhook_push' && s.endpointUrl && (
                  <button
                    type="button"
                    onClick={() => void handlePullSource(s.id)}
                    className="inline-flex items-center gap-1 text-purple-800 font-bold hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" /> Pull Now
                  </button>
                )}
              </div>
            ))}
            {coldCampaigns.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-purple-950/10">
                <div>
                  <div className="font-bold text-[#1e1b4b]">{c.name}</div>
                  <div className="text-[11px] text-purple-950/65 flex items-center gap-2">
                    <span>Buckets: {Array.isArray(c.targetBuckets) ? c.targetBuckets.join(', ') : ''}</span>
                    <span className="inline-flex items-center gap-0.5">
                      <Clock className="w-3 h-3" /> Quiet {c.quietHoursJson?.start || '19:00'}–{c.quietHoursJson?.end || '09:30'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleCampaignActive(c)}
                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] ${
                    c.status === 'active'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-purple-200 text-purple-950'
                  }`}
                >
                  {c.status === 'active' ? 'Auto-Active' : 'Approve & Activate'}
                </button>
              </div>
            ))}
            {sources.length === 0 && coldCampaigns.length === 0 && (
              <p className="text-xs text-purple-950/60">No external connectors or auto-dial rules added yet.</p>
            )}
          </div>

          <div className="rounded-2xl bg-white/50 border border-white/70 p-4 space-y-2 max-h-56 overflow-y-auto">
            <div className="text-xs font-extrabold uppercase text-purple-950/70">
              Synced Outreach Contacts ({filteredContacts.length})
            </div>
            {filteredContacts.slice(0, 12).map((ct) => (
              <div key={ct.id} className="flex items-center justify-between gap-2 text-xs py-1 border-b border-purple-950/10">
                <div>
                  <span className="font-bold text-[#1e1b4b]">{ct.fullName}</span>{' '}
                  <span className="text-purple-950/65">({ct.phone})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-900">
                    {ct.dateBucket}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      ct.consentStatus === 'granted'
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-rose-100 text-rose-900'
                    }`}
                  >
                    {ct.consentStatus}
                  </span>
                </div>
              </div>
            ))}
            {filteredContacts.length === 0 && (
              <p className="text-xs text-purple-950/60">
                Push records to <code className="font-mono">POST /api/integrations/contacts-sync</code> or pull from your ERP/Hospital site.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Modal: Connect External / Local Site */}
      {showSourceModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowSourceModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="connect-source-title"
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 id="connect-source-title" className="text-lg font-black text-[#1e1b4b]">
                Connect External / Local Intranet Site
              </h3>
              <button type="button" onClick={() => setShowSourceModal(false)} aria-label="Close modal">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSource} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Portal / ERP Name *</label>
                <input
                  required
                  value={sourceForm.name}
                  onChange={(e) => setSourceForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Hospital HMIS / Bank Loan ERP"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Sync Mode</label>
                <select
                  value={sourceForm.mode}
                  onChange={(e) =>
                    setSourceForm((p) => ({
                      ...p,
                      mode: e.target.value as 'webhook_push' | 'pull_api' | 'local_agent',
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="webhook_push">Webhook Push (HMAC-SHA256 Signed)</option>
                  <option value="pull_api">Public Pull API (JSON/CSV)</option>
                  <option value="local_agent">Local / Intranet Agent Pull (VPN/Tunnel)</option>
                </select>
              </div>
              {sourceForm.mode !== 'webhook_push' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Endpoint URL</label>
                  <input
                    value={sourceForm.endpointUrl}
                    onChange={(e) => setSourceForm((p) => ({ ...p, endpointUrl: e.target.value }))}
                    placeholder="https://erp.example.com/api/due-contacts"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}
              <Button type="submit" className="w-full py-2.5">
                Create Connector &amp; Generate HMAC Secret
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Permission-Gated Auto-Dial Rule */}
      {showCampaignModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowCampaignModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-cold-rule-title"
            className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 id="create-cold-rule-title" className="text-lg font-black text-[#1e1b4b]">
                New Permission-Gated Cold Campaign Rule
              </h3>
              <button type="button" onClick={() => setShowCampaignModal(false)} aria-label="Close modal">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCampaign} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Rule Name *</label>
                <input
                  required
                  value={campForm.name}
                  onChange={(e) => setCampForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Missed OPD & Today Follow-up"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <span className="block text-xs font-bold text-slate-700 mb-1">Target Date Buckets</span>
                <div className="flex flex-wrap gap-3 text-xs font-semibold">
                  {(['overdue', 'due_today', 'upcoming'] as const).map((b) => (
                    <label key={b} className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={campForm.targetBuckets.includes(b)}
                        onChange={(e) =>
                          setCampForm((p) => ({
                            ...p,
                            targetBuckets: e.target.checked
                              ? [...p.targetBuckets, b]
                              : p.targetBuckets.filter((x) => x !== b),
                          }))
                        }
                      />
                      <span>{b}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Quiet Hours Start (NPT)</label>
                  <input
                    value={campForm.quietStart}
                    onChange={(e) => setCampForm((p) => ({ ...p, quietStart: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Quiet Hours End (NPT)</label>
                  <input
                    value={campForm.quietEnd}
                    onChange={(e) => setCampForm((p) => ({ ...p, quietEnd: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={!campForm.requireApproval}
                  onChange={(e) =>
                    setCampForm((p) => ({
                      ...p,
                      requireApproval: !e.target.checked,
                      autoDialEnabled: e.target.checked,
                    }))
                  }
                />
                <span>Allow Auto-Dialing without manual batch approval (still checks consent, balance &amp; calendar)</span>
              </label>
              <Button type="submit" className="w-full py-2.5">
                Save Cold Campaign Rule
              </Button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
