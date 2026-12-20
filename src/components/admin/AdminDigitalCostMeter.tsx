'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  Activity,
  ChevronDown,
  Cpu,
  DollarSign,
  Gauge,
  Pause,
  PhoneCall,
  Play,
  RefreshCw,
  Search,
  Settings2,
  TrendingUp,
} from 'lucide-react';

interface LiveCallItem {
  callId: string;
  organizationId: string | null;
  organizationName: string;
  callerId: string;
  extension: string;
  durationSeconds: number;
  voiceEngine?: string;
  model?: string;
  totalTokens?: number;
  estimatedApiNpr?: number;
  estimatedApiUsd?: number;
}

interface OrgMeterRow {
  organizationId: string;
  organizationName: string;
  remainingMinutes: number;
  todayCalls: number;
  todayChats: number;
  todaySeconds: number;
  todayBillableMinutes: number;
  todayTokens: number;
  todaySilenceSavedSec: number;
  todayApiCostNpr: number;
  todayApiCostUsd: number;
  todayBilledNpr: number;
  monthCalls: number;
  monthChats: number;
  monthSeconds: number;
  monthBillableMinutes: number;
  monthTokens: number;
  monthApiCostNpr: number;
  monthApiCostUsd: number;
  monthBilledNpr: number;
  liveCalls: number;
  liveSeconds: number;
  liveApiCostNpr: number;
  primaryEngine: string;
}

interface UsageMeterPayload {
  ok: boolean;
  nepalDate: string;
  usdToNpr: number;
  providerCostPerMinuteOverride: number;
  customerPricePerMinute: number;
  gatewayOnline: boolean;
  live: {
    activeCalls: number;
    totalSeconds: number;
    estimatedApiNpr: number;
    calls: LiveCallItem[];
  };
  today: {
    calls: number;
    failedCalls?: number;
    chats: number;
    seconds: number;
    exactMinutes: number;
    billableMinutes: number;
    tokens: number;
    silenceSavedSec: number;
    apiCostNpr: number;
    apiCostUsd: number;
    billedNpr: number;
    netMarginNpr: number;
    rapidxCalls: number;
    cascadeCalls: number;
  };
  month: {
    calls: number;
    failedCalls?: number;
    chats: number;
    seconds: number;
    exactMinutes: number;
    billableMinutes: number;
    tokens: number;
    apiCostNpr: number;
    apiCostUsd: number;
    billedNpr: number;
    netMarginNpr: number;
  };
  organizations: OrgMeterRow[];
}

