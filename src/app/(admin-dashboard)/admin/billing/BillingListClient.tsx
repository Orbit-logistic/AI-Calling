'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/Button';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  CreditCard,
  Globe2,
  Inbox,
  Lock,
  PlusCircle,
  QrCode,
  Save,
  Search,
  ShieldCheck,
  Unlock,
  XCircle,
} from 'lucide-react';
import type { NexusModuleDef, NexusModuleSlug } from '@/lib/billing/entitlements';

interface AdminBillingTx {
  id: string;
  type: string;
  minutes: number;
  description: string | null;
  createdAt: string | Date;
}

interface AdminWebhookReq {
  id: string;
  eventType: string;
  status: string;
  createdAt: string | Date;
  payload: unknown;
}

interface AdminPackageItem {
  id: string;
  name: string;
  minutes: number;
  calculatedPrice: number;
}

interface AdminOrgItem {
  id: string;
  name: string;
  organizationBalance?: { remainingMinutes: number } | null;
  billingTransactions?: AdminBillingTx[];
  webhookEvents?: AdminWebhookReq[];
  entitlements: {
    strictLock: boolean;
    unlockedModules: NexusModuleSlug[];
  };
}

interface GatewayConfigClient {
  paypal: {
    enabled: boolean;
    mode: 'sandbox' | 'live';
    paypalEmailOrLink: string;
    clientId: string;
    hasApiCredentials: boolean;
  };
  fonepay: {
    enabled: boolean;
    mode: 'sandbox' | 'live';
    merchantCode: string;
    merchantName: string;
    bankDetails: string;
    autoVerifySandbox: boolean;
    hasMerchantSecret: boolean;
  };
}

