'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  CreditCard,
  Globe2,
  History,
  Lock,
  QrCode,
  Sparkles,
  Unlock,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/Button';
import type { NexusModuleDef, NexusModuleSlug } from '@/lib/billing/entitlements';

interface BillingBalance {
  remainingMinutes?: number;
}

interface PackageInfo {
  id: string;
  name: string;
  minutes: number;
  ratePerMinute: number;
  calculatedPrice: number;
}

interface PackageAssignmentInfo {
  id: string;
  purchasedMinutes: number;
  usedMinutes: number;
  remainingMinutes: number;
  packagePrice: number;
  status: string;
  package?: PackageInfo | null;
}

interface BillingTxInfo {
  id: string;
  type: string;
  minutes: number;
  balanceAfter: number;
  description: string | null;
  createdAt: string | Date;
}

interface PlanRequestState {
  planName: string;
  suite?: string;
  billingCycle?: string;
  country?: string;
  currency?: string;
  priceLabel?: string;
  status?: string;
  selectedModules?: NexusModuleSlug[];
}

interface GatewayStatus {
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
  };
}

export default function BillingClient({
  balance,
  activeAssignment,
  recentTransactions,
}: {
  balance: BillingBalance | null;
  activeAssignment: PackageAssignmentInfo | null;
  recentTransactions: BillingTxInfo[];
}) {
  const [showTopUp, setShowTopUp] = useState(false);

  const [currency, setCurrency] = useState<'NPR' | 'USD'>('NPR');
  const [planRequest, setPlanRequest] = useState<PlanRequestState | null>(null);
  const [availablePackages, setAvailablePackages] = useState<PackageInfo[]>([]);
  const [modulesCatalog, setModulesCatalog] = useState<NexusModuleDef[]>([]);
  const [entitlements, setEntitlements] = useState<{
    strictLock: boolean;
    unlockedModules: NexusModuleSlug[];
  }>({ strictLock: false, unlockedModules: [] });
  const [gateways, setGateways] = useState<GatewayStatus | null>(null);
  const [commerceMinutes, setCommerceMinutes] = useState<number>(0);
  const [ratePerMinute, setRatePerMinute] = useState<number>(8);

  const [selectedModules, setSelectedModules] = useState<NexusModuleSlug[]>(['ai_pbx']);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Gateway Modals
  const [fonepayModal, setFonepayModal] = useState<{
    prn: string;
    totalNpr: number;
    merchantCode: string;
    merchantName: string;
    bankDetails: string;
    autoVerifySandbox: boolean;
    qrDataString: string;
  } | null>(null);
  const [fonepayRef, setFonepayRef] = useState('');

  const [paypalDirectModal, setPaypalDirectModal] = useState<{
    paypalEmailOrLink: string;
    totalUsd: number;
  } | null>(null);
  const [paypalRef, setPaypalRef] = useState('');

  const refreshState = async () => {
    const [planRes, gwRes] = await Promise.all([
      fetch('/api/org/billing/plan-request').then((r) => r.json()),
      fetch('/api/org/payments/checkout').then((r) => r.json()),
    ]);
    if (planRes.planRequest) setPlanRequest(planRes.planRequest);
    if (planRes.packages) setAvailablePackages(planRes.packages);
    if (planRes.modulesCatalog) setModulesCatalog(planRes.modulesCatalog);
    if (planRes.entitlements) setEntitlements(planRes.entitlements);
    if (planRes.org?.commerceMinutes !== undefined) setCommerceMinutes(planRes.org.commerceMinutes);
    if (planRes.ratePerMinute) setRatePerMinute(Number(planRes.ratePerMinute));
    if (gwRes.paypal) setGateways(gwRes);
  };

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const unlockParam = params.get('unlock') as NexusModuleSlug | null;

    const loadAll = () => {
      Promise.all([
        fetch('/api/org/billing/plan-request').then((r) => r.json()),
        fetch('/api/org/payments/checkout').then((r) => r.json()),
      ])
        .then(([planRes, gwRes]) => {
          if (!active) return;
          if (planRes.planRequest) setPlanRequest(planRes.planRequest);
          if (planRes.packages) setAvailablePackages(planRes.packages);
          if (planRes.modulesCatalog) setModulesCatalog(planRes.modulesCatalog);
          if (planRes.entitlements) setEntitlements(planRes.entitlements);
          if (planRes.org?.commerceMinutes !== undefined) setCommerceMinutes(planRes.org.commerceMinutes);
          if (planRes.ratePerMinute) setRatePerMinute(Number(planRes.ratePerMinute));
          if (gwRes.paypal) setGateways(gwRes);
          if (unlockParam) setSelectedModules([unlockParam]);
        })
        .catch(() => {});
    };

    const ppStatus = params.get('paypalStatus');
    const token = params.get('token');
    if (ppStatus === 'success' && token) {
      const modsParam = (params.get('modules') || 'ai_pbx').split(',') as NexusModuleSlug[];
      const planParam = params.get('plan') || 'PayPal Service Unlock';
      const usdParam = Number(params.get('usd') || 25);
      const minsParam = Number(params.get('mins') || 500);
      fetch('/api/org/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PAYPAL_CAPTURE_ORDER',
          orderId: token,
          modules: modsParam,
          planName: planParam,
          amountUsd: usdParam,
          creditsMinutes: minsParam,
        }),
      })
        .then((r) => r.json())
        .then((res) => {
          if (!active) return;
          if (res.autoUnlocked) {
            setToast('PayPal payment captured! Purchased service(s) unlocked automatically.');
          } else {
            setToast(res.error || 'PayPal verification check completed.');
          }
          loadAll();
        })
        .catch(() => {});
    } else {
      loadAll();
    }

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!fonepayModal && !paypalDirectModal && !showTopUp) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFonepayModal(null);
        setPaypalDirectModal(null);
        setShowTopUp(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fonepayModal, paypalDirectModal, showTopUp]);

  const remainingMinutes = balance?.remainingMinutes ?? activeAssignment?.remainingMinutes ?? 0;
  const progressPercent =
    activeAssignment && activeAssignment.purchasedMinutes > 0
      ? Math.round((activeAssignment.usedMinutes / activeAssignment.purchasedMinutes) * 100)
      : 0;

  const toggleModuleSelect = (slug: NexusModuleSlug) => {
    setSelectedModules((prev) =>
      prev.includes(slug) ? (prev.length > 1 ? prev.filter((s) => s !== slug) : prev) : [...prev, slug]
    );
  };

  const selectedUsd = selectedModules.reduce(
    (sum, slug) => sum + (modulesCatalog.find((m) => m.slug === slug)?.usdMonthly || 25),
    0
  );
  const selectedNpr = selectedModules.reduce(
    (sum, slug) => sum + (modulesCatalog.find((m) => m.slug === slug)?.nprMonthly || 3500),
    0
  );
  const selectedCredits = selectedModules.length * 500;
  const selectedNames = selectedModules
    .map((slug) => modulesCatalog.find((m) => m.slug === slug)?.label || slug)
    .join(' + ');

  const handlePayWithPayPal = async () => {
    setBusyAction('paypal');
    setToast(null);
    try {
      const res = await fetch('/api/org/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PAYPAL_CREATE_ORDER',
          modules: selectedModules,
          planName: selectedNames,
          amountUsd: selectedUsd,
          creditsMinutes: selectedCredits,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || 'PayPal gateway not available yet.');
        return;
      }
      if (data.mode === 'API_ORDER' && data.approvalUrl) {
        window.location.href = data.approvalUrl;
        return;
      }
      setPaypalDirectModal({
        paypalEmailOrLink: data.paypalEmailOrLink || 'Contact Admin for PayPal',
        totalUsd: data.totalUsd || selectedUsd,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitPayPalManualRef = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paypalRef.trim()) return;
    setBusyAction('paypal-ref');
    const res = await fetch('/api/org/payments/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'PAYPAL_MANUAL_REF',
        modules: selectedModules,
        planName: selectedNames,
        amountUsd: selectedUsd,
        creditsMinutes: selectedCredits,
        transactionRef: paypalRef.trim(),
      }),
    });
    const out = await res.json();
    setBusyAction(null);
    setPaypalDirectModal(null);
    setPaypalRef('');
    if (out.success) {
      setToast('PayPal transaction reference submitted to Super Admin for verification & unlock.');
      refreshState();
    } else {
      setToast(out.error || 'Could not submit PayPal reference.');
    }
  };

  const handleInitiateFonepay = async () => {
    setBusyAction('fonepay');
    setToast(null);
    try {
      const res = await fetch('/api/org/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'FONEPAY_INITIATE',
          modules: selectedModules,
          planName: selectedNames,
          amountNpr: selectedNpr,
          creditsMinutes: selectedCredits,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || 'Fonepay gateway not enabled yet.');
        return;
      }
      setFonepayModal(data);
      setFonepayRef(data.autoVerifySandbox ? data.prn : '');
    } finally {
      setBusyAction(null);
    }
  };

  const handleVerifyFonepay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fonepayModal) return;
    setBusyAction('fonepay-verify');
    const res = await fetch('/api/org/payments/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'FONEPAY_VERIFY',
        modules: selectedModules,
        planName: selectedNames,
        amountNpr: fonepayModal.totalNpr,
        creditsMinutes: selectedCredits,
        prn: fonepayModal.prn,
        transactionRef: fonepayRef.trim() || fonepayModal.prn,
      }),
    });
    const out = await res.json();
    setBusyAction(null);
    setFonepayModal(null);
    setFonepayRef('');
    if (out.autoUnlocked) {
      setToast(`Fonepay verified! Unlocked: ${selectedNames} (+${selectedCredits} Voice Mins) automatically.`);
      refreshState();
    } else if (out.pendingApproval) {
      setToast('Fonepay payment reference submitted! Super Admin will verify and unlock your selected services.');
      refreshState();
    } else {
      setToast(out.error || 'Fonepay verification failed.');
    }
  };

  const handleRequestManualUnlock = async () => {
    setBusyAction('manual-req');
    setToast(null);
    try {
      const res = await fetch('/api/org/billing/plan-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planName: selectedNames,
          suite: 'Custom Service Selection',
          billingCycle: 'monthly',
          country: currency === 'NPR' ? 'NP' : 'US',
          currency,
          priceLabel: currency === 'NPR' ? `रू ${selectedNpr.toLocaleString()}/mo` : `$${selectedUsd}/mo`,
          creditsMinutes: selectedCredits,
          selectedModules,
        }),
      });
      const out = await res.json();
      if (out.success) {
        setPlanRequest(out.planRequest);
        setToast(`Request sent to Super Admin for: ${selectedNames}. Super Admin will review and unlock these services.`);
      } else {
        setToast(out.error || 'Could not submit request to Super Admin.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6 pb-8 text-[#1e1b4b] dark:text-slate-200">
      {/* Header */}
      <div className="crystal-glass-box rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-700/12 border border-purple-500/25 text-xs font-extrabold uppercase tracking-wider text-purple-900 dark:text-purple-200 mb-2">
            <Wallet className="w-3.5 h-3.5" />
            Subscription &amp; Service Unlocks
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b] dark:text-white">
            Billing &amp; Super Admin Unlocks
          </h1>
          <p className="text-xs sm:text-sm font-medium text-purple-950/70 dark:text-purple-200/75 mt-1">
            Calls and messages are billed at <strong>Rs {ratePerMinute}/min</strong>. Select the services your team needs and send an unlock request to Super Admin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/pricing"
            className="px-4 py-2.5 rounded-2xl crystal-glass-box text-xs font-black text-purple-900 dark:text-white"
          >
            Compare Full Pricing ↗
          </Link>
          <Button
            onClick={() => setShowTopUp(true)}
            className="bg-gradient-to-r from-purple-700 to-violet-700 text-white font-black rounded-2xl py-2.5 px-5 flex items-center gap-2 shadow-lg"
          >
            <CreditCard className="w-4 h-4" /> Top Up Credits
          </Button>
        </div>
      </div>

      {toast && (
        <div className="crystal-glass-box rounded-2xl px-4 py-3 text-xs font-extrabold text-purple-900 flex items-center gap-2 border border-purple-500/30">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Balance + Active Plan Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="crystal-glass-box rounded-3xl p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-purple-950/65">
              Available Voice &amp; Message Balance
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-purple-700/10 border border-purple-400/25 text-[10px] font-black text-purple-800">
              Rs {ratePerMinute}/min
            </span>
          </div>
          <div className="text-4xl font-black text-[#1e1b4b]">
            {remainingMinutes.toLocaleString()} <span className="text-lg font-bold text-purple-700">min</span>
          </div>
          <div className="text-[11px] font-bold text-purple-900/75">
            Voice Value: Rs {(remainingMinutes * ratePerMinute).toLocaleString()} (@ Rs {ratePerMinute}/min)
          </div>
          <div className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Messaging Balance: {commerceMinutes.toLocaleString()} min (Rs {(commerceMinutes * ratePerMinute).toLocaleString()})
            </span>
          </div>
        </div>

        <div className="lg:col-span-2 crystal-glass-box rounded-3xl p-6 space-y-4">
          <div className="flex flex-wrap justify-between items-start gap-3">
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-purple-950/65">
                Active Entitlement &amp; Package Status
              </div>
              <div className="text-2xl font-black text-[#1e1b4b] mt-0.5">
                {activeAssignment?.package?.name || 'Provisioned Workspace'}
              </div>
              {planRequest && (
                <div className="mt-1.5 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-700/12 border border-purple-500/30 text-[11px] font-black text-purple-900">
                  Latest Request: {planRequest.planName} • {planRequest.status || 'PENDING'}
                </div>
              )}
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-black ${
                entitlements.strictLock
                  ? 'bg-purple-100 text-purple-900 border border-purple-300'
                  : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
              }`}
            >
              {entitlements.strictLock
                ? `${entitlements.unlockedModules.length} Unlocked Service(s)`
                : 'Full Workspace Open'}
            </span>
          </div>

          <div>
            <div className="flex justify-between text-xs font-bold text-purple-950/70 mb-1.5">
              <span>{activeAssignment?.usedMinutes?.toLocaleString() || '0'} min used</span>
              <span>{activeAssignment?.purchasedMinutes?.toLocaleString() || remainingMinutes.toLocaleString()} total min</span>
            </div>
            <div className="h-2.5 w-full bg-purple-950/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-purple-700 to-violet-500 rounded-full"
                style={{ width: `${Math.min(progressPercent, 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Modular Service Picker + Fonepay (Nepal) & PayPal (International) Checkout */}
      <div className="crystal-glass-box rounded-3xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-purple-900/10 pb-4">
          <div>
            <h2 className="text-lg font-black text-[#1e1b4b] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-purple-700" />
              Select Services / Packages to Unlock
            </h2>
            <p className="text-xs font-medium text-purple-950/70 mt-0.5">
              Only purchased or Super-Admin enabled services open inside your workspace.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-black">
            <button
              type="button"
              onClick={() => setCurrency('NPR')}
              className={`px-3 py-1.5 rounded-xl border ${
                currency === 'NPR'
                  ? 'bg-purple-700 text-white border-purple-700'
                  : 'bg-white text-purple-900 border-purple-200'
              }`}
            >
              🇳🇵 Nepal (Fonepay रू NPR)
            </button>
            <button
              type="button"
              onClick={() => setCurrency('USD')}
              className={`px-3 py-1.5 rounded-xl border ${
                currency === 'USD'
                  ? 'bg-purple-700 text-white border-purple-700'
                  : 'bg-white text-purple-900 border-purple-200'
              }`}
            >
              🌍 Outside Nepal (PayPal $ USD)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {modulesCatalog.map((mod) => {
            const isSelected = selectedModules.includes(mod.slug);
            const alreadyOpen =
              !entitlements.strictLock || entitlements.unlockedModules.includes(mod.slug);
            return (
              <button
                key={mod.slug}
                type="button"
                onClick={() => toggleModuleSelect(mod.slug)}
                className={`text-left rounded-2xl p-4 border transition-all flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'bg-white/95 border-2 border-purple-600 shadow-md'
                    : 'bg-white/75 border-white/95 hover:border-purple-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-black text-[#1e1b4b]">{mod.label}</span>
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                      isSelected
                        ? 'bg-purple-700 border-purple-700 text-white'
                        : 'bg-white border-purple-300 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-purple-900/10">
                  <span className="text-sm font-black text-purple-900">
                    {currency === 'NPR'
                      ? `रू ${mod.nprMonthly.toLocaleString()}`
                      : `$${mod.usdMonthly}`}
                    <span className="text-[10px] font-semibold">/mo</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black inline-flex items-center gap-1 ${
                      alreadyOpen
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {alreadyOpen ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    {alreadyOpen ? 'Open' : 'Locked'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Checkout Action Bar */}
        <div className="rounded-2xl bg-white/85 border border-purple-200 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-purple-900/10 pb-3.5">
            <div>
              <div className="text-[11px] font-black uppercase tracking-wider text-purple-800">
                Selected Package Summary
              </div>
              <div className="text-sm font-bold text-[#1e1b4b] mt-0.5">
                {selectedModules.length} Service{selectedModules.length > 1 ? 's' : ''} + {selectedCredits.toLocaleString()} Voice Minutes Included
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-2xl font-black text-[#1e1b4b]">
                {currency === 'NPR'
                  ? `रू ${selectedNpr.toLocaleString()} NPR`
                  : `$${selectedUsd.toLocaleString()} USD`}
              </div>
              <div className="text-[11px] font-bold text-purple-800">Instant Activation Total</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled
              title="Online Fonepay payments are disabled until live setup. Send a request to Super Admin instead."
              className="px-4 py-2.5 rounded-2xl bg-rose-100/80 border border-rose-200 text-rose-800/70 text-xs font-black inline-flex items-center gap-2 cursor-not-allowed opacity-75"
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span>Pay via Fonepay (Coming Soon)</span>
            </button>

            <button
              type="button"
              disabled
              title="Online PayPal payments are disabled until live setup. Send a request to Super Admin instead."
              className="px-4 py-2.5 rounded-2xl bg-sky-100/80 border border-sky-200 text-sky-900/70 text-xs font-black inline-flex items-center gap-2 cursor-not-allowed opacity-75"
            >
              <Globe2 className="w-4 h-4 shrink-0" />
              <span>Pay via PayPal (Coming Soon)</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleRequestManualUnlock}
              className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 hover:opacity-95 text-white text-xs font-black inline-flex items-center gap-2 shadow-md disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{busyAction === 'manual-req' ? 'Sending...' : 'Request Unlock from Super Admin'}</span>
            </button>
          </div>
        </div>

        {availablePackages.length > 0 && (
          <div className="text-xs text-purple-950/75 font-semibold">
            Provisioned Admin Packages available:{' '}
            {availablePackages.map((p) => `${p.name} (Rs. ${p.calculatedPrice.toLocaleString()})`).join(' • ')}
          </div>
        )}
      </div>

      {/* Recent Transactions Ledger */}
      <div className="crystal-glass-box rounded-3xl overflow-hidden">
        <div className="p-5 border-b border-purple-900/10 flex justify-between items-center bg-white/45">
          <h3 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
            <History className="w-4 h-4 text-purple-700" /> Recent Voice Minute &amp; Payment Ledger
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-[10px] uppercase bg-white/60 text-purple-950/65 border-b border-purple-900/10">
              <tr>
                <th className="px-6 py-3.5 font-extrabold">Date &amp; Time</th>
                <th className="px-6 py-3.5 font-extrabold">Description</th>
                <th className="px-6 py-3.5 font-extrabold">Type</th>
                <th className="px-6 py-3.5 font-extrabold text-right">Minutes</th>
                <th className="px-6 py-3.5 font-extrabold text-right">Balance After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-900/10">
              {recentTransactions && recentTransactions.length > 0 ? (
                recentTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-white/40 transition-colors">
                    <td className="px-6 py-3.5 text-xs text-purple-950/70">
                      {new Date(tx.createdAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-3.5 text-xs font-bold text-[#1e1b4b]">
                      {tx.description || 'Voice Usage Update'}
                    </td>
                    <td className="px-6 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-black uppercase rounded-full px-2.5 py-0.5 ${
                          tx.type === 'DEDUCTION'
                            ? 'bg-rose-500/15 text-rose-700'
                            : 'bg-emerald-500/15 text-emerald-700'
                        }`}
                      >
                        {tx.type === 'DEDUCTION' ? (
                          <ArrowDownRight className="w-3 h-3" />
                        ) : (
                          <ArrowUpRight className="w-3 h-3" />
                        )}
                        {tx.type}
                      </span>
                    </td>
                    <td
                      className={`px-6 py-3.5 text-right text-xs font-black ${
                        tx.type === 'DEDUCTION' ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {tx.type === 'DEDUCTION' ? '-' : '+'}
                      {Math.abs(tx.minutes)} min
                    </td>
                    <td className="px-6 py-3.5 text-right text-xs font-bold text-purple-900">
                      {tx.balanceAfter.toLocaleString()} min
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-xs font-semibold text-purple-950/60">
                    No minute transactions logged yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fonepay Nepal QR Modal */}
      {fonepayModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140e36]/60 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFonepayModal(null);
          }}
        >
          <form
            onSubmit={handleVerifyFonepay}
            className="crystal-glass-box rounded-3xl w-full max-w-md overflow-hidden shadow-2xl border border-white bg-white"
          >
            <div className="p-5 border-b border-purple-900/10 flex justify-between items-center bg-rose-50">
              <h3 className="text-base font-black text-rose-900 flex items-center gap-2">
                <QrCode className="w-5 h-5 text-rose-600" /> Fonepay Payment (Nepal NPR)
              </h3>
              <button type="button" aria-label="Close Fonepay modal" onClick={() => setFonepayModal(null)}>
                <X className="w-5 h-5 text-rose-900" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1.5 text-center">
                <div className="font-black text-sm text-[#1e1b4b]">{fonepayModal.merchantName}</div>
                <div className="text-2xl font-black text-rose-700">
                  रू {fonepayModal.totalNpr.toLocaleString()} NPR
                </div>
                <div className="text-[11px] font-bold text-slate-600">
                  PRN: {fonepayModal.prn} • PID: {fonepayModal.merchantCode || 'NEXUS'}
                </div>
                {fonepayModal.bankDetails && (
                  <div className="pt-2 border-t border-slate-200 text-[11px] font-semibold text-slate-700">
                    {fonepayModal.bankDetails}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-black text-[#1e1b4b] mb-1">
                  Fonepay Trace / Transaction Reference ID
                </label>
                <input
                  type="text"
                  required
                  value={fonepayRef}
                  onChange={(e) => setFonepayRef(e.target.value)}
                  placeholder="Enter Fonepay Ref / Trace ID after scan"
                  className="w-full rounded-xl border border-purple-300 px-3.5 py-2.5 font-semibold outline-none focus:border-purple-700"
                />
                <p className="text-[11px] text-purple-950/65 mt-1">
                  {fonepayModal.autoVerifySandbox
                    ? 'Sandbox Auto-Unlock is ON: submitting unlocks selected services automatically.'
                    : 'Submitted reference goes to Super Admin for verification & service unlock.'}
                </p>
              </div>
            </div>
            <div className="p-5 border-t bg-slate-50 flex gap-3">
              <Button
                type="button"
                onClick={() => setFonepayModal(null)}
                className="flex-1 bg-white border border-slate-300 text-slate-700 font-bold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={busyAction === 'fonepay-verify'}
                className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-black"
              >
                {busyAction === 'fonepay-verify' ? 'Verifying...' : 'Confirm Fonepay Payment'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* PayPal Direct Account Reference Modal */}
      {paypalDirectModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140e36]/60 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPaypalDirectModal(null);
          }}
        >
          <form
            onSubmit={handleSubmitPayPalManualRef}
            className="crystal-glass-box rounded-3xl w-full max-w-md overflow-hidden shadow-2xl border border-white bg-white"
          >
            <div className="p-5 border-b flex justify-between items-center bg-sky-50">
              <h3 className="text-base font-black text-sky-900 flex items-center gap-2">
                <Globe2 className="w-5 h-5 text-sky-700" /> PayPal International Payment
              </h3>
              <button type="button" aria-label="Close PayPal modal" onClick={() => setPaypalDirectModal(null)}>
                <X className="w-5 h-5 text-sky-900" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="rounded-2xl bg-slate-50 border p-4 space-y-1 text-center">
                <div className="font-bold text-slate-600">Send PayPal Payment To:</div>
                <div className="text-sm font-black text-[#0070ba] break-all">
                  {paypalDirectModal.paypalEmailOrLink}
                </div>
                <div className="text-2xl font-black text-[#1e1b4b] pt-1">
                  ${paypalDirectModal.totalUsd.toFixed(2)} USD
                </div>
              </div>
              <div>
                <label className="block font-black text-[#1e1b4b] mb-1">PayPal Transaction ID</label>
                <input
                  type="text"
                  required
                  value={paypalRef}
                  onChange={(e) => setPaypalRef(e.target.value)}
                  placeholder="Enter your PayPal Transaction ID"
                  className="w-full rounded-xl border border-purple-300 px-3.5 py-2.5 font-semibold outline-none"
                />
              </div>
            </div>
            <div className="p-5 border-t bg-slate-50 flex gap-3">
              <Button
                type="button"
                onClick={() => setPaypalDirectModal(null)}
                className="flex-1 bg-white border border-slate-300 text-slate-700 font-bold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={busyAction === 'paypal-ref'}
                className="flex-1 bg-[#0070ba] text-white font-black"
              >
                {busyAction === 'paypal-ref' ? 'Submitting...' : 'Submit Transaction ID'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Top Up Not Available Modal (matching HeaderCreditBar) */}
      {showTopUp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-purple-950/35 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowTopUp(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="billing-top-up-unavailable-title"
            className="glass-frosted-card rounded-3xl w-full max-w-md overflow-hidden"
          >
            <div className="p-6 border-b border-purple-900/10 dark:border-white/10 flex justify-between items-center bg-white/35 dark:bg-slate-800/30">
              <h3 id="billing-top-up-unavailable-title" className="text-lg font-bold text-[#1e1b4b] dark:text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-purple-700 dark:text-purple-400" /> Top Up Not Available
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowTopUp(false)}
                className="text-purple-900/60 hover:text-purple-950 dark:text-slate-400 dark:hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              <p className="text-sm leading-relaxed text-purple-950/75 dark:text-slate-300">
                Credit top-ups are currently unavailable. No credits will be added. Please contact support for assistance.
              </p>
              <button
                type="button"
                onClick={() => setShowTopUp(false)}
                className="w-full py-3 rounded-xl bg-purple-700 hover:bg-purple-600 text-white font-bold text-sm transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