function formatDurationClock(totalSec: number) {
  const s = Math.max(0, Math.round(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

interface UsageMeterContextValue {
  data: UsageMeterPayload | null;
  loading: boolean;
  error: string;
  period: 'today' | 'month';
  setPeriod: React.Dispatch<React.SetStateAction<'today' | 'month'>>;
  livePolling: boolean;
  setLivePolling: React.Dispatch<React.SetStateAction<boolean>>;
  query: string;
  setQuery: React.Dispatch<React.SetStateAction<string>>;
  overrideCostInput: string;
  setOverrideCostInput: React.Dispatch<React.SetStateAction<string>>;
  loadMeter: (silent?: boolean) => Promise<void>;
}

const UsageMeterContext = createContext<UsageMeterContextValue | null>(null);

async function fetchUsageMeterPayload(): Promise<{
  ok: boolean;
  payload?: UsageMeterPayload;
  error?: string;
}> {
  try {
    const res = await fetch('/api/admin/usage-meter', { cache: 'no-store' });
    const json = (await res.json()) as UsageMeterPayload & { error?: string };
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || 'Failed to load usage meter' };
    }
    return { ok: true, payload: json };
  } catch {
    return { ok: false, error: 'Network error loading live usage meter' };
  }
}

function useUsageMeterState(): UsageMeterContextValue {
  const ctx = useContext(UsageMeterContext);
  const [data, setData] = useState<UsageMeterPayload | null>(null);
  const [loading, setLoading] = useState(!ctx);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState<'today' | 'month'>('today');
  const [livePolling, setLivePolling] = useState(true);
  const [query, setQuery] = useState('');
  const [overrideCostInput, setOverrideCostInput] = useState('0');

  const applyResult = useCallback((result: Awaited<ReturnType<typeof fetchUsageMeterPayload>>) => {
    if (!result.ok || !result.payload) {
      setError(result.error || 'Failed to load usage meter');
    } else {
      setData(result.payload);
      setError('');
      setOverrideCostInput(String(result.payload.providerCostPerMinuteOverride ?? 0));
    }
    setLoading(false);
  }, []);

  const loadMeter = useCallback(
    async (silent = false) => {
      if (ctx) return ctx.loadMeter(silent);
      if (!silent) setLoading(true);
      const result = await fetchUsageMeterPayload();
      applyResult(result);
    },
    [ctx, applyResult]
  );

  useEffect(() => {
    if (ctx) return;
    let active = true;
    void fetchUsageMeterPayload().then((result) => {
      if (active) applyResult(result);
    });
    return () => {
      active = false;
    };
  }, [ctx, applyResult]);

  useEffect(() => {
    if (ctx || !livePolling) return;
    const id = setInterval(() => {
      void loadMeter(true);
    }, 8000);
    return () => clearInterval(id);
  }, [ctx, livePolling, loadMeter]);

  if (ctx) return ctx;

  return {
    data,
    loading,
    error,
    period,
    setPeriod,
    livePolling,
    setLivePolling,
    query,
    setQuery,
    overrideCostInput,
    setOverrideCostInput,
    loadMeter,
  };
}

export function UsageMeterProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<UsageMeterPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState<'today' | 'month'>('today');
  const [livePolling, setLivePolling] = useState(true);
  const [query, setQuery] = useState('');
  const [overrideCostInput, setOverrideCostInput] = useState('0');

  const applyResult = useCallback((result: Awaited<ReturnType<typeof fetchUsageMeterPayload>>) => {
    if (!result.ok || !result.payload) {
      setError(result.error || 'Failed to load usage meter');
    } else {
      setData(result.payload);
      setError('');
      setOverrideCostInput(String(result.payload.providerCostPerMinuteOverride ?? 0));
    }
    setLoading(false);
  }, []);

  const loadMeter = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      const result = await fetchUsageMeterPayload();
      applyResult(result);
    },
    [applyResult]
  );

  useEffect(() => {
    let active = true;
    void fetchUsageMeterPayload().then((result) => {
      if (active) applyResult(result);
    });
    return () => {
      active = false;
    };
  }, [applyResult]);

  useEffect(() => {
    if (!livePolling) return;
    const id = setInterval(() => {
      void loadMeter(true);
    }, 8000);
    return () => clearInterval(id);
  }, [livePolling, loadMeter]);

  return (
    <UsageMeterContext.Provider
      value={{
        data,
        loading,
        error,
        period,
        setPeriod,
        livePolling,
        setLivePolling,
        query,
        setQuery,
        overrideCostInput,
        setOverrideCostInput,
        loadMeter,
      }}
    >
      {children}
    </UsageMeterContext.Provider>
  );
}