export default function BillingListClient({
  orgs,
  packages = [],
  initialGateways,
  modulesCatalog = [],
}: {
  orgs: AdminOrgItem[];
  packages?: AdminPackageItem[];
  initialGateways: GatewayConfigClient;
  modulesCatalog?: NexusModuleDef[];
}) {
  const router = useRouter();
  const [expandedOrg, setExpandedOrg] = useState<string | null>(orgs[0]?.id || null);
  const [orgSearch, setOrgSearch] = useState('');
  const [requestFeedback, setRequestFeedback] = useState<string | null>(null);
  const [requestBusyId, setRequestBusyId] = useState<string | null>(null);
  const [requestModulesMap, setRequestModulesMap] = useState<Record<string, NexusModuleSlug[]>>({});
  const [requestMinutesMap, setRequestMinutesMap] = useState<Record<string, string>>({});

  const pendingRequests = orgs.flatMap((org) =>
    (org.webhookEvents || [])
      .filter((ev) => ev.status === 'PENDING')
      .map((ev) => ({ org, ev }))
  );

  const getModulesForRequest = (evId: string, payload: Record<string, unknown>): NexusModuleSlug[] => {
    if (requestModulesMap[evId]) return requestModulesMap[evId];
    if (Array.isArray(payload.selectedModules)) {
      return payload.selectedModules as NexusModuleSlug[];
    }
    return [];
  };

  const toggleRequestModule = (evId: string, payload: Record<string, unknown>, slug: NexusModuleSlug) => {
    const current = getModulesForRequest(evId, payload);
    const next = current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug];
    setRequestModulesMap((prev) => ({ ...prev, [evId]: next }));
  };

  const handleGlobalApproveRequest = async (
    orgId: string,
    evId: string,
    payload: Record<string, unknown>
  ) => {
    const selected = getModulesForRequest(evId, payload);
    if (selected.length === 0) {
      setRequestFeedback('Select at least one feature/module before approving.');
      return;
    }
    const minsStr = requestMinutesMap[evId];
    const addMinutes =
      minsStr !== undefined ? Math.max(0, Number(minsStr) || 0) : Number(payload.creditsMinutes) || 0;

    setRequestBusyId(evId);
    setRequestFeedback(null);
    try {
      const res = await fetch('/api/admin/billing/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'APPROVE_REQUEST',
          organizationId: orgId,
          webhookEventId: evId,
          modules: selected,
          addMinutes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRequestFeedback(data.error || 'Could not approve request.');
        return;
      }
      setRequestFeedback(`Approved & unlocked ${selected.length} feature(s)!`);
      router.refresh();
    } finally {
      setRequestBusyId(null);
    }
  };

  const handleGlobalRejectRequest = async (orgId: string, evId: string) => {
    setRequestBusyId(evId);
    setRequestFeedback(null);
    try {
      const res = await fetch('/api/admin/billing/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'REJECT_REQUEST',
          organizationId: orgId,
          webhookEventId: evId,
        }),
      });
      if (res.ok) {
        setRequestFeedback('Request marked as rejected.');
        router.refresh();
      }
    } finally {
      setRequestBusyId(null);
    }
  };

  const filteredOrgs = orgs.filter((o) =>
    o.name.toLowerCase().includes(orgSearch.trim().toLowerCase())
  );

  // Gateway settings state
  const [ppEnabled, setPpEnabled] = useState(initialGateways.paypal.enabled);
  const [ppMode, setPpMode] = useState<'sandbox' | 'live'>(initialGateways.paypal.mode);
  const [ppEmailOrLink, setPpEmailOrLink] = useState(initialGateways.paypal.paypalEmailOrLink);
  const [ppClientId, setPpClientId] = useState(initialGateways.paypal.clientId);
  const [ppSecret, setPpSecret] = useState(initialGateways.paypal.hasApiCredentials ? '********' : '');

  const [fpEnabled, setFpEnabled] = useState(initialGateways.fonepay.enabled);
  const [fpMode, setFpMode] = useState<'sandbox' | 'live'>(initialGateways.fonepay.mode);
  const [fpMerchantCode, setFpMerchantCode] = useState(initialGateways.fonepay.merchantCode);
  const [fpMerchantName, setFpMerchantName] = useState(initialGateways.fonepay.merchantName);
  const [fpBankDetails, setFpBankDetails] = useState(initialGateways.fonepay.bankDetails);
  const [fpSecret, setFpSecret] = useState(initialGateways.fonepay.hasMerchantSecret ? '********' : '');
  const [fpAutoSandbox, setFpAutoSandbox] = useState(initialGateways.fonepay.autoVerifySandbox);

  const [savingGateways, setSavingGateways] = useState(false);
  const [gatewayMsg, setGatewayMsg] = useState<string | null>(null);

  const handleSaveGateways = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGateways(true);
    setGatewayMsg(null);
    try {
      const res = await fetch('/api/admin/payment-gateways', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paypal: {
            enabled: ppEnabled,
            mode: ppMode,
            paypalEmailOrLink: ppEmailOrLink.trim(),
            clientId: ppClientId.trim(),
            clientSecret: ppSecret.trim(),
          },
          fonepay: {
            enabled: fpEnabled,
            mode: fpMode,
            merchantCode: fpMerchantCode.trim(),
            merchantName: fpMerchantName.trim(),
            bankDetails: fpBankDetails.trim(),
            secretKey: fpSecret.trim(),
            autoVerifySandbox: fpAutoSandbox,
          },
        }),
      });
      if (res.ok) {
        setGatewayMsg('PayPal (International) & Fonepay (Nepal) settings saved cleanly.');
        router.refresh();
      } else {
        setGatewayMsg('Failed to save gateway settings.');
      }
    } finally {
      setSavingGateways(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top-Level Pending Feature Unlock Requests Queue */}
      <div className="crystal-glass-box rounded-3xl p-6 space-y-4 border-2 border-purple-400/40">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-900/10 pb-3.5">
          <div>
            <h2 className="text-lg font-black text-[#1e1b4b] flex items-center gap-2">
              <Inbox className="w-5 h-5 text-purple-700" />
              Pending Feature Unlock Requests ({pendingRequests.length})
            </h2>
            <p className="text-xs font-medium text-purple-950/70 mt-0.5">
              Organizations requesting feature unlocks appear here. Pick exact modules to unlock and click Approve.
            </p>
          </div>
          {pendingRequests.length > 0 && (
            <span className="px-3 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-xs font-black">
              {pendingRequests.length} Awaiting Super Admin
            </span>
          )}
        </div>

        {requestFeedback && (
          <div className="rounded-xl bg-purple-50 border border-purple-200 px-4 py-2.5 text-xs font-bold text-purple-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{requestFeedback}</span>
          </div>
        )}

        {pendingRequests.length === 0 ? (
          <div className="rounded-2xl bg-white/70 border border-purple-100 p-6 text-center text-xs font-semibold text-purple-950/65">
            No pending unlock requests right now. Use the Organization cards below to manually toggle any organization&apos;s features anytime.
          </div>
        ) : (
          <div className="space-y-4">
            {pendingRequests.map(({ org, ev }) => {
              const pl = (ev.payload as Record<string, unknown>) || {};
              const pickedMods = getModulesForRequest(ev.id, pl);
              const defaultMins =
                requestMinutesMap[ev.id] !== undefined
                  ? requestMinutesMap[ev.id]
                  : String(Number(pl.creditsMinutes) || 0);
              return (
                <div
                  key={ev.id}
                  className="rounded-2xl bg-white/90 border border-purple-200 p-5 space-y-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-black text-[#1e1b4b]">{org.name}</span>
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                          PENDING APPROVAL
                        </span>
                      </div>
                      <div className="text-xs font-bold text-purple-900 mt-0.5">
                        Requested: {String(pl.planName || ev.eventType)}{' '}
                        {pl.priceLabel ? `(${String(pl.priceLabel)})` : ''}
                      </div>
                      <div className="text-[11px] font-medium text-purple-950/65 mt-0.5">
                        {pl.requestedByEmail ? `By: ${String(pl.requestedByEmail)} • ` : ''}
                        {new Date(ev.createdAt).toLocaleString()}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="text-[11px] font-bold text-purple-950/75 flex items-center gap-1.5">
                        <span>Add Minutes:</span>
                        <input
                          type="number"
                          min="0"
                          value={defaultMins}
                          onChange={(e) =>
                            setRequestMinutesMap((prev) => ({ ...prev, [ev.id]: e.target.value }))
                          }
                          className="w-24 rounded-lg border border-purple-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1e1b4b]"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Feature checkboxes Super Admin can tailor before approving */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-black uppercase tracking-wider text-purple-950/65">
                      Select Features to Unlock for {org.name}:
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {modulesCatalog.map((mod) => {
                        const checked = pickedMods.includes(mod.slug);
                        return (
                          <label
                            key={mod.slug}
                            className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                              checked
                                ? 'bg-purple-50 border-purple-500 text-[#1e1b4b]'
                                : 'bg-white border-purple-100 text-purple-950/65'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleRequestModule(ev.id, pl, mod.slug)}
                              className="accent-purple-700 w-3.5 h-3.5"
                            />
                            <span className="truncate">{mod.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={requestBusyId === ev.id}
                      onClick={() => handleGlobalRejectRequest(org.id, ev.id)}
                      className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-black inline-flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                    <Button
                      type="button"
                      disabled={requestBusyId === ev.id}
                      onClick={() => handleGlobalApproveRequest(org.id, ev.id, pl)}
                      className="bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black px-5 py-2 rounded-xl shadow-md"
                    >
                      {requestBusyId === ev.id
                        ? 'Unlocking...'
                        : `Approve & Unlock (${pickedMods.length})`}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Payment Gateways Configuration Panel (PayPal Outside Nepal + Fonepay Inside Nepal) */}
      <form
        onSubmit={handleSaveGateways}
        className="crystal-glass-box rounded-3xl p-6 space-y-6 border border-white/85"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-purple-900/10 pb-4">
          <div>
            <h2 className="text-lg font-black text-[#1e1b4b] flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-purple-700" />
              Payment Gateways Setup (PayPal Global &amp; Fonepay Nepal)
            </h2>
            <p className="text-xs font-medium text-purple-950/70 mt-0.5">
              Customers outside Nepal pay in USD via PayPal; customers in Nepal pay in रू NPR via Fonepay QR. Verified payments automatically unlock purchased services.
            </p>
          </div>
          <Button
            type="submit"
            disabled={savingGateways}
            className="bg-gradient-to-r from-purple-700 to-violet-700 text-white font-black text-xs px-5 py-2.5 rounded-xl flex items-center gap-2 shadow-md"
          >
            <Save className="w-4 h-4" />
            {savingGateways ? 'Saving...' : 'Save Payment Settings'}
          </Button>
        </div>

        {gatewayMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{gatewayMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* PayPal Account Settings (International / Outside Nepal) */}
          <div className="rounded-2xl bg-white/80 border border-purple-200/70 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-sky-600/15 text-sky-700 flex items-center justify-center">
                  <Globe2 className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#1e1b4b]">PayPal (International USD)</h3>
                  <p className="text-[11px] font-medium text-purple-950/65">
                    For customers outside Nepal
                  </p>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-black text-[#1e1b4b] cursor-pointer">
                <input
                  type="checkbox"
                  checked={ppEnabled}
                  onChange={(e) => setPpEnabled(e.target.checked)}
                  className="h-4 w-4 accent-purple-700"
                />
                Enable PayPal
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-purple-950/75 mb-1">Mode</label>
                <select
                  value={ppMode}
                  onChange={(e) => setPpMode(e.target.value as 'sandbox' | 'live')}
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 font-bold"
                >
                  <option value="sandbox">Sandbox / Testing</option>
                  <option value="live">Live Production</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-purple-950/75 mb-1">
                  PayPal Account Email or PayPal.me Link
                </label>
                <input
                  type="text"
                  value={ppEmailOrLink}
                  onChange={(e) => setPpEmailOrLink(e.target.value)}
                  placeholder="billing@yourcompany.com or paypal.me/yourname"
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-purple-950/75 mb-1">
                  PayPal REST Client ID (Auto-Unlock)
                </label>
                <input
                  type="text"
                  value={ppClientId}
                  onChange={(e) => setPpClientId(e.target.value)}
                  placeholder="Optional for instant API auto-capture"
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-purple-950/75 mb-1">
                  PayPal Client Secret (Encrypted)
                </label>
                <input
                  type="password"
                  value={ppSecret}
                  onChange={(e) => setPpSecret(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 font-semibold"
                />
              </div>
            </div>
          </div>

          {/* Fonepay Details Settings (Nepal NPR) */}
          <div className="rounded-2xl bg-white/80 border border-purple-200/70 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-rose-600/15 text-rose-700 flex items-center justify-center">
                  <QrCode className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#1e1b4b]">Fonepay (Nepal NPR)</h3>
                  <p className="text-[11px] font-medium text-purple-950/65">
                    Dynamic Fonepay QR &amp; Merchant Transfer for Nepal
                  </p>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-black text-[#1e1b4b] cursor-pointer">
                <input
                  type="checkbox"
                  checked={fpEnabled}
                  onChange={(e) => setFpEnabled(e.target.checked)}
                  className="h-4 w-4 accent-purple-700"
                />
                Enable Fonepay
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-purple-950/75 mb-1">Fonepay Mode</label>
                <select
                  value={fpMode}
                  onChange={(e) => setFpMode(e.target.value as 'sandbox' | 'live')}
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 font-bold"
                >
                  <option value="sandbox">Sandbox / Demo Test</option>
                  <option value="live">Live Merchant (Manual/API Verify)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-purple-950/75 mb-1">Fonepay Merchant Code (PID)</label>
                <input
                  type="text"
                  value={fpMerchantCode}
                  onChange={(e) => setFpMerchantCode(e.target.value)}
                  placeholder="e.g. FONEPAY_MERCHANT_ID"
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-purple-950/75 mb-1">Merchant Account Name</label>
                <input
                  type="text"
                  value={fpMerchantName}
                  onChange={(e) => setFpMerchantName(e.target.value)}
                  placeholder="Smart soft & Trade link Pvt.Ltd"
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-purple-950/75 mb-1">Secret Key (Encrypted HMAC)</label>
                <input
                  type="password"
                  value={fpSecret}
                  onChange={(e) => setFpSecret(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 font-semibold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-purple-950/75 mb-1">
                  Bank / Fonepay Terminal Instructions (Shown on Nepal Checkout)
                </label>
                <input
                  type="text"
                  value={fpBankDetails}
                  onChange={(e) => setFpBankDetails(e.target.value)}
                  placeholder="e.g. Nabil Bank • A/C 0123456789 • Smart soft & Trade link Pvt.Ltd"
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 font-semibold"
                />
              </div>
              <label className="sm:col-span-2 flex items-center gap-2 font-bold text-purple-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fpAutoSandbox}
                  onChange={(e) => setFpAutoSandbox(e.target.checked)}
                  className="h-4 w-4 accent-purple-700"
                />
                Auto-unlock purchased features immediately in Sandbox testing mode
              </label>
            </div>
          </div>
        </div>
      </form>

      {/* Organizations List: Payment Requests, Packages & Manual Service Lock/Unlock */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black text-[#1e1b4b]">
            Organizations Feature Access &amp; Billing ({filteredOrgs.length})
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-purple-700/60 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={orgSearch}
              onChange={(e) => setOrgSearch(e.target.value)}
              placeholder="Search organization..."
              className="w-full rounded-xl border border-purple-200 bg-white/90 pl-9 pr-3 py-2 text-xs font-semibold text-[#1e1b4b] outline-none focus:ring-2 focus:ring-purple-500/30"
            />
          </div>
        </div>
        {filteredOrgs.map((org) => {
          const pendingCount = (org.webhookEvents || []).filter((e) => e.status === 'PENDING').length;
          return (
            <div
              key={org.id}
              className="crystal-glass-box rounded-2xl border border-white/85 overflow-hidden"
            >
              <div
                onClick={() => setExpandedOrg(expandedOrg === org.id ? null : org.id)}
                className="p-5 flex flex-wrap items-center justify-between gap-4 cursor-pointer hover:bg-white/40 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-gradient-to-br from-purple-700 to-violet-700 text-white rounded-xl flex items-center justify-center font-black text-lg">
                    {org.name.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-black text-[#1e1b4b] text-lg">{org.name}</h3>
                    <p className="text-xs font-semibold text-purple-950/70">
                      Balance: {org.organizationBalance?.remainingMinutes || 0} Minutes •{' '}
                      {org.entitlements.strictLock
                        ? `Strict Package Lock (${org.entitlements.unlockedModules.length}/${modulesCatalog.length} Open)`
                        : 'Full Sandbox Open'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {pendingCount > 0 && (
                    <span className="px-3 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-800 border border-amber-300">
                      {pendingCount} Pending Request
                    </span>
                  )}
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-black ${
                      (org.organizationBalance?.remainingMinutes || 0) > 0
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {(org.organizationBalance?.remainingMinutes || 0) > 0
                      ? 'Active Balance'
                      : 'Zero Balance'}
                  </span>
                  {expandedOrg === org.id ? (
                    <ChevronUp className="h-5 w-5 text-purple-800" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-purple-800" />
                  )}
                </div>
              </div>

              {expandedOrg === org.id && (
                <div className="border-t border-purple-900/10 p-6 bg-white/45">
                  <BillingDetailPanel org={org} packages={packages} modulesCatalog={modulesCatalog} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BillingDetailPanel({
  org,
  packages,
  modulesCatalog,
}: {
  org: AdminOrgItem;
  packages: AdminPackageItem[];
  modulesCatalog: NexusModuleDef[];
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [assigningPkg, setAssigningPkg] = useState(false);
  const [unlockBusy, setUnlockBusy] = useState<string | null>(null);
  const [selectedPkgId, setSelectedPkgId] = useState<string>(packages?.[0]?.id || '');
  const [addMinutes, setAddMinutes] = useState<number | ''>('');

  const RATE_PER_MINUTE = 5;
  const calculatedCost = addMinutes ? Number(addMinutes) * RATE_PER_MINUTE : 0;

  const handleToggleStrictLock = async () => {
    setUnlockBusy('strict');
    await fetch('/api/admin/billing/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'SET_STRICT_LOCK',
        organizationId: org.id,
        strictLock: !org.entitlements.strictLock,
      }),
    });
    setUnlockBusy(null);
    router.refresh();
  };

  const handleToggleModule = async (slug: NexusModuleSlug, currentlyOpen: boolean) => {
    setUnlockBusy(slug);
    await fetch('/api/admin/billing/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'TOGGLE_MODULE',
        organizationId: org.id,
        moduleSlug: slug,
        unlock: !currentlyOpen,
      }),
    });
    setUnlockBusy(null);
    router.refresh();
  };

  const handleApproveRequest = async (eventId: string) => {
    setUnlockBusy(eventId);
    const res = await fetch('/api/admin/billing/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'APPROVE_REQUEST',
        organizationId: org.id,
        webhookEventId: eventId,
      }),
    });
    setUnlockBusy(null);
    if (res.ok) {
      alert('Payment/Plan request approved & purchased modules unlocked!');
      router.refresh();
    } else {
      alert('Could not approve request.');
    }
  };

  const handleAddBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addMinutes || addMinutes <= 0) return;

    setLoading(true);
    const res = await fetch(`/api/admin/organizations/${org.id}/adjust-balance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adjustment: Number(addMinutes),
        reason: `Manually added ${addMinutes} mins (Rs. ${calculatedCost}) via Billing Panel.`,
      }),
    });

    if (res.ok) {
      alert('Balance added successfully!');
      setAddMinutes('');
      router.refresh();
    } else {
      alert('Failed to add balance.');
    }
    setLoading(false);
  };

  const handleAssignPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPkgId) return;
    setAssigningPkg(true);
    const res = await fetch('/api/admin/packages/assign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationId: org.id, packageId: selectedPkgId }),
    });
    if (res.ok) {
      alert('Package assigned and minute balance updated!');
      router.refresh();
    } else {
      alert('Failed to assign package.');
    }
    setAssigningPkg(false);
  };

  const totalSpentMinutes =
    org.billingTransactions
      ?.filter((t) => t.type === 'DEDUCTION')
      ?.reduce((sum, t) => sum + Math.abs(t.minutes), 0) || 0;
  const totalSpentMoney = totalSpentMinutes * RATE_PER_MINUTE;
  const currentMinutes = org.organizationBalance?.remainingMinutes || 0;
  const currentMoneyValue = currentMinutes * RATE_PER_MINUTE;

  return (
    <div className="space-y-6">
      {/* Manual Service / Package Lock & Unlock Matrix */}
      <div className="rounded-2xl bg-white/85 border border-purple-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="font-black text-sm text-[#1e1b4b] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-purple-700" />
              Service Access &amp; Manual Unlock Controls
            </h4>
            <p className="text-[11px] font-medium text-purple-950/70">
              When Strict Lock Mode is ON, only paid or Super-Admin unlocked services open inside this organization&apos;s workspace.
            </p>
          </div>
          <button
            type="button"
            disabled={unlockBusy === 'strict'}
            onClick={handleToggleStrictLock}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 border ${
              org.entitlements.strictLock
                ? 'bg-purple-700 text-white border-purple-700'
                : 'bg-white text-purple-900 border-purple-300'
            }`}
          >
            {org.entitlements.strictLock ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            {org.entitlements.strictLock ? 'Strict Package Lock: ON' : 'Strict Package Lock: OFF (All Open)'}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {modulesCatalog.map((mod) => {
            const isOpen = !org.entitlements.strictLock || org.entitlements.unlockedModules.includes(mod.slug);
            return (
              <button
                key={mod.slug}
                type="button"
                disabled={unlockBusy === mod.slug}
                onClick={() => handleToggleModule(mod.slug, isOpen)}
                className={`px-3 py-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                  isOpen
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                <span className="text-xs font-bold truncate">{mod.label}</span>
                <span className="text-[10px] font-black shrink-0">
                  {unlockBusy === mod.slug ? '...' : isOpen ? 'OPEN' : 'LOCKED'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Left: Overview, Payment/Plan Requests & Transactions */}
        <div className="space-y-5">
          {(org.webhookEvents || []).length > 0 && (
            <div className="space-y-2.5">
              <h5 className="font-black text-xs uppercase tracking-wider text-purple-900">
                Payment &amp; Upgrade Requests (Fonepay / PayPal / Plan)
              </h5>
              {(org.webhookEvents || []).map((ev) => {
                const pl = (ev.payload as Record<string, unknown>) || {};
                const mods = Array.isArray(pl.selectedModules) ? (pl.selectedModules as string[]) : [];
                return (
                  <div
                    key={ev.id}
                    className="rounded-xl bg-white border border-purple-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-[#1e1b4b]">
                          {String(pl.planName || ev.eventType)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            ev.status === 'SUCCESS'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {ev.status}
                        </span>
                      </div>
                      <div className="text-[11px] font-semibold text-purple-950/70">
                        {String(pl.amountLabel || pl.priceLabel || '')}{' '}
                        {pl.referenceId ? `• Ref: ${String(pl.referenceId)}` : ''}
                      </div>
                      {mods.length > 0 && (
                        <div className="text-[10px] font-bold text-purple-700">
                          Services: {mods.join(', ')}
                        </div>
                      )}
                    </div>

                    {ev.status !== 'SUCCESS' && (
                      <Button
                        type="button"
                        disabled={unlockBusy === ev.id}
                        onClick={() => handleApproveRequest(ev.id)}
                        className="bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black px-3.5 py-2 rounded-xl shrink-0"
                      >
                        {unlockBusy === ev.id ? 'Approving...' : 'Approve & Unlock'}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white p-4 rounded-xl border shadow-sm">
              <p className="text-xs font-bold text-gray-500 flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-blue-500" /> Total Spent
              </p>
              <p className="text-2xl font-black mt-1 text-gray-900">Rs. {totalSpentMoney}</p>
              <p className="text-xs text-gray-400 mt-1">{totalSpentMinutes} Minutes used</p>
            </div>
            <div className="bg-white p-4 rounded-xl border shadow-sm">
              <p className="text-xs font-bold text-gray-500 flex items-center gap-1.5">
                <Coins className="h-4 w-4 text-green-500" /> Current Value
              </p>
              <p className="text-2xl font-black mt-1 text-gray-900">Rs. {currentMoneyValue}</p>
              <p className="text-xs text-gray-400 mt-1">{currentMinutes} Minutes left</p>
            </div>
          </div>

          <div>
            <h5 className="font-semibold text-xs uppercase tracking-wider text-gray-600 mb-2">
              Recent Transactions
            </h5>
            <div className="bg-white border rounded-xl max-h-48 overflow-y-auto">
              {!org.billingTransactions || org.billingTransactions.length === 0 ? (
                <p className="p-4 text-xs text-gray-500">No transactions yet.</p>
              ) : (
                <ul className="divide-y text-xs">
                  {org.billingTransactions.slice(0, 5).map((t) => (
                    <li key={t.id} className="p-3 flex justify-between gap-2">
                      <span>
                        <span
                          className={`font-bold ${
                            t.type === 'ADDITION' ? 'text-green-600' : 'text-red-600'
                          }`}
                        >
                          {t.type === 'ADDITION' ? '+' : '-'}
                          {Math.abs(t.minutes)} mins
                        </span>
                        <span className="text-gray-400 ml-2">
                          {new Date(t.createdAt).toLocaleDateString()}
                        </span>
                      </span>
                      <span className="text-gray-700 bg-gray-100 px-2 py-0.5 rounded truncate max-w-[200px]">
                        {t.description || t.type}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* Right: Assign Package & Manual Top-up */}
        <div className="space-y-5 self-start">
          {packages.length > 0 && (
            <div className="bg-white border rounded-2xl shadow-sm p-5">
              <h4 className="font-bold text-sm text-gray-800 border-b pb-2 mb-4 flex items-center gap-2">
                <PlusCircle className="h-4 w-4 text-purple-600" /> Assign Provisioned Package
              </h4>
              <form onSubmit={handleAssignPackage} className="space-y-3">
                <select
                  value={selectedPkgId}
                  onChange={(e) => setSelectedPkgId(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs font-semibold outline-none focus:border-purple-600"
                >
                  {packages.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.name} — {pkg.minutes.toLocaleString()} min (Rs.{' '}
                      {pkg.calculatedPrice.toLocaleString()})
                    </option>
                  ))}
                </select>
                <Button
                  type="submit"
                  disabled={assigningPkg || !selectedPkgId}
                  className="w-full bg-purple-700 text-white text-xs font-bold hover:bg-purple-800"
                >
                  {assigningPkg ? 'Assigning...' : 'Assign Package & Credit Minutes'}
                </Button>
              </form>
            </div>
          )}

          <div className="bg-white border rounded-2xl shadow-sm p-5">
            <h4 className="font-bold text-sm text-gray-800 border-b pb-2 mb-4 flex items-center gap-2">
              <PlusCircle className="h-4 w-4 text-indigo-600" /> Manual Voice Minute Top-up
            </h4>

            <form onSubmit={handleAddBalance} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-700">Add Minutes</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Clock className="h-4 w-4 text-gray-400" />
                  </div>
                  <input
                    type="number"
                    min="1"
                    required
                    value={addMinutes}
                    onChange={(e) => setAddMinutes(e.target.value ? Number(e.target.value) : '')}
                    className="w-full border border-gray-300 rounded-lg pl-9 pr-4 py-2 text-sm outline-none focus:border-indigo-500"
                    placeholder="e.g. 500"
                  />
                </div>
              </div>

              <div className="bg-indigo-50 border border-indigo-100 p-3 rounded-lg flex justify-between items-center text-xs">
                <span className="font-medium text-indigo-800">Estimated Cost:</span>
                <span className="text-lg font-black text-indigo-700">Rs. {calculatedCost}</span>
              </div>

              <Button
                type="submit"
                disabled={loading || !addMinutes}
                className="w-full bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
              >
                {loading ? 'Adding...' : 'Confirm & Add Balance'}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
