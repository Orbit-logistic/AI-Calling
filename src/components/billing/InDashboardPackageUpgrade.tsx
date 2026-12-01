'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  CreditCard,
  Globe2,
  Lock,
  QrCode,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/components/Button';
import { SocialChannelIconsRow } from '@/components/public/SocialChannelIcons';
import type { NexusModuleSlug } from '@/lib/billing/entitlements';

interface TierPackage {
  name: string;
  subtitle: string;
  usdMonthly: number | null;
  minutesIncluded: number;
  popular?: boolean;
  bullets: string[];
  hasSocialIcons?: boolean;
}

interface CountryOpt {
  code: string;
  label: string;
  flag: string;
  currency: string;
  symbol: string;
  rate: number;
  step: number;
}

const COUNTRIES: CountryOpt[] = [
  { code: 'NP', label: 'Nepal (नेपाल)', flag: '🇳🇵', currency: 'NPR', symbol: 'रू ', rate: 135, step: 50 },
  { code: 'IN', label: 'India', flag: '🇮🇳', currency: 'INR', symbol: '₹', rate: 84, step: 50 },
  { code: 'US', label: 'United States', flag: '🇺🇸', currency: 'USD', symbol: '$', rate: 1, step: 1 },
  { code: 'GB', label: 'United Kingdom', flag: '🇬🇧', currency: 'GBP', symbol: '£', rate: 0.79, step: 1 },
  { code: 'CA', label: 'Canada', flag: '🇨🇦', currency: 'CAD', symbol: 'C$', rate: 1.38, step: 1 },
  { code: 'AU', label: 'Australia', flag: '🇦🇺', currency: 'AUD', symbol: 'A$', rate: 1.54, step: 1 },
  { code: 'AE', label: 'UAE', flag: '🇦🇪', currency: 'AED', symbol: 'AED ', rate: 3.67, step: 5 },
  { code: 'SG', label: 'Singapore', flag: '🇸🇬', currency: 'SGD', symbol: 'S$', rate: 1.34, step: 1 },
  { code: 'DE', label: 'Germany (EU)', flag: '🇩🇪', currency: 'EUR', symbol: '€', rate: 0.92, step: 1 },
  { code: 'FR', label: 'France (EU)', flag: '🇫🇷', currency: 'EUR', symbol: '€', rate: 0.92, step: 1 },
  { code: 'JP', label: 'Japan', flag: '🇯🇵', currency: 'JPY', symbol: '¥', rate: 152, step: 100 },
  { code: 'KR', label: 'South Korea', flag: '🇰🇷', currency: 'KRW', symbol: '₩', rate: 1380, step: 500 },
  { code: 'SA', label: 'Saudi Arabia', flag: '🇸🇦', currency: 'SAR', symbol: 'SAR ', rate: 3.75, step: 5 },
  { code: 'QA', label: 'Qatar', flag: '🇶🇦', currency: 'QAR', symbol: 'QAR ', rate: 3.64, step: 5 },
  { code: 'MY', label: 'Malaysia', flag: '🇲🇾', currency: 'MYR', symbol: 'RM ', rate: 4.45, step: 5 },
  { code: 'TH', label: 'Thailand', flag: '🇹🇭', currency: 'THB', symbol: '฿', rate: 34.5, step: 50 },
  { code: 'BD', label: 'Bangladesh', flag: '🇧🇩', currency: 'BDT', symbol: '৳', rate: 119, step: 50 },
  { code: 'GLOBAL', label: 'Other Countries (USD)', flag: '🌍', currency: 'USD', symbol: '$', rate: 1, step: 1 },
];