function OrgConsumptionTableContent({
  data,
  loading = false,
  period,
  query,
  setQuery,
  scrollable = false,
}: {
  data: UsageMeterPayload | null;
  loading?: boolean;
  period: 'today' | 'month';
  query: string;
  setQuery: (val: string) => void;
  scrollable?: boolean;
}) {
  const filteredOrgs = (data?.organizations || []).filter((o) =>
    o.organizationName.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <h3 className="text-sm font-black text-[#1e1b4b] flex items-center gap-2">
          <Cpu className="w-4 h-4 text-purple-700" />
          Organization-Wise Consumption ({period === 'today' ? 'Today NST' : 'This Month'})
        </h3>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-purple-950/50 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter organization..."
            aria-label="Filter organization in usage meter"
            className="pl-8 pr-3 py-1.5 rounded-xl text-xs bg-white/80 border border-purple-300/40 text-[#1e1b4b] focus:outline-none focus:ring-2 focus:ring-purple-600"
          />
        </div>
      </div>

      <div
        className={`overflow-x-auto rounded-2xl border border-purple-950/10 bg-white/60 ${
          scrollable ? 'max-h-[420px] overflow-y-auto' : ''
        }`}
      >
        <table className="w-full text-left border-collapse text-xs">
          <thead
            className={
              scrollable
                ? 'sticky top-0 z-10 no-glass bg-[#f8f6ff] shadow-[0_1px_0_rgba(30,27,75,0.1)]'
                : ''
            }
          >
            <tr className="border-b border-purple-950/10 text-purple-950/65 uppercase tracking-wider">
              <th className="p-3 font-bold">Organization</th>
              <th className="p-3 font-bold">Engine</th>
              <th className="p-3 font-bold text-right">Voice Calls</th>
              <th className="p-3 font-bold text-right">Web Chats</th>
              <th className="p-3 font-bold text-right">Minutes (Exact / Billed)</th>
              <th className="p-3 font-bold text-right">Tokens</th>
              <th className="p-3 font-bold text-right">API Cost (Rs / USD)</th>
              <th className="p-3 font-bold text-right">Billed (Rs)</th>
              <th className="p-3 font-bold text-right">Margin (Rs)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-purple-950/10">
            {filteredOrgs.map((org) => {
              const calls = period === 'today' ? org.todayCalls : org.monthCalls;
              const chats = period === 'today' ? org.todayChats : org.monthChats;
              const secs = period === 'today' ? org.todaySeconds : org.monthSeconds;
              const billMins = period === 'today' ? org.todayBillableMinutes : org.monthBillableMinutes;
              const tokens = period === 'today' ? org.todayTokens : org.monthTokens;
              const apiNpr = period === 'today' ? org.todayApiCostNpr : org.monthApiCostNpr;
              const apiUsd = period === 'today' ? org.todayApiCostUsd : org.monthApiCostUsd;
              const billedNpr = period === 'today' ? org.todayBilledNpr : org.monthBilledNpr;
              const margin = Number((billedNpr - apiNpr).toFixed(2));

              return (
                <tr key={org.organizationId} className="hover:bg-white/75 transition-colors">
                  <td className="p-3 font-bold text-[#1e1b4b]">
                    <div className="flex items-center gap-2">
                      <span>{org.organizationName}</span>
                      {org.liveCalls > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800 text-[10px] font-extrabold">
                          {org.liveCalls} LIVE
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-medium text-purple-950/55">
                      Bal: {org.remainingMinutes} min
                    </div>
                  </td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase ${
                        org.primaryEngine === 'rapidx'
                          ? 'bg-purple-700/15 text-purple-900'
                          : 'bg-sky-600/15 text-sky-900'
                      }`}
                    >
                      {org.primaryEngine === 'rapidx' ? 'RapidX Live' : 'Cascade'}
                    </span>
                  </td>
                  <td className="p-3 text-right font-mono tabular-nums font-bold text-[#1e1b4b]">{calls}</td>
                  <td className="p-3 text-right font-mono tabular-nums text-purple-950/75">{chats}</td>
                  <td className="p-3 text-right font-mono tabular-nums text-[#1e1b4b]">
                    {(secs / 60).toFixed(2)}m <span className="text-purple-950/50">/ {billMins}m</span>
                  </td>
                  <td className="p-3 text-right font-mono tabular-nums text-purple-950/80">
                    {tokens.toLocaleString()}
                  </td>
                  <td className="p-3 text-right font-mono tabular-nums font-black text-rose-700">
                    Rs. {apiNpr.toFixed(2)}
                    <div className="text-[10px] font-medium text-purple-950/55">${apiUsd.toFixed(4)}</div>
                  </td>
                  <td className="p-3 text-right font-mono tabular-nums font-bold text-[#1e1b4b]">
                    Rs. {billedNpr.toFixed(2)}
                  </td>
                  <td
                    className={`p-3 text-right font-mono tabular-nums font-black ${
                      margin >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    Rs. {margin.toFixed(2)}
                  </td>
                </tr>
              );
            })}
            {filteredOrgs.length === 0 && (
              <tr>
                <td colSpan={9} className="p-6 text-center text-purple-950/60 font-medium">
                  {loading && !data
                    ? 'Loading organization consumption...'
                    : 'No matching organization call usage found.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminOrgConsumptionAccordion() {
  const { data, loading, error, period, setPeriod, query, setQuery, loadMeter } = useUsageMeterState();
  const [isOpen, setIsOpen] = useState(false);

  const orgCount = data?.organizations.length ?? 0;
  const summary = period === 'today' ? data?.today : data?.month;

  return (
    <section
      aria-label="Organization-Wise Consumption Dropdown"
      className="glass-frosted-card rounded-3xl border border-purple-300/40 overflow-hidden shrink-0"
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls="org-consumption-panel"
        className="w-full p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left hover:bg-white/30 transition-colors"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-purple-700/12 border border-purple-400/25 flex items-center justify-center text-purple-800 shrink-0">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base md:text-lg font-black text-[#1e1b4b] tracking-tight">
                Organization-Wise Consumption ({period === 'today' ? 'Today NST' : 'This Month'})
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-purple-700/10 border border-purple-400/25 text-[11px] font-bold text-purple-900">
                {orgCount} {orgCount === 1 ? 'Org' : 'Orgs'}
              </span>
              {(data?.live.activeCalls ?? 0) > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-extrabold text-emerald-800">
                  {data?.live.activeCalls} LIVE
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-purple-950/65 mt-0.5">
              {isOpen
                ? 'Scroll inside the table below to inspect per-organization calls, minutes, tokens, API cost & margin.'
                : `Click to open and scroll per-organization usage (${summary?.calls ?? 0} calls · Rs. ${(summary?.apiCostNpr ?? 0).toFixed(2)} API spend).`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <span className="px-3 py-1.5 rounded-xl bg-white/75 border border-purple-300/35 text-xs font-bold text-[#1e1b4b] inline-flex items-center gap-1.5">
            {isOpen ? 'Collapse' : 'Open & Scroll'}
            <ChevronDown
              className={`w-4 h-4 text-purple-700 transition-transform duration-200 ${
                isOpen ? 'rotate-180' : ''
              }`}
            />
          </span>
        </div>
      </button>

      {isOpen && (
        <div id="org-consumption-panel" className="px-5 pb-6 md:px-6 pt-2 border-t border-purple-950/10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Select consumption period"
              className="inline-flex rounded-xl bg-white/70 p-1 border border-purple-300/30"
            >
              <button
                type="button"
                onClick={() => setPeriod('today')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  period === 'today'
                    ? 'bg-[#4c1d95] text-white'
                    : 'text-purple-950/70 hover:text-purple-950'
                }`}
              >
                Today NST
              </button>
              <button
                type="button"
                onClick={() => setPeriod('month')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  period === 'month'
                    ? 'bg-[#4c1d95] text-white'
                    : 'text-purple-950/70 hover:text-purple-950'
                }`}
              >
                This Month
              </button>
            </div>

            <button
              type="button"
              onClick={() => void loadMeter(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 border border-purple-300/30 text-xs font-bold text-[#1e1b4b] hover:bg-white"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {error && (
            <div role="alert" className="rounded-2xl bg-rose-500/10 border border-rose-400/30 px-4 py-3 text-xs font-bold text-rose-800">
              {error}
            </div>
          )}

          <OrgConsumptionTableContent
            data={data}
            loading={loading}
            period={period}
            query={query}
            setQuery={setQuery}
            scrollable
          />
        </div>
      )}
    </section>
  );
}

export function AdminDigitalCostMeter({ showOrgTable = true }: { showOrgTable?: boolean } = {}) {
  const {
    data,
    loading,
    error,
    period,
    setPeriod,
    livePolling,
    setLivePolling,
    query,
    setQuery,
    overrideCostInput,
    setOverrideCostInput,
    loadMeter,
  } = useUsageMeterState();
  const [showCalibrate, setShowCalibrate] = useState(false);
  const [savingRate, setSavingRate] = useState(false);

  const handleSaveCalibration = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRate(true);
    try {
      const num = Number(overrideCostInput);
      const res = await fetch('/api/admin/usage-meter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerCostPerMinute: Number.isFinite(num) && num >= 0 ? num : 0,
        }),
      });
      if (res.ok) {
        setShowCalibrate(false);
        await loadMeter(true);
      }
    } finally {
      setSavingRate(false);
    }
  };

  const summary = period === 'today' ? data?.today : data?.month;

  return (
    <section
      aria-label="Live API Usage and Cost Digital Meter"
      className="glass-frosted-card rounded-3xl p-6 space-y-5 border border-purple-300/40"
    >
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#1a103c] text-emerald-300 flex items-center justify-center shadow-lg border border-purple-400/30 shrink-0">
            <Gauge className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-black text-[#1e1b4b] tracking-tight">
                Live API Cost &amp; Minute Digital Meter
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  data?.gatewayOnline
                    ? 'bg-emerald-500/15 text-emerald-800 border border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-800 border border-amber-500/30'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    data?.gatewayOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                />
                {data?.gatewayOnline ? 'SIP Gateway Live' : 'Gateway Poll Standby'}
              </span>
              {data?.nepalDate && (
                <span className="text-[11px] font-semibold text-purple-950/60">
                  NST Date: {data.nepalDate} • 1 USD = Rs. {data.usdToNpr}
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-purple-950/65 mt-0.5">
              Real-time organization call minutes, Gemini token telemetry, and estimated NPR API expenditure.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Select meter period"
            className="inline-flex rounded-xl bg-white/70 p-1 border border-purple-300/30"
          >
            <button
              type="button"
              onClick={() => setPeriod('today')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                period === 'today'
                  ? 'bg-[#4c1d95] text-white'
                  : 'text-purple-950/70 hover:text-purple-950'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setPeriod('month')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                period === 'month'
                  ? 'bg-[#4c1d95] text-white'
                  : 'text-purple-950/70 hover:text-purple-950'
              }`}
            >
              This Month
            </button>
          </div>

          <button
            type="button"
            onClick={() => setLivePolling((p) => !p)}
            aria-pressed={livePolling}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/80 border border-purple-300/30 text-xs font-bold text-[#1e1b4b] hover:bg-white"
          >
            {livePolling ? <Pause className="w-3.5 h-3.5 text-emerald-700" /> : <Play className="w-3.5 h-3.5" />}
            {livePolling ? 'Auto 8s ON' : 'Paused'}
          </button>

          <button
            type="button"
            onClick={() => void loadMeter(false)}
            aria-label="Refresh digital meter now"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/80 border border-purple-300/30 text-xs font-bold text-[#1e1b4b] hover:bg-white"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => setShowCalibrate((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/80 border border-purple-300/30 text-xs font-bold text-[#1e1b4b] hover:bg-white"
          >
            <Settings2 className="w-3.5 h-3.5" />
            Calibrate Rate
          </button>
        </div>
      </div>

      {showCalibrate && (
        <form
          onSubmit={handleSaveCalibration}
          className="rounded-2xl bg-white/85 border border-purple-300/40 p-4 flex flex-col sm:flex-row sm:items-end gap-3"
        >
          <div className="flex-1">
            <label htmlFor="provider-cost-override" className="block text-xs font-bold text-[#1e1b4b] mb-1">
              Fallback API Cost Override (Rs/min) — set 0 for automatic Gemini token pricing
            </label>
            <input
              id="provider-cost-override"
              type="number"
              step="0.1"
              min="0"
              value={overrideCostInput}
              onChange={(e) => setOverrideCostInput(e.target.value)}
              className="w-full sm:w-56 rounded-xl px-3 py-2 text-sm font-mono border border-purple-300/50 bg-white text-[#1e1b4b]"
            />
          </div>
          <button
            type="submit"
            disabled={savingRate}
            className="px-4 py-2 rounded-xl bg-[#4c1d95] text-white text-xs font-bold hover:bg-[#3b1578] disabled:opacity-50"
          >
            {savingRate ? 'Saving...' : 'Save Calibration'}
          </button>
        </form>
      )}

      {error && (
        <div role="alert" className="rounded-2xl bg-rose-500/10 border border-rose-400/30 px-4 py-3 text-xs font-bold text-rose-800">
          {error}
        </div>
      )}

      {/* Digital LED Meter Strip (no-glass-scope preserves crisp white/light text on dark surface) */}
      <div className="no-glass-scope rounded-2xl bg-gradient-to-r from-[#130b2b] via-[#1c1042] to-[#130b2b] text-white p-5 border border-purple-400/30 shadow-inner">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="rounded-xl bg-white/5 border border-white/10 p-4">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-purple-200/75">
              <span>{period === 'today' ? "Today's Voice Calls" : 'Monthly Voice Calls'}</span>
              <PhoneCall className="w-4 h-4 text-sky-300" />
            </div>
            <div className="mt-2 font-mono tabular-nums text-2xl font-black text-sky-300">
              {summary?.calls ?? 0} <span className="text-xs font-semibold text-purple-200/70">answered</span>
              {(summary?.failedCalls ?? 0) > 0 && (
                <span className="ml-2 text-xs font-semibold text-rose-300/90">
                  • {summary?.failedCalls} failed (0s)
                </span>
              )}
              {(summary?.chats ?? 0) > 0 && (
                <span className="ml-2 text-xs font-semibold text-purple-200/70">
                  + {summary?.chats} web chats
                </span>
              )}
            </div>
            <div className="mt-1 font-mono tabular-nums text-xs text-purple-100/80">
              Exact: {summary?.exactMinutes.toFixed(2) ?? '0.00'} min • Billed: {summary?.billableMinutes ?? 0} min
            </div>
          </div>

          <div className="rounded-xl bg-white/5 border border-emerald-400/25 p-4">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-200/85">
              <span>{period === 'today' ? 'Today API Spend (Gemini)' : 'Monthly API Spend'}</span>
              <DollarSign className="w-4 h-4 text-emerald-300" />
            </div>
            <div className="mt-2 font-mono tabular-nums text-2xl font-black text-emerald-300">
              Rs. {(summary?.apiCostNpr ?? 0).toFixed(2)}
            </div>
            <div className="mt-1 font-mono tabular-nums text-xs text-emerald-100/80">
              ≈ ${(summary?.apiCostUsd ?? 0).toFixed(4)} USD • {(summary?.tokens ?? 0).toLocaleString()} tokens
            </div>
          </div>

          <div className="rounded-xl bg-white/5 border border-white/10 p-4">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-purple-200/75">
              <span>Org Balance Billed</span>
              <TrendingUp className="w-4 h-4 text-violet-300" />
            </div>
            <div className="mt-2 font-mono tabular-nums text-2xl font-black text-white">
              Rs. {(summary?.billedNpr ?? 0).toFixed(2)}
            </div>
            <div className="mt-1 font-mono tabular-nums text-xs text-purple-100/80">
              Net Margin:{' '}
              <span
                className={
                  (summary?.netMarginNpr ?? 0) >= 0 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'
                }
              >
                Rs. {(summary?.netMarginNpr ?? 0).toFixed(2)}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-white/5 border border-amber-400/25 p-4">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-amber-200/85">
              <span>Active Calls Right Now</span>
              <Activity className="w-4 h-4 text-amber-300" />
            </div>
            <div className="mt-2 font-mono tabular-nums text-2xl font-black text-amber-300">
              {data?.live.activeCalls ?? 0}{' '}
              <span className="text-xs font-semibold text-amber-100/80">
                ({formatDurationClock(data?.live.totalSeconds ?? 0)})
              </span>
            </div>
            <div className="mt-1 font-mono tabular-nums text-xs text-amber-100/80">
              Live Est: Rs. {(data?.live.estimatedApiNpr ?? 0).toFixed(2)}
              {period === 'today' && (data?.today.silenceSavedSec ?? 0) > 0
                ? ` • Silence saved: ${data?.today.silenceSavedSec}s`
                : ''}
            </div>
          </div>
        </div>

        {/* Live calls currently in progress */}
        {data && data.live.calls.length > 0 && (
          <div className="mt-4 pt-3 border-t border-white/10 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              Currently Running Calls
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {data.live.calls.map((c) => (
                <div
                  key={c.callId}
                  className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-xs font-mono"
                >
                  <span className="truncate font-bold text-white">
                    {c.organizationName} ({c.callerId} → Ext {c.extension})
                  </span>
                  <span className="text-emerald-300 shrink-0 ml-2">
                    {formatDurationClock(c.durationSeconds)} • {c.voiceEngine === 'rapidx' ? 'RapidX' : 'Cascade'} • Rs.{' '}
                    {(c.estimatedApiNpr ?? 0).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Organization Breakdown Table (optional inline; on /admin rendered in bottom collapsible drawer) */}
      {showOrgTable && (
        <OrgConsumptionTableContent
          data={data}
          period={period}
          query={query}
          setQuery={setQuery}
        />
      )}
    </section>
  );
}