const PACKAGES_BY_MODULE: Record<NexusModuleSlug, { heading: string; subheading: string; tiers: TierPackage[] }> = {
  ai_cold_calling: {
    heading: 'Outbound Phone AI Caller & Cold Calling Packages',
    subheading: 'Automate Nepali & English batch outreach, qualify hot prospects, and live-transfer directly to office extensions.',
    tiers: [
      {
        name: 'Starter Dialer',
        subtitle: 'Small sales outreach teams',
        usdMonthly: 35,
        minutesIncluded: 500,
        bullets: ['Up to 3 Concurrent Outbound Lines', 'CSV & CRM Lead Import', 'DNC One-Click Exclusion', '500 AI Voice Minutes'],
      },
      {
        name: 'Growth Outreach AI',
        subtitle: 'Autonomous pitch & live handoff',
        usdMonthly: 500,
        minutesIncluded: 2500,
        popular: true,
        bullets: ['Up to 2,500 Automated Calls / mo', 'AI Pitch Studio + Objection Rules', 'Hot-Lead Transfer to Ext 101', 'Auto-CRM Summaries'],
      },
      {
        name: 'High-Volume Scale',
        subtitle: 'Enterprise campaign velocity',
        usdMonthly: 1250,
        minutesIncluded: 7500,
        bullets: ['Up to 7,500 Automated Calls / mo', 'Parallel Multi-Line Concurrency', 'Custom Campaign Playbooks', 'Full Transcripts & Analytics'],
      },
      {
        name: 'Enterprise Custom',
        subtitle: '10,000+ monthly calls & dedicated trunks',
        usdMonthly: null,
        minutesIncluded: 15000,
        bullets: ['10,000+ Monthly Outbound Calls', 'Dedicated SIP Channel Pool', 'Custom API & Sheet Sync', 'Priority Technical SLA'],
      },
    ],
  },
  ai_receptionist: {
    heading: 'Phone AI Business Receptionist (+ Web) Packages',
    subheading: 'Answer every inbound call on the first ring 24/7, schedule callbacks into CRM, and hand off urgent cases to staff.',
    tiers: [
      {
        name: 'Starter Desk',
        subtitle: 'Essential 24/7 front desk',
        usdMonthly: 49,
        minutesIncluded: 500,
        bullets: ['500 Inbound AI Minutes / mo', 'Bilingual Nepali & English Voice', 'Smart Extension Handoff', 'Auto-CRM Call Notes'],
      },
      {
        name: 'Standard Pro Receptionist',
        subtitle: 'Most popular front-office desk',
        usdMonthly: 175,
        minutesIncluded: 1800,
        popular: true,
        bullets: ['1,800 Voice Minutes / mo', 'Concurrent Multi-Caller Handling', 'Appointment & Callback Booking', 'Urgent Ticket Escalation'],
      },
      {
        name: 'Business Suite',
        subtitle: 'Multi-branch organization desk',
        usdMonthly: 385,
        minutesIncluded: 4500,
        bullets: ['4,500+ Voice Minutes / mo', 'Dedicated AI PBX Intent Routing', 'Multiple Office Branches', 'Full Transcript Archive'],
      },
      {
        name: 'Enterprise Reception',
        subtitle: 'Unlimited desks & custom SLA',
        usdMonthly: null,
        minutesIncluded: 10000,
        bullets: ['Custom High-Volume Minutes', 'Dedicated SIP Trunk Channels', 'Multi-Department Directory', 'Priority Engineering SLA'],
      },
    ],
  },
  website_chatbot: {
    heading: 'Website Voice AI Chatbot Packages',
    subheading: 'Interactive microphone voice + text widget sitting directly on your website with CRM lead capture.',
    tiers: [
      {
        name: 'Starter Web Bot',
        subtitle: 'For growing websites',
        usdMonthly: 49,
        minutesIncluded: 500,
        bullets: ['1 AI Website Concierge Widget', 'Voice + Text Interactive Chat', 'Knowledge Base FAQ Grounding', 'CRM Lead Capture'],
      },
      {
        name: 'Standard Web AI',
        subtitle: 'Automated lead qualification',
        usdMonthly: 175,
        minutesIncluded: 1500,
        popular: true,
        bullets: ['350+ Voice/Chat Sessions / mo', 'Nepali & English Bilingual AI', 'Guided Page Link Routing', 'Priority Webhook & CRM Sync'],
      },
      {
        name: 'Business Web Suite',
        subtitle: 'Multi-brand concierge',
        usdMonthly: 385,
        minutesIncluded: 3500,
        bullets: ['1,000+ Monthly Sessions', 'Multi-Domain Embed Support', 'Live Extension Callback Trigger', 'Custom Prompt Controls'],
      },
      {
        name: 'Custom Scale',
        subtitle: 'High-traffic enterprise portals',
        usdMonthly: null,
        minutesIncluded: 8000,
        bullets: ['High Monthly Session Capacity', 'Full White-Label Deployment', 'Custom Data Retention', '24/7 Dedicated Support'],
      },
    ],
  },
  ai_pbx: {
    heading: 'Nexus AI PBX & Business Phone Packages',
    subheading: 'Replace rigid keypad menus with spoken Nepali & English AI routing directly to office extensions.',
    tiers: [
      {
        name: 'Core Starter',
        subtitle: 'Essential voice switching',
        usdMonthly: 18,
        minutesIncluded: 500,
        bullets: ['1 Dedicated Voice Line', 'Up to 5 Office Extensions', 'Spoken AI Routing Rules', '500 Base Voice Minutes'],
      },
      {
        name: 'Growth Team',
        subtitle: 'For expanding departments',
        usdMonthly: 28,
        minutesIncluded: 1500,
        bullets: ['Mobile Fallback Forwarding', 'Custom Ring Groups & Queues', 'Visual Call Flow Studio', '1,500 Voice Minutes'],
      },
      {
        name: 'Professional Desk',
        subtitle: 'Intelligent AI PBX command',
        usdMonthly: 39,
        minutesIncluded: 3500,
        popular: true,
        bullets: ['Multilevel Spoken AI IVR', 'Live Call Transcripts & Tags', 'Auto-Sync Notes to CRM 360°', '3,500 Voice Minutes'],
      },
      {
        name: 'Ultimate Suite',
        subtitle: 'Institutional governance',
        usdMonthly: 52,
        minutesIncluded: 7000,
        bullets: ['Smart DID Geographic Routing', '3-Way Supervisor Intercept', 'After-Hours AI Reception Fallback', '7,000 Voice Minutes'],
      },
    ],
  },
  office_extensions: {
    heading: 'Smart Office Extensions & Staff Desk Packages',
    subheading: 'Desk-to-desk presence, AI live call transfers, mobile fallback forwarding, and 3-way supervisor intercept.',
    tiers: [
      {
        name: 'Core Starter',
        subtitle: 'Up to 5 desk extensions',
        usdMonthly: 18,
        minutesIncluded: 500,
        bullets: ['5 SIP / Browser Desk Extensions', 'Online / Busy Presence Board', 'AI-to-Human Live Handoff', '500 Voice Minutes'],
      },
      {
        name: 'Growth Team',
        subtitle: 'Mobile fallback & ring groups',
        usdMonthly: 28,
        minutesIncluded: 1500,
        bullets: ['Unlimited Desk Extensions', 'Mobile Fallback Forwarding', 'Visual Voicemail Transcripts', '1,500 Voice Minutes'],
      },
      {
        name: 'Professional Desk',
        subtitle: 'Supervisor intercept & QA',
        usdMonthly: 39,
        minutesIncluded: 3500,
        popular: true,
        bullets: ['3-Way Supervisor Intercept', 'Department Cascading Rules', 'Call Recording & Tagging', '3,500 Voice Minutes'],
      },
      {
        name: 'Enterprise Custom',
        subtitle: '50+ seats multi-branch',
        usdMonthly: null,
        minutesIncluded: 10000,
        bullets: ['50+ Department Extensions', 'Dedicated SIP Trunk Capacity', 'Custom SLA & Onboarding', 'Priority Support'],
      },
    ],
  },
  omnichannel: {
    heading: 'Omnichannel Inbox & Social Commerce Packages',
    subheading: 'Unify WhatsApp Business, Facebook Messenger, Instagram Direct, Telegram, SMS & Voice in one crystal inbox.',
    tiers: [
      {
        name: 'Essential Omni',
        subtitle: 'Core shared social inbox',
        usdMonthly: 16,
        minutesIncluded: 500,
        hasSocialIcons: true,
        bullets: ['Shared Team Customer Inbox', 'Messenger & Web Chat Hub', 'Contact Management 360°', '500 Voice + Chat Credits'],
      },
      {
        name: 'Growth Omni',
        subtitle: 'Multi-channel messaging + CRM',
        usdMonthly: 24,
        minutesIncluded: 1200,
        hasSocialIcons: true,
        bullets: ['Instagram DM & Telegram Sync', 'Business Hours Auto-Reply', 'Supervisor Chat Takeover', '1,200 Credits'],
      },
      {
        name: 'Pro AI Omni',
        subtitle: 'AI chat automation + orders',
        usdMonthly: 36,
        minutesIncluded: 2500,
        popular: true,
        hasSocialIcons: true,
        bullets: ['AI Social Reply Assistant', 'WhatsApp Broadcast Campaigns', 'Auto-Create CRM Leads & Orders', '2,500 Credits'],
      },
      {
        name: 'Enterprise Omni',
        subtitle: 'Unlimited contacts & flows',
        usdMonthly: null,
        minutesIncluded: 8000,
        hasSocialIcons: true,
        bullets: ['Unlimited Contacts & History', 'Custom AI Flow Orchestration', 'Dedicated Onboarding', 'Enterprise Security'],
      },
    ],
  },
  call_flow: {
    heading: 'Visual Call Flow Studio & Omnichannel Routing Packages',
    subheading: 'Design drag-and-drop AI Greet → Qualify → Knowledge Base → Extension Transfer flows connected with social channels.',
    tiers: [
      {
        name: 'Flow Starter',
        subtitle: 'Visual builder essentials',
        usdMonthly: 22,
        minutesIncluded: 500,
        hasSocialIcons: true,
        bullets: ['Drag-and-Drop Call Flow Builder', 'Conversational Greeting Nodes', 'Basic Knowledge Base RAG', '500 Voice Minutes'],
      },
      {
        name: 'Growth Flow + Social',
        subtitle: 'Dynamic branching & CRM sync',
        usdMonthly: 34,
        minutesIncluded: 1500,
        popular: true,
        hasSocialIcons: true,
        bullets: ['Intent Condition Branching', 'Live Desk Transfer Triggers', 'Omnichannel Social Triggers', '1,500 Voice Minutes'],
      },
      {
        name: 'Pro Automation Flow',
        subtitle: 'Multi-department orchestration',
        usdMonthly: 49,
        minutesIncluded: 3500,
        hasSocialIcons: true,
        bullets: ['Unlimited Active Call Flows', 'After-Hours Dynamic Fallbacks', 'Real-Time Dialer Testing', '3,500 Voice Minutes'],
      },
      {
        name: 'Enterprise Flow',
        subtitle: 'Custom API & webhooks',
        usdMonthly: null,
        minutesIncluded: 8000,
        hasSocialIcons: true,
        bullets: ['Custom Webhook Flow Nodes', 'Dedicated Technical Architect', 'Priority SLA', 'Custom Concurrency'],
      },
    ],
  },
  customer_crm: {
    heading: 'Customer 360° CRM Packages',
    subheading: 'Unified contact timelines combining AI call summaries, follow-up reminders, Urgent tickets, and NPR transaction ledgers.',
    tiers: [
      {
        name: 'CRM Essentials',
        subtitle: 'For small support & sales desks',
        usdMonthly: 24,
        minutesIncluded: 500,
        bullets: ['Unified Contact Timeline', 'Activity Notes & Reminders', 'Support Ticket Workflow', '500 Voice Minutes Included'],
      },
      {
        name: 'Customer 360° Pro',
        subtitle: 'Full AI call + payment ledger sync',
        usdMonthly: 39,
        minutesIncluded: 1800,
        popular: true,
        bullets: ['Auto-Sync AI Call Summaries', 'Overdue Follow-Up Alerts', 'NPR Transaction Ledger', '1,800 Voice Minutes Included'],
      },
      {
        name: 'Ultimate CRM Suite',
        subtitle: 'Multi-team governance',
        usdMonthly: 52,
        minutesIncluded: 4000,
        bullets: ['Urgent Ticket Priority Routing', 'Click-to-Call From Any Profile', 'Google Sheets Real-Time Export', '4,000 Voice Minutes'],
      },
      {
        name: 'Enterprise CRM',
        subtitle: 'Custom ERP & audit compliance',
        usdMonthly: null,
        minutesIncluded: 10000,
        bullets: ['Unlimited CRM Contacts', 'Custom Webhook Integrations', 'Dedicated Success Lead', 'Enterprise Governance'],
      },
    ],
  },
};

export function InDashboardPackageUpgrade({
  moduleSlug,
  moduleTitle,
}: {
  moduleSlug: NexusModuleSlug;
  moduleTitle: string;
}) {
  const pkgDef = PACKAGES_BY_MODULE[moduleSlug] || PACKAGES_BY_MODULE.ai_pbx;
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [countryCode, setCountryCode] = useState<string>('NP');
  const [selectedTier, setSelectedTier] = useState<TierPackage>(
    pkgDef.tiers.find((t) => t.popular) || pkgDef.tiers[0]
  );

  const [gateways, setGateways] = useState<{
    paypal: { enabled: boolean; mode: string; paypalEmailOrLink: string };
    fonepay: { enabled: boolean; mode: string; autoVerifySandbox: boolean; merchantName: string };
  } | null>(null);

  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [fonepayModal, setFonepayModal] = useState<{
    prn: string;
    totalNpr: number;
    merchantCode: string;
    merchantName: string;
    bankDetails: string;
    autoVerifySandbox: boolean;
  } | null>(null);
  const [fonepayRef, setFonepayRef] = useState('');

  const [paypalDirectModal, setPaypalDirectModal] = useState<{
    paypalEmailOrLink: string;
    totalUsd: number;
  } | null>(null);
  const [paypalRef, setPaypalRef] = useState('');

  useEffect(() => {
    fetch('/api/org/payments/checkout')
      .then((r) => r.json())
      .then((gw) => {
        if (gw?.paypal) setGateways(gw);
      })
      .catch(() => {});
  }, []);

  const country = COUNTRIES.find((c) => c.code === countryCode) || COUNTRIES[0];

  const getUsdForTier = (tier: TierPackage) => {
    if (tier.usdMonthly === null) return null;
    return billingCycle === 'yearly' ? Math.round(tier.usdMonthly * 0.75) : tier.usdMonthly;
  };

  const getNprForTier = (tier: TierPackage) => {
    const usd = getUsdForTier(tier);
    if (usd === null) return null;
    return Math.round((usd * 135) / 50) * 50;
  };

  const formatTierPrice = (tier: TierPackage) => {
    const usd = getUsdForTier(tier);
    if (usd === null) return 'Custom Quote';
    const raw = usd * country.rate;
    const val = country.step > 1 ? Math.round(raw / country.step) * country.step : Math.round(raw);
    return `${country.symbol}${val.toLocaleString()}`;
  };

  const handlePayFonepay = async () => {
    const amountNpr = getNprForTier(selectedTier) || 3500;
    setBusy('fonepay');
    setToast(null);
    try {
      const res = await fetch('/api/org/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'FONEPAY_INITIATE',
          modules: [moduleSlug],
          planName: `${selectedTier.name} (${billingCycle})`,
          amountNpr,
          creditsMinutes: selectedTier.minutesIncluded,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || 'Fonepay is not enabled yet. Super Admin can enable it in /admin/billing or click Request Manual Activation below.');
        return;
      }
      setFonepayModal(data);
      setFonepayRef(data.autoVerifySandbox ? data.prn : '');
    } finally {
      setBusy(null);
    }
  };

  const handleConfirmFonepay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fonepayModal) return;
    setBusy('fonepay-verify');
    const res = await fetch('/api/org/payments/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'FONEPAY_VERIFY',
        modules: [moduleSlug],
        planName: `${selectedTier.name} (${billingCycle})`,
        amountNpr: fonepayModal.totalNpr,
        creditsMinutes: selectedTier.minutesIncluded,
        prn: fonepayModal.prn,
        transactionRef: fonepayRef.trim() || fonepayModal.prn,
      }),
    });
    const out = await res.json();
    setBusy(null);
    setFonepayModal(null);
    if (out.autoUnlocked) {
      window.location.reload();
    } else if (out.pendingApproval) {
      setToast('Fonepay payment reference submitted! Super Admin will verify and unlock this service.');
    } else {
      setToast(out.error || 'Verification failed.');
    }
  };

  const handlePayPayPal = async () => {
    const amountUsd = getUsdForTier(selectedTier) || 49;
    setBusy('paypal');
    setToast(null);
    try {
      const res = await fetch('/api/org/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PAYPAL_CREATE_ORDER',
          modules: [moduleSlug],
          planName: `${selectedTier.name} (${billingCycle})`,
          amountUsd,
          creditsMinutes: selectedTier.minutesIncluded,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || 'PayPal is not enabled yet. Super Admin can enable it in /admin/billing or click Request Manual Activation below.');
        return;
      }
      if (data.mode === 'API_ORDER' && data.approvalUrl) {
        window.location.href = data.approvalUrl;
        return;
      }
      setPaypalDirectModal({
        paypalEmailOrLink: data.paypalEmailOrLink || 'Contact Admin',
        totalUsd: data.totalUsd || amountUsd,
      });
    } finally {
      setBusy(null);
    }
  };

  const handleConfirmPayPalRef = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paypalRef.trim()) return;
    setBusy('paypal-ref');
    const amountUsd = getUsdForTier(selectedTier) || 49;
    const res = await fetch('/api/org/payments/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'PAYPAL_MANUAL_REF',
        modules: [moduleSlug],
        planName: `${selectedTier.name} (${billingCycle})`,
        amountUsd,
        creditsMinutes: selectedTier.minutesIncluded,
        transactionRef: paypalRef.trim(),
      }),
    });
    const out = await res.json();
    setBusy(null);
    setPaypalDirectModal(null);
    if (out.success) {
      setToast('PayPal transaction reference sent to Super Admin for verification & unlock.');
    }
  };

  const handleManualRequest = async () => {
    setBusy('manual');
    const res = await fetch('/api/org/billing/plan-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planName: `${selectedTier.name} (${moduleTitle})`,
        suite: pkgDef.heading,
        billingCycle,
        country: country.code,
        currency: country.currency,
        priceLabel: `${formatTierPrice(selectedTier)}/mo`,
        selectedModules: [moduleSlug],
      }),
    });
    const out = await res.json();
    setBusy(null);
    if (out.success) {
      setToast(`Request for ${selectedTier.name} (${moduleTitle}) sent to Super Admin! They can approve and unlock it manually in /admin/billing.`);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Top Upgrade Header */}
      <div className="crystal-glass-box rounded-3xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-black uppercase">
              <Lock className="w-3.5 h-3.5" /> Module Locked in Current Plan
            </span>
            <Link
              href="/capabilities/dashboard"
              className="inline-flex items-center gap-1 text-xs font-black text-purple-800 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
            </Link>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b]">{pkgDef.heading}</h1>
          <p className="text-xs sm:text-sm font-medium text-purple-950/75">{pkgDef.subheading}</p>
        </div>

        {/* Monthly/Yearly + Country Selector */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="inline-flex rounded-2xl bg-white/80 border border-purple-200 p-1 text-xs font-black">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-3.5 py-1.5 rounded-xl ${
                billingCycle === 'monthly'
                  ? 'bg-gradient-to-r from-purple-700 to-violet-700 text-white'
                  : 'text-purple-900'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={`px-3.5 py-1.5 rounded-xl ${
                billingCycle === 'yearly'
                  ? 'bg-gradient-to-r from-purple-700 to-violet-700 text-white'
                  : 'text-purple-900'
              }`}
            >
              Yearly (-25%)
            </button>
          </div>

          <label className="flex items-center gap-1.5 text-xs font-bold text-purple-950/75">
            <Globe2 className="w-4 h-4 text-purple-700" />
            <span>Country:</span>
            <select
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-white/90 border border-purple-300 text-xs font-black text-[#1e1b4b] outline-none"
            >
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.label} ({c.currency})
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {toast && (
        <div className="crystal-glass-box rounded-2xl px-4 py-3 text-xs font-extrabold text-purple-900 flex items-center gap-2 border border-purple-500/30">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Executive Selected Package & Instant Service Activation Checkout Bar (Top-Aligned) */}
      <div className="crystal-glass-box rounded-3xl p-5 sm:p-6 border-2 border-purple-500/30 shadow-[0_18px_42px_-16px_rgba(109,40,217,0.28)] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-purple-900/10 pb-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-700/10 border border-purple-500/20 text-[11px] font-black uppercase tracking-wider text-purple-800">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Instant Service Activation Checkout</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="text-xl sm:text-2xl font-black text-[#1e1b4b] tracking-tight">
                {selectedTier.name}
              </h2>
              <span className="text-xs font-bold text-purple-800">
                Unlocks {moduleTitle} • {selectedTier.minutesIncluded.toLocaleString()} AI Voice Minutes
              </span>
            </div>
          </div>

          <div className="md:text-right shrink-0 rounded-2xl bg-white/85 border border-purple-200/90 px-4 py-2.5 shadow-sm">
            <div className="text-2xl sm:text-3xl font-black text-[#1e1b4b] leading-none">
              {formatTierPrice(selectedTier)}
            </div>
            <div className="text-[11px] font-bold text-purple-800 mt-1">
              {selectedTier.usdMonthly !== null
                ? `${country.currency} • ${billingCycle === 'yearly' ? 'Billed Yearly (-25%)' : 'Monthly Plan'}`
                : 'Custom Volume Pricing'}
            </div>
          </div>
        </div>

        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <p className="text-xs font-semibold text-purple-950/75">
            Instant auto-unlock immediately upon Fonepay or PayPal verification, or send a manual activation request to Super Admin.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            {selectedTier.usdMonthly !== null && (
              <>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={handlePayFonepay}
                  className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-rose-600 to-red-600 hover:opacity-95 text-white text-xs font-black inline-flex items-center gap-2 shadow-md transition-all disabled:opacity-60"
                >
                  <QrCode className="w-4 h-4 shrink-0" />
                  <span>
                    {busy === 'fonepay'
                      ? 'Opening Fonepay...'
                      : gateways?.fonepay.enabled
                        ? `Pay with Fonepay (रू ${(getNprForTier(selectedTier) || 0).toLocaleString()})`
                        : 'Pay with Fonepay (Nepal रू)'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={handlePayPayPal}
                  className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#0070ba] to-[#003087] hover:opacity-95 text-white text-xs font-black inline-flex items-center gap-2 shadow-md transition-all disabled:opacity-60"
                >
                  <CreditCard className="w-4 h-4 shrink-0" />
                  <span>
                    {busy === 'paypal'
                      ? 'Connecting PayPal...'
                      : `Pay with PayPal ($${getUsdForTier(selectedTier)} USD)`}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              disabled={busy !== null}
              onClick={handleManualRequest}
              className="px-4 py-2.5 rounded-2xl bg-white border border-purple-300 text-purple-900 hover:bg-purple-50 text-xs font-black transition-all disabled:opacity-60"
            >
              {busy === 'manual' ? 'Sending...' : 'Request Super Admin Manual Unlock'}
            </button>
          </div>
        </div>
      </div>

      {/* Package Cards for Clicked Module */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
        {pkgDef.tiers.map((tier) => {
          const isPicked = selectedTier.name === tier.name;
          return (
            <div
              key={tier.name}
              onClick={() => setSelectedTier(tier)}
              className={`crystal-glass-box rounded-3xl p-5 flex flex-col justify-between space-y-4 cursor-pointer transition-all relative ${
                isPicked
                  ? 'border-2 border-purple-600 shadow-[0_22px_50px_-12px_rgba(109,40,217,0.38)]'
                  : 'border border-white/90 hover:border-purple-300'
              }`}
            >
              {tier.popular && (
                <span className="absolute -top-3 right-5 px-3 py-0.5 rounded-full bg-gradient-to-r from-purple-700 to-fuchsia-600 text-white text-[10px] font-black uppercase">
                  Most Popular
                </span>
              )}

              <div className="space-y-3">
                <div>
                  <h2 className="text-lg font-black text-[#1e1b4b]">{tier.name}</h2>
                  <p className="text-[11px] font-semibold text-purple-950/65">{tier.subtitle}</p>
                </div>

                <div>
                  <div className="text-3xl font-black text-[#1e1b4b]">{formatTierPrice(tier)}</div>
                  <div className="text-[11px] font-bold text-purple-800">
                    {tier.usdMonthly !== null
                      ? `Per Month • ${billingCycle === 'yearly' ? 'Billed Yearly (-25%)' : 'Monthly Billing'}`
                      : 'Custom Volume Pricing'}
                  </div>
                </div>

                {tier.hasSocialIcons && <SocialChannelIconsRow size="md" />}

                <ul className="space-y-1.5 pt-1 text-[11px] font-semibold text-[#1e1b4b]">
                  {tier.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedTier(tier);
                }}
                className={`w-full py-2.5 rounded-2xl text-xs font-black transition-all ${
                  isPicked
                    ? 'bg-gradient-to-r from-purple-700 to-violet-700 text-white shadow-md'
                    : 'bg-white border border-purple-300 text-purple-900 hover:bg-purple-50'
                }`}
              >
                {isPicked ? 'Selected Package ✓' : 'Select Package'}
              </button>
            </div>
          );
        })}
      </div>

      {/* Fonepay Modal */}
      {fonepayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140e36]/60 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmFonepay}
            className="crystal-glass-box rounded-3xl w-full max-w-md overflow-hidden shadow-2xl border border-white bg-white"
          >
            <div className="p-5 border-b flex justify-between items-center bg-rose-50">
              <h3 className="text-base font-black text-rose-900 flex items-center gap-2">
                <QrCode className="w-5 h-5 text-rose-600" /> Fonepay Payment — Unlock {moduleTitle}
              </h3>
              <button type="button" onClick={() => setFonepayModal(null)}>
                <X className="w-5 h-5 text-rose-900" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1 text-center">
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
                  Fonepay Trace / Transaction Reference
                </label>
                <input
                  type="text"
                  required
                  value={fonepayRef}
                  onChange={(e) => setFonepayRef(e.target.value)}
                  className="w-full rounded-xl border border-purple-300 px-3.5 py-2.5 font-semibold"
                />
              </div>
            </div>
            <div className="p-5 border-t bg-slate-50 flex gap-3">
              <Button type="button" onClick={() => setFonepayModal(null)} className="flex-1 bg-white border border-slate-300 text-slate-700 font-bold">
                Cancel
              </Button>
              <Button type="submit" disabled={busy === 'fonepay-verify'} className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-black">
                {busy === 'fonepay-verify' ? 'Unlocking...' : 'Verify & Unlock Now'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* PayPal Direct Reference Modal */}
      {paypalDirectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140e36]/60 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmPayPalRef}
            className="crystal-glass-box rounded-3xl w-full max-w-md overflow-hidden shadow-2xl border border-white bg-white"
          >
            <div className="p-5 border-b flex justify-between items-center bg-sky-50">
              <h3 className="text-base font-black text-sky-900 flex items-center gap-2">
                <Globe2 className="w-5 h-5 text-sky-700" /> PayPal Payment — Unlock {moduleTitle}
              </h3>
              <button type="button" onClick={() => setPaypalDirectModal(null)}>
                <X className="w-5 h-5 text-sky-900" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="rounded-2xl bg-slate-50 border p-4 text-center space-y-1">
                <div className="font-bold text-slate-600">PayPal Account / Link:</div>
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
                  className="w-full rounded-xl border border-purple-300 px-3.5 py-2.5 font-semibold"
                />
              </div>
            </div>
            <div className="p-5 border-t bg-slate-50 flex gap-3">
              <Button type="button" onClick={() => setPaypalDirectModal(null)} className="flex-1 bg-white border border-slate-300 text-slate-700 font-bold">
                Cancel
              </Button>
              <Button type="submit" disabled={busy === 'paypal-ref'} className="flex-1 bg-[#0070ba] text-white font-black">
                {busy === 'paypal-ref' ? 'Submitting...' : 'Submit Reference'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
