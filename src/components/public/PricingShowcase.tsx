'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Globe2,
  Headphones,
  Layers,
  MessageCircle,
  MessageSquare,
  Mic,
  PhoneCall,
  PhoneOutgoing,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import { VisitorNavbar } from '@/components/public/VisitorNavbar';
import { NexusCopyrightFooter } from '@/components/layout/NexusCopyrightFooter';
import { OfficialTrialDialog } from '@/components/public/OfficialTrialModal';
import { SocialChannelIconsRow } from '@/components/public/SocialChannelIcons';

type ProductTabId =
  | 'phone-pbx'
  | 'ai-agents'
  | 'omnichannel'
  | 'website-whatsapp'
  | 'cold-dialer';

type PhoneSubTab = 'essential' | 'pro';
type AgentSubTab = 'outcome' | 'receptionist';
type CountryCode =
  | 'NP'
  | 'US'
  | 'IN'
  | 'GB'
  | 'CA'
  | 'AU'
  | 'AE'
  | 'SG'
  | 'DE'
  | 'FR'
  | 'JP'
  | 'KR'
  | 'SA'
  | 'QA'
  | 'MY'
  | 'TH'
  | 'BD'
  | 'GLOBAL';
type CurrencyCode =
  | 'NPR'
  | 'USD'
  | 'INR'
  | 'GBP'
  | 'CAD'
  | 'AUD'
  | 'AED'
  | 'SGD'
  | 'EUR'
  | 'JPY'
  | 'KRW'
  | 'SAR'
  | 'QAR'
  | 'MYR'
  | 'THB'
  | 'BDT';
type TeamSize = '1-10' | '11-50' | '50+';

interface CountryOption {
  code: CountryCode;
  label: string;
  flag: string;
  defaultCurrency: CurrencyCode;
}

const COUNTRY_OPTIONS: CountryOption[] = [
  { code: 'NP', label: 'Nepal (नेपाल)', flag: '🇳🇵', defaultCurrency: 'NPR' },
  { code: 'IN', label: 'India', flag: '🇮🇳', defaultCurrency: 'INR' },
  { code: 'US', label: 'United States', flag: '🇺🇸', defaultCurrency: 'USD' },
  { code: 'GB', label: 'United Kingdom', flag: '🇬🇧', defaultCurrency: 'GBP' },
  { code: 'CA', label: 'Canada', flag: '🇨🇦', defaultCurrency: 'CAD' },
  { code: 'AU', label: 'Australia', flag: '🇦🇺', defaultCurrency: 'AUD' },
  { code: 'AE', label: 'United Arab Emirates', flag: '🇦🇪', defaultCurrency: 'AED' },
  { code: 'SG', label: 'Singapore', flag: '🇸🇬', defaultCurrency: 'SGD' },
  { code: 'DE', label: 'Germany (EU)', flag: '🇩🇪', defaultCurrency: 'EUR' },
  { code: 'FR', label: 'France (EU)', flag: '🇫🇷', defaultCurrency: 'EUR' },
  { code: 'JP', label: 'Japan', flag: '🇯🇵', defaultCurrency: 'JPY' },
  { code: 'KR', label: 'South Korea', flag: '🇰🇷', defaultCurrency: 'KRW' },
  { code: 'SA', label: 'Saudi Arabia', flag: '🇸🇦', defaultCurrency: 'SAR' },
  { code: 'QA', label: 'Qatar', flag: '🇶🇦', defaultCurrency: 'QAR' },
  { code: 'MY', label: 'Malaysia', flag: '🇲🇾', defaultCurrency: 'MYR' },
  { code: 'TH', label: 'Thailand', flag: '🇹🇭', defaultCurrency: 'THB' },
  { code: 'BD', label: 'Bangladesh', flag: '🇧🇩', defaultCurrency: 'BDT' },
  { code: 'GLOBAL', label: 'Other Countries (USD)', flag: '🌍', defaultCurrency: 'USD' },
];

const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; rateFromUsd: number; roundStep: number; badge: string }
> = {
  USD: { symbol: '$', rateFromUsd: 1, roundStep: 1, badge: 'USD' },
  NPR: { symbol: 'रू ', rateFromUsd: 135, roundStep: 50, badge: 'NPR' },
  INR: { symbol: '₹', rateFromUsd: 84, roundStep: 50, badge: 'INR' },
  GBP: { symbol: '£', rateFromUsd: 0.79, roundStep: 1, badge: 'GBP' },
  CAD: { symbol: 'C$', rateFromUsd: 1.38, roundStep: 1, badge: 'CAD' },
  AUD: { symbol: 'A$', rateFromUsd: 1.54, roundStep: 1, badge: 'AUD' },
  AED: { symbol: 'AED ', rateFromUsd: 3.67, roundStep: 5, badge: 'AED' },
  SGD: { symbol: 'S$', rateFromUsd: 1.34, roundStep: 1, badge: 'SGD' },
  EUR: { symbol: '€', rateFromUsd: 0.92, roundStep: 1, badge: 'EUR' },
  JPY: { symbol: '¥', rateFromUsd: 152, roundStep: 100, badge: 'JPY' },
  KRW: { symbol: '₩', rateFromUsd: 1380, roundStep: 500, badge: 'KRW' },
  SAR: { symbol: 'SAR ', rateFromUsd: 3.75, roundStep: 5, badge: 'SAR' },
  QAR: { symbol: 'QAR ', rateFromUsd: 3.64, roundStep: 5, badge: 'QAR' },
  MYR: { symbol: 'RM ', rateFromUsd: 4.45, roundStep: 5, badge: 'MYR' },
  THB: { symbol: '฿', rateFromUsd: 34.5, roundStep: 50, badge: 'THB' },
  BDT: { symbol: '৳', rateFromUsd: 119, roundStep: 50, badge: 'BDT' },
};

interface TierGroupFeature {
  groupTitle: string;
  items: string[];
}

interface PlanCardData {
  name: string;
  subtitle: string;
  usdMonthly: number | null; // null => Enterprise "Talk to Us"
  unitLabel: string;
  popular?: boolean;
  ctaLabel: string;
  ctaMode: 'FREE_TRIAL' | 'DEMO';
  inheritsLabel?: string;
  groups: TierGroupFeature[];
}

const CORE_SUITE_PLANS: PlanCardData[] = [
  {
    name: 'Core Starter',
    subtitle: 'Essential voice desk for small teams',
    usdMonthly: 18,
    unitLabel: 'Per User / Month',
    ctaLabel: 'Start 10-Day Trial',
    ctaMode: 'FREE_TRIAL',
    groups: [
      {
        groupTitle: 'CALLING & PBX',
        items: [
          '1 Dedicated Business Number',
          'Smart Office Extensions (Up to 5)',
          'Click-to-Call & Transfer Routing',
          'Caller ID & Business Hours',
          'Basic Mobile Fallback',
        ],
      },
      {
        groupTitle: 'CRM & LOGS',
        items: [
          'Customer 360° Contact Profiles',
          'Call Notes & Reminders',
          '60-Day Call Activity History',
        ],
      },
      {
        groupTitle: 'PLATFORM',
        items: ['Web Workspace & Dialer', 'SMS & Notification Hooks'],
      },
    ],
  },
  {
    name: 'Growth Team',
    subtitle: 'For expanding offices & departments',
    usdMonthly: 28,
    unitLabel: 'Per User / Month',
    ctaLabel: 'Start 10-Day Trial',
    ctaMode: 'FREE_TRIAL',
    inheritsLabel: 'Everything in Core Starter +',
    groups: [
      {
        groupTitle: 'CALLING & PBX',
        items: [
          'Unlimited Domestic VoIP Routing',
          'Auto-Forwarding to Staff Mobile',
          'Custom Ring Groups & Queues',
          'Visual Call Flow Studio',
        ],
      },
      {
        groupTitle: 'OMNICHANNEL',
        items: ['Shared WhatsApp & Web Chat', 'Greeting Templates & Auto-Reply'],
      },
      {
        groupTitle: 'ANALYTICS',
        items: ['Live Operations Dashboard', 'Auto-Sync Call Summary to CRM', 'Support Ticket Creation'],
      },
    ],
  },
  {
    name: 'Professional Desk',
    subtitle: 'Built for high-velocity sales & support',
    usdMonthly: 39,
    unitLabel: 'Per User / Month',
    popular: true,
    ctaLabel: 'Start 10-Day Trial',
    ctaMode: 'FREE_TRIAL',
    inheritsLabel: 'Everything in Growth Team +',
    groups: [
      {
        groupTitle: 'INTELLIGENT PBX',
        items: [
          'Spoken AI PBX Intent Routing',
          'Multilevel Conversational IVR',
          'Automated Call Recordings',
          'Department Cascading & Priority',
        ],
      },
      {
        groupTitle: 'ANALYTICS & AI',
        items: [
          'AI Voicemail Transcription',
          'Automated Call Tagging & DNC',
          'Role-Based Access Control',
          'Live Transcript Search',
        ],
      },
      {
        groupTitle: 'INTEGRATIONS',
        items: ['Google Sheets Real-Time Sync', 'Webhook & API Connectors'],
      },
    ],
  },
  {
    name: 'Ultimate Suite',
    subtitle: 'Full-scale institutional governance',
    usdMonthly: 52,
    unitLabel: 'Per User / Month',
    ctaLabel: 'Start 10-Day Trial',
    ctaMode: 'FREE_TRIAL',
    inheritsLabel: 'Everything in Professional Desk +',
    groups: [
      {
        groupTitle: 'ADVANCED TELEPHONY',
        items: [
          'Smart DID Geographic Routing',
          '3-Way Supervisor Intercept',
          'Queue Callback Automation',
          'Holiday & After-Hours AI Rules',
        ],
      },
      {
        groupTitle: 'AI & COMMERCE',
        items: ['Auto-Extract AI Action Items', 'Customer NPR Payment Ledger', 'High-Concurrency Channels'],
      },
      {
        groupTitle: 'ENTERPRISE SUPPORT',
        items: ['Dedicated Success Coordinator', 'Priority Onboarding SLA', 'Custom Role Permissions'],
      },
    ],
  },
];

const PRO_COMMAND_PLANS: PlanCardData[] = [
  {
    name: 'Nexus Silver',
    subtitle: 'Structured teams scaling voice operations',
    usdMonthly: 29,
    unitLabel: 'Per User / Month',
    ctaLabel: 'Start 10-Day Trial',
    ctaMode: 'FREE_TRIAL',
    groups: [
      {
        groupTitle: 'PRO VOICE ENGINE',
        items: [
          'Priority Trunk Channel Pool',
          '1 Office Line Included Per Seat',
          'Skill-Based Department Routing',
          'Smart Failover Protection',
        ],
      },
      {
        groupTitle: 'ANALYTICS',
        items: ['Real-Time Call Transcription', '7-Day & Monthly Volume Trends'],
      },
      {
        groupTitle: 'PLATFORM',
        items: ['Unified Omnichannel Inbox', 'Role-Based Desk Permissions', 'CRM 360° Timeline Sync'],
      },
    ],
  },
  {
    name: 'Nexus Gold',
    subtitle: 'Supervisors & multi-branch offices',
    usdMonthly: 42,
    unitLabel: 'Per User / Month',
    ctaLabel: 'Start 10-Day Trial',
    ctaMode: 'FREE_TRIAL',
    inheritsLabel: 'Everything in Nexus Silver +',
    groups: [
      {
        groupTitle: 'SUPERVISOR TOOLS',
        items: [
          'Live Call Listen & Coaching',
          'Extension Online Presence Board',
          'Pause / Resume Call Capture',
          'After-Call Outcome Tagging',
        ],
      },
      {
        groupTitle: 'AI ANALYTICS',
        items: ['Lifetime Activity Timeline', 'AI Voicemail Summaries', 'Disposition Analytics'],
      },
    ],
  },
  {
    name: 'Nexus Platinum',
    subtitle: 'Peak automation & executive visibility',
    usdMonthly: 55,
    unitLabel: 'Per User / Month',
    popular: true,
    ctaLabel: 'Start 10-Day Trial',
    ctaMode: 'FREE_TRIAL',
    inheritsLabel: 'Everything in Nexus Gold +',
    groups: [
      {
        groupTitle: 'CONVERSATIONAL AI',
        items: [
          'AI PBX Natural Voice Switching',
          'Compliance-Ready Call Archive',
          'Dynamic Extension Failover',
          'Bilingual Nepali & English AI',
        ],
      },
      {
        groupTitle: 'SUPERVISOR & QA',
        items: ['3-Way Barge & Whisper Control', 'Team Resolution Benchmarking', 'Urgent Ticket Escalation'],
      },
      {
        groupTitle: 'SECURITY & API',
        items: ['Isolated Org Sandbox', 'Dedicated Webhook Pipeline'],
      },
    ],
  },
  {
    name: 'Enterprise Custom',
    subtitle: 'For municipalities, banks & 50+ seats',
    usdMonthly: null,
    unitLabel: 'Custom Volume Pricing',
    ctaLabel: 'Talk to Sales',
    ctaMode: 'DEMO',
    inheritsLabel: 'Everything in Nexus Platinum +',
    groups: [
      {
        groupTitle: 'ENTERPRISE GOVERNANCE',
        items: [
          'Minimum 50+ User Seats',
          'Custom Multi-Trunk Capacity',
          'Uptime Service-Level Agreement',
          'Dedicated Technical Architect',
          'Custom Knowledge Base Ingestion',
          'White-Label Multi-Department Setup',
        ],
      },
    ],
  },
];

const OMNICHANNEL_PLANS: PlanCardData[] = [
  {
    name: 'Essential Omni',
    subtitle: 'Core shared inbox for small desks',
    usdMonthly: 16,
    unitLabel: 'Per User / Month',
    ctaLabel: 'Start 10-Day Trial',
    ctaMode: 'FREE_TRIAL',
    groups: [
      {
        groupTitle: 'INBOX BASICS',
        items: ['Contact Management 360°', 'File & Media Attachments', 'Messenger & Web Chat Hub', '24/7 Workspace Access'],
      },
    ],
  },
  {
    name: 'Growth Omni',
    subtitle: 'Multi-channel messaging + CRM sync',
    usdMonthly: 24,
    unitLabel: 'Per User / Month',
    ctaLabel: 'Start 10-Day Trial',
    ctaMode: 'FREE_TRIAL',
    inheritsLabel: 'Everything in Essential Omni +',
    groups: [
      {
        groupTitle: 'SOCIAL + CRM',
        items: [
          'Unified Team Shared Inbox',
          'Instagram Direct & Telegram Sync',
          'Business Hours Auto-Responder',
          'Supervisor Chat Review',
        ],
      },
    ],
  },
  {
    name: 'Pro AI Omni',
    subtitle: 'AI chat replies & order automation',
    usdMonthly: 36,
    unitLabel: 'Per User / Month',
    popular: true,
    ctaLabel: 'Start 10-Day Trial',
    ctaMode: 'FREE_TRIAL',
    inheritsLabel: 'Everything in Growth Omni +',
    groups: [
      {
        groupTitle: 'AI AUTOMATION',
        items: [
          'AI Website & Social Assistant',
          'WhatsApp Broadcast Campaigns',
          'Auto-Create CRM Leads & Tickets',
          'Internal Team Closing Notes',
        ],
      },
    ],
  },
  {
    name: 'Enterprise Omni',
    subtitle: 'Unlimited flows & dedicated AI routing',
    usdMonthly: null,
    unitLabel: 'Custom Volume Pricing',
    ctaLabel: 'Book a Demo',
    ctaMode: 'DEMO',
    inheritsLabel: 'Everything in Pro AI Omni +',
    groups: [
      {
        groupTitle: 'ENTERPRISE SCALE',
        items: [
          'Unlimited Contacts & Chat History',
          'Custom AI Flow Orchestration',
          'Tailored Onboarding & Audit Logs',
          'Dedicated Solutions Lead',
        ],
      },
    ],
  },
];

export function PricingShowcase() {
  const [activeProduct, setActiveProduct] = useState<ProductTabId>('phone-pbx');
  const [phoneSubTab, setPhoneSubTab] = useState<PhoneSubTab>('essential');
  const [agentSubTab, setAgentSubTab] = useState<AgentSubTab>('outcome');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [country, setCountry] = useState<CountryCode>('US');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [teamSize, setTeamSize] = useState<TeamSize>('1-10');
  const [compareOpen, setCompareOpen] = useState(false);

  const [trialOpen, setTrialOpen] = useState(false);
  const [trialMode, setTrialMode] = useState<'FREE_TRIAL' | 'DEMO'>('FREE_TRIAL');
  const [selectedPlanSummary, setSelectedPlanSummary] = useState<string>('');

  const handleCountryChange = (nextCountry: CountryCode) => {
    setCountry(nextCountry);
    const match = COUNTRY_OPTIONS.find((c) => c.code === nextCountry);
    if (match) {
      setCurrency(match.defaultCurrency);
    }
  };

  const openTrial = (mode: 'FREE_TRIAL' | 'DEMO', planSummary?: string) => {
    setTrialMode(mode);
    setSelectedPlanSummary(planSummary || '');
    setTrialOpen(true);
  };

  const formatConvertedPrice = (usdMonthly: number | null): string => {
    if (usdMonthly === null) return 'Talk to Us';
    const baseUsd = billingCycle === 'yearly' ? usdMonthly * 0.75 : usdMonthly;
    const meta = CURRENCY_META[currency];
    const converted = baseUsd * meta.rateFromUsd;
    const rounded =
      meta.roundStep > 1
        ? Math.round(converted / meta.roundStep) * meta.roundStep
        : Math.round(converted);
    return `${meta.symbol}${rounded.toLocaleString()}`;
  };

  const phonePlans = phoneSubTab === 'essential' ? CORE_SUITE_PLANS : PRO_COMMAND_PLANS;

  return (
    <div className="min-h-screen text-[#1e1b4b] font-sans selection:bg-purple-500/25 flex flex-col">
      <VisitorNavbar />

      <main className="flex-1 pt-28 pb-16 px-4 sm:px-6 lg:px-8 max-w-[1380px] w-full mx-auto space-y-8">
        {/* Top Hero Header */}
        <section className="text-center max-w-4xl mx-auto space-y-4">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full crystal-glass-box text-[11px] font-black uppercase tracking-[0.14em] text-purple-900">
            <Sparkles className="w-3.5 h-3.5 text-purple-700" />
            Transparent Pricing • No Hidden Fees
          </span>

          <h1 className="text-3xl sm:text-5xl font-black text-[#1e1b4b] tracking-tight leading-[1.08]">
            The Complete Voice AI Platform for{' '}
            <span className="bg-gradient-to-r from-purple-700 via-violet-700 to-indigo-700 bg-clip-text text-transparent">
              Every Growing Team
            </span>
          </h1>

          <p className="text-sm sm:text-base text-purple-950/75 font-medium max-w-2xl mx-auto">
            Modular crystal pricing across AI PBX, Voice Receptionists, Omnichannel Inbox, Website AI Chatbot, and Autonomous Cold Calling. Switch to Nepal (रू NPR) or any global currency instantly.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-xs font-bold text-purple-950/80">
            {[
              '10-Day Guided Trial',
              'Multi-Tenant Data Security',
              'Upgrade or Scale Anytime',
              'Nepal & Global Currency Ready',
            ].map((pill) => (
              <span key={pill} className="inline-flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600" />
                {pill}
              </span>
            ))}
          </div>
        </section>

        {/* Main Workspace Split: Left Product Menu Bar + Right Controls & Crystal Cards */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT SIDEBAR: GLOSSY PRODUCT MENU BAR */}
          <aside className="lg:col-span-3 crystal-glass-box rounded-3xl p-4 space-y-2 lg:sticky lg:top-24">
            <div className="px-3 pt-1 pb-2 text-[10px] font-black uppercase tracking-[0.16em] text-purple-900/60">
              Nexus Products
            </div>

            {/* 1. AI Business Phone & PBX (with Essential / Pro Sub-Menu) */}
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setActiveProduct('phone-pbx')}
                className={`w-full text-left px-3.5 py-3 rounded-2xl transition-all flex items-start gap-3 ${
                  activeProduct === 'phone-pbx'
                    ? 'bg-gradient-to-r from-purple-700/15 to-violet-600/10 border border-purple-500/35 shadow-sm'
                    : 'hover:bg-white/60 border border-transparent'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    activeProduct === 'phone-pbx'
                      ? 'bg-gradient-to-br from-purple-700 to-violet-700 text-white'
                      : 'bg-purple-700/10 text-purple-800'
                  }`}
                >
                  <PhoneCall className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-black text-[#1e1b4b]">AI Business Phone &amp; PBX</div>
                  <div className="text-[11px] font-medium text-purple-950/65">
                    Voice switching &amp; desk extensions
                  </div>
                </div>
              </button>

              {activeProduct === 'phone-pbx' && (
                <div className="pl-5 space-y-1">
                  <button
                    type="button"
                    onClick={() => setPhoneSubTab('essential')}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-all flex items-center gap-2 ${
                      phoneSubTab === 'essential'
                        ? 'bg-white/90 text-purple-900 font-black border border-purple-300/70 shadow-sm'
                        : 'text-purple-950/70 font-semibold hover:bg-white/50'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5 text-purple-700" />
                    <div>
                      <div>Core Suite</div>
                      <div className="text-[10px] font-medium opacity-75">Essential office calling</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhoneSubTab('pro')}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-all flex items-center gap-2 ${
                      phoneSubTab === 'pro'
                        ? 'bg-white/90 text-purple-900 font-black border border-purple-300/70 shadow-sm'
                        : 'text-purple-950/70 font-semibold hover:bg-white/50'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5 text-purple-700" />
                    <div>
                      <div>Pro Command</div>
                      <div className="text-[10px] font-medium opacity-75">High-volume supervisor control</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* 2. AI Voice Agents (Outcome-Based / AI Receptionist) */}
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setActiveProduct('ai-agents')}
                className={`w-full text-left px-3.5 py-3 rounded-2xl transition-all flex items-start gap-3 ${
                  activeProduct === 'ai-agents'
                    ? 'bg-gradient-to-r from-purple-700/15 to-violet-600/10 border border-purple-500/35 shadow-sm'
                    : 'hover:bg-white/60 border border-transparent'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    activeProduct === 'ai-agents'
                      ? 'bg-gradient-to-br from-purple-700 to-violet-700 text-white'
                      : 'bg-purple-700/10 text-purple-800'
                  }`}
                >
                  <Bot className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-black text-[#1e1b4b]">AI Voice Agents</div>
                  <div className="text-[11px] font-medium text-purple-950/65">
                    Speaks naturally in Nepali &amp; EN
                  </div>
                </div>
              </button>

              {activeProduct === 'ai-agents' && (
                <div className="pl-5 space-y-1">
                  <button
                    type="button"
                    onClick={() => setAgentSubTab('outcome')}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-all flex items-center gap-2 ${
                      agentSubTab === 'outcome'
                        ? 'bg-white/90 text-purple-900 font-black border border-purple-300/70 shadow-sm'
                        : 'text-purple-950/70 font-semibold hover:bg-white/50'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-purple-700" />
                    <div>
                      <div>Outcome-Based AI</div>
                      <div className="text-[10px] font-medium opacity-75">Booked meetings &amp; qualified leads</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAgentSubTab('receptionist')}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-all flex items-center gap-2 ${
                      agentSubTab === 'receptionist'
                        ? 'bg-white/90 text-purple-900 font-black border border-purple-300/70 shadow-sm'
                        : 'text-purple-950/70 font-semibold hover:bg-white/50'
                    }`}
                  >
                    <Headphones className="w-3.5 h-3.5 text-purple-700" />
                    <div>
                      <div>AI Business Receptionist</div>
                      <div className="text-[10px] font-medium opacity-75">24/7 first-ring answering</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* 3. Omnichannel Inbox & CRM */}
            <button
              type="button"
              onClick={() => setActiveProduct('omnichannel')}
              className={`w-full text-left px-3.5 py-3 rounded-2xl transition-all flex items-start gap-3 ${
                activeProduct === 'omnichannel'
                  ? 'bg-gradient-to-r from-purple-700/15 to-violet-600/10 border border-purple-500/35 shadow-sm'
                  : 'hover:bg-white/60 border border-transparent'
              }`}
            >
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  activeProduct === 'omnichannel'
                    ? 'bg-gradient-to-br from-purple-700 to-violet-700 text-white'
                    : 'bg-purple-700/10 text-purple-800'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
              </span>
              <div>
                <div className="text-xs font-black text-[#1e1b4b]">Omnichannel Inbox</div>
                <div className="text-[11px] font-medium text-purple-950/65">
                  Manage WhatsApp, IG, &amp; calls together
                </div>
              </div>
            </button>

            {/* 4. Website Voice AI & WhatsApp */}
            <button
              type="button"
              onClick={() => setActiveProduct('website-whatsapp')}
              className={`w-full text-left px-3.5 py-3 rounded-2xl transition-all flex items-start gap-3 ${
                activeProduct === 'website-whatsapp'
                  ? 'bg-gradient-to-r from-purple-700/15 to-violet-600/10 border border-purple-500/35 shadow-sm'
                  : 'hover:bg-white/60 border border-transparent'
              }`}
            >
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  activeProduct === 'website-whatsapp'
                    ? 'bg-gradient-to-br from-purple-700 to-violet-700 text-white'
                    : 'bg-purple-700/10 text-purple-800'
                }`}
              >
                <MessageCircle className="w-4 h-4" />
              </span>
              <div>
                <div className="text-xs font-black text-[#1e1b4b]">Website AI &amp; WhatsApp API</div>
                <div className="text-[11px] font-medium text-purple-950/65">
                  Instant visitor voice &amp; chat desk
                </div>
              </div>
            </button>

            {/* 5. AI Cold Calling Dialer */}
            <button
              type="button"
              onClick={() => setActiveProduct('cold-dialer')}
              className={`w-full text-left px-3.5 py-3 rounded-2xl transition-all flex items-start gap-3 ${
                activeProduct === 'cold-dialer'
                  ? 'bg-gradient-to-r from-purple-700/15 to-violet-600/10 border border-purple-500/35 shadow-sm'
                  : 'hover:bg-white/60 border border-transparent'
              }`}
            >
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  activeProduct === 'cold-dialer'
                    ? 'bg-gradient-to-br from-purple-700 to-violet-700 text-white'
                    : 'bg-purple-700/10 text-purple-800'
                }`}
              >
                <PhoneOutgoing className="w-4 h-4" />
              </span>
              <div>
                <div className="text-xs font-black text-[#1e1b4b]">AI Cold Calling Dialer</div>
                <div className="text-[11px] font-medium text-purple-950/65">
                  Autonomous outbound qualification
                </div>
              </div>
            </button>
          </aside>

          {/* RIGHT WORKSPACE: CONTROLS STRIP + ACTIVE PRICING MATRIX */}
          <div className="lg:col-span-9 space-y-6">
            {/* Top Controls Strip: Billing Cycle + Country Selector (with Nepal!) + Team Size + Currency */}
            <div className="crystal-glass-box rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
              {/* Monthly / Yearly Toggle */}
              <div className="flex items-center gap-2.5">
                <div className="inline-flex rounded-2xl bg-white/75 border border-purple-200/80 p-1">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all ${
                      billingCycle === 'monthly'
                        ? 'bg-gradient-to-r from-purple-700 to-violet-700 text-white shadow-sm'
                        : 'text-purple-950/70 hover:text-[#1e1b4b]'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('yearly')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all ${
                      billingCycle === 'yearly'
                        ? 'bg-gradient-to-r from-purple-700 to-violet-700 text-white shadow-sm'
                        : 'text-purple-950/70 hover:text-[#1e1b4b]'
                    }`}
                  >
                    Yearly
                  </button>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 text-[11px] font-black">
                  Save 25% Yearly
                </span>
              </div>

              {/* Single Clean Scrollable Country Dropdown + Team Size */}
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-bold text-purple-950/75">
                  <Globe2 className="w-4 h-4 text-purple-700" />
                  <span>Country:</span>
                  <select
                    aria-label="Select Country"
                    value={country}
                    onChange={(e) => handleCountryChange(e.target.value as CountryCode)}
                    className="px-3 py-1.5 rounded-xl bg-white/90 border border-purple-300/70 text-xs font-black text-[#1e1b4b] outline-none focus:border-purple-700 max-w-[215px]"
                  >
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.label} ({c.defaultCurrency})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex items-center gap-1.5 text-xs font-bold text-purple-950/75">
                  <Users className="w-3.5 h-3.5 text-purple-700" />
                  <span>Team:</span>
                  {(['1-10', '11-50', '50+'] as TeamSize[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setTeamSize(sz)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all ${
                        teamSize === sz
                          ? 'bg-[#1e1b4b] text-white'
                          : 'bg-white/75 text-purple-900 border border-purple-200/70'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* ===============================================================
                TAB 1: AI BUSINESS PHONE & PBX (CORE SUITE / PRO COMMAND)
            =============================================================== */}
            {activeProduct === 'phone-pbx' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-black text-[#1e1b4b]">
                      {phoneSubTab === 'essential'
                        ? 'Core Suite — Smart Business Calling'
                        : 'Pro Command — Scaled Calling with AI Visibility'}
                    </h2>
                    <p className="text-xs sm:text-sm font-medium text-purple-950/70 mt-1">
                      {phoneSubTab === 'essential'
                        ? `Every plan includes a provisioned workspace with real AI voice capabilities (${teamSize} staff recommended).`
                        : 'Designed for high-volume desks needing conversational AI PBX, supervisor intercept, and lifetime CRM insights.'}
                    </p>
                  </div>
                </div>

                {/* 4-Column Pricing Matrix */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
                  {phonePlans.map((plan) => (
                    <div
                      key={plan.name}
                      className={`crystal-glass-box rounded-3xl p-5 flex flex-col justify-between space-y-5 relative ${
                        plan.popular
                          ? 'border-2 border-purple-600 shadow-[0_24px_55px_-12px_rgba(109,40,217,0.38)]'
                          : ''
                      }`}
                    >
                      {plan.popular && (
                        <span className="absolute -top-3 right-5 px-3 py-0.5 rounded-full bg-gradient-to-r from-purple-700 to-fuchsia-600 text-white text-[10px] font-black uppercase tracking-wider shadow-md">
                          Most Popular
                        </span>
                      )}

                      <div className="space-y-4">
                        <div>
                          <h3 className="text-lg font-black text-[#1e1b4b]">{plan.name}</h3>
                          <p className="text-[11px] font-semibold text-purple-950/65 mt-0.5">
                            {plan.subtitle}
                          </p>
                        </div>

                        <div>
                          <div className="text-3xl font-black text-[#1e1b4b] tracking-tight">
                            {formatConvertedPrice(plan.usdMonthly)}
                          </div>
                          <div className="text-[11px] font-bold text-purple-800 mt-0.5">
                            {plan.unitLabel}
                            {billingCycle === 'yearly' && plan.usdMonthly !== null ? ' • Billed Yearly' : ''}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            openTrial(
                              plan.ctaMode,
                              `${plan.name} • ${formatConvertedPrice(plan.usdMonthly)} (${CURRENCY_META[currency].badge}, ${billingCycle})`
                            )
                          }
                          className={`w-full py-2.5 rounded-2xl text-xs font-black transition-transform hover:scale-[1.02] ${
                            plan.popular || plan.usdMonthly === null
                              ? 'bg-gradient-to-r from-purple-700 to-violet-700 text-white shadow-[0_10px_24px_-6px_rgba(109,40,217,0.5)]'
                              : 'bg-white/90 border border-purple-400/50 text-purple-900 hover:bg-purple-700 hover:text-white'
                          }`}
                        >
                          {plan.ctaLabel}
                        </button>

                        {plan.inheritsLabel && (
                          <div className="px-3 py-1.5 rounded-xl bg-purple-700/8 border border-purple-500/20 text-[11px] font-extrabold text-purple-900 text-center">
                            {plan.inheritsLabel}
                          </div>
                        )}

                        <div className="space-y-3 pt-1">
                          {plan.groups.map((grp) => (
                            <div key={grp.groupTitle} className="space-y-1.5">
                              <div className="text-[10px] font-black uppercase tracking-wider text-purple-800/80">
                                {grp.groupTitle}
                              </div>
                              <ul className="space-y-1.5">
                                {grp.items.map((item) => {
                                  const showSocialIcons =
                                    item.toLowerCase().includes('omnichannel') ||
                                    item.toLowerCase().includes('whatsapp') ||
                                    item.toLowerCase().includes('social');
                                  return (
                                    <li key={item} className="space-y-1">
                                      <div className="flex items-start gap-2 text-[11px] font-semibold text-[#1e1b4b]">
                                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                        <span>{item}</span>
                                      </div>
                                      {showSocialIcons && (
                                        <div className="pl-5">
                                          <SocialChannelIconsRow size="sm" />
                                        </div>
                                      )}
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Pro Comparison Accordion + Enterprise Plan Card */}
                {phoneSubTab === 'pro' ? (
                  <div className="crystal-glass-box rounded-2xl p-4">
                    <button
                      type="button"
                      onClick={() => setCompareOpen((v) => !v)}
                      className="w-full flex items-center justify-between text-xs font-black text-purple-900"
                    >
                      <span>View full Pro Command feature comparison</span>
                      {compareOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                    {compareOpen && (
                      <div className="mt-4 pt-4 border-t border-purple-900/10 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-semibold text-[#1e1b4b]">
                        <div>• Bilingual Nepali/English Voice AI: All Pro Tiers</div>
                        <div>• AI PBX Spoken Department Routing: Gold &amp; Platinum</div>
                        <div>• 3-Way Supervisor Coaching &amp; SLA: Platinum &amp; Enterprise</div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="crystal-glass-box rounded-3xl p-6 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center bg-gradient-to-r from-purple-100/75 via-white/75 to-sky-100/60">
                      <div className="lg:col-span-5 space-y-3">
                        <span className="text-[11px] font-black uppercase tracking-wider text-purple-800">
                          Custom Governance
                        </span>
                        <h3 className="text-2xl font-black text-[#1e1b4b]">
                          Enterprise Institutional Plan — Talk to Us
                        </h3>
                        <p className="text-xs font-medium text-purple-950/75">
                          Built for municipalities, banks, hospitals, and 50+ seat organizations needing custom concurrency and dedicated SLAs.
                        </p>
                        <button
                          type="button"
                          onClick={() => openTrial('DEMO', `Enterprise Institutional Plan (${teamSize} staff, ${CURRENCY_META[currency].badge})`)}
                          className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black shadow-lg"
                        >
                          Contact Enterprise Sales
                        </button>
                      </div>
                      <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-semibold text-[#1e1b4b]">
                        {[
                          'Minimum 50+ Staff Extensions',
                          'Unlimited Priority SIP Routing',
                          'Service-Level Agreement (SLA)',
                          'WhatsApp Business API Included',
                          'Custom Multi-Department Onboarding',
                          'Dedicated Technical Account Manager',
                        ].map((pt) => (
                          <div key={pt} className="flex items-center gap-2">
                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>{pt}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="crystal-glass-box rounded-3xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div>
                        <h4 className="text-lg font-black text-[#1e1b4b]">
                          Need live supervisor control &amp; AI PBX switching?
                        </h4>
                        <p className="text-xs font-medium text-purple-950/70">
                          Upgrade seamlessly to Pro Command for 3-way whisper, AI caller scoring, and full voice-first switching.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPhoneSubTab('pro')}
                        className="px-5 py-2.5 rounded-2xl bg-purple-700 text-white text-xs font-black shrink-0 inline-flex items-center gap-1.5"
                      >
                        Compare Pro Command <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ===============================================================
                TAB 2: AI VOICE AGENTS (OUTCOME-BASED / AI RECEPTIONIST)
            =============================================================== */}
            {activeProduct === 'ai-agents' && (
              <div className="space-y-6">
                {agentSubTab === 'outcome' ? (
                  <div className="crystal-glass-box rounded-3xl p-6 sm:p-8 space-y-6">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                      <div className="lg:col-span-6 space-y-4">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-700/12 text-purple-900 text-[11px] font-black">
                          <Sparkles className="w-3.5 h-3.5" /> Outcome-Based Voice AI
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black text-[#1e1b4b]">
                          Pay Per Qualified Outcome &amp; Booked Demo
                        </h2>
                        <p className="text-xs sm:text-sm font-medium text-purple-950/75 leading-relaxed">
                          Deploy Nexus Voice AI agents that answer or dial prospects in seconds, qualify intent in Nepali or English, and book meetings straight into Customer 360° CRM.
                        </p>
                        <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-900 text-xs font-extrabold">
                          Concurrent AI Outreach + Verified Booked Outcomes = Transparent Outcome Billing
                        </div>
                        <button
                          type="button"
                          onClick={() => openTrial('DEMO', `Outcome-Based Voice AI Pilot (${CURRENCY_META[currency].badge})`)}
                          className="px-6 py-3 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs sm:text-sm font-black shadow-lg"
                        >
                          Request Outcome AI Pilot
                        </button>
                      </div>

                      {/* Crystal Visual Preview Card */}
                      <div className="lg:col-span-6 rounded-3xl bg-gradient-to-br from-[#1b1245] via-[#31156e] to-[#1e1b4b] p-6 text-white space-y-4 shadow-xl border border-white/30">
                        <div className="flex items-center justify-between text-xs">
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 font-black">
                            PAY PER VERIFIED OUTCOME
                          </span>
                          <span className="text-purple-200 font-bold">Live Metric</span>
                        </div>
                        <div className="text-center py-3">
                          <div className="text-4xl font-black">36</div>
                          <div className="text-xs text-purple-200 font-semibold mt-1">
                            Qualified Meetings Booked Automatically
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
                          <div className="rounded-xl bg-white/10 p-2.5">Lead Queued</div>
                          <div className="rounded-xl bg-purple-600/60 p-2.5">AI Qualified</div>
                          <div className="rounded-xl bg-emerald-500/25 p-2.5">Demo Booked</div>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                      {[
                        {
                          step: '1',
                          title: 'Custom Knowledge Training',
                          desc: 'Configured directly around your institutional policies, scripts, and objection guides.',
                        },
                        {
                          step: '2',
                          title: '24/7 First-Ring Qualification',
                          desc: 'Calls leads back within seconds, answers inquiries, and books verified follow-ups.',
                        },
                        {
                          step: '3',
                          title: 'Pay Only for Results',
                          desc: 'Zero rigid retainers — transparent CRM timeline audit of every completed call.',
                        },
                      ].map((box) => (
                        <div key={box.step} className="rounded-2xl bg-white/75 border border-white/95 p-4 space-y-1.5">
                          <span className="inline-flex w-6 h-6 rounded-full bg-purple-700 text-white text-xs font-black items-center justify-center">
                            {box.step}
                          </span>
                          <h3 className="text-xs font-black text-[#1e1b4b]">{box.title}</h3>
                          <p className="text-[11px] font-medium text-purple-950/70">{box.desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="crystal-glass-box rounded-3xl p-6 sm:p-8 space-y-6">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-purple-900/10">
                      <div className="space-y-2 max-w-xl">
                        <h2 className="text-2xl font-black text-[#1e1b4b]">AI Business Receptionist</h2>
                        <div className="text-purple-700 font-extrabold text-sm">
                          24/7 First-Ring Inbound Desk — Nepali &amp; English
                        </div>
                        <p className="text-xs sm:text-sm font-medium text-purple-950/75">
                          Answers every inbound call naturally, books appointments into CRM, and transfers urgent callers live to online staff extensions.
                        </p>
                      </div>
                      <div className="space-y-2 text-left md:text-right shrink-0">
                        <div className="text-4xl font-black text-[#1e1b4b]">
                          {formatConvertedPrice(45)}
                          <span className="text-xs font-bold text-purple-800 ml-1">/assistant/mo</span>
                        </div>
                        <div className="text-[11px] font-bold text-emerald-700">
                          Includes 1,000 AI Voice Minutes + 3 Concurrent Lines
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openTrial(
                              'FREE_TRIAL',
                              `AI Business Receptionist • ${formatConvertedPrice(45)}/mo (${CURRENCY_META[currency].badge}, ${billingCycle})`
                            )
                          }
                          className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black shadow-lg"
                        >
                          Start 10-Day Trial
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                      {[
                        {
                          title: 'CALL HANDLING',
                          items: [
                            'Understands spoken Nepali & English',
                            '24/7 First-Ring Receptionist Availability',
                            'Live Handoff to Office Extensions',
                            'Spam & Do-Not-Call Screening',
                          ],
                        },
                        {
                          title: 'CRM & ANALYTICS',
                          items: [
                            'Full Voice-to-Text Transcripts',
                            'Instant AI Summary in Customer CRM',
                            'Auto-Create Follow-Up Tickets',
                            'Isolated Multi-Tenant Security',
                          ],
                        },
                        {
                          title: 'AUTOMATION',
                          items: [
                            'Appointment & Callback Booking',
                            'Voicemail Capture & Transcripts',
                            'After-Hours Knowledge Base Q&A',
                            'Custom Intent Branching Rules',
                          ],
                        },
                      ].map((col) => (
                        <div key={col.title} className="space-y-2.5">
                          <div className="text-[10px] font-black uppercase tracking-wider text-purple-800">
                            {col.title}
                          </div>
                          <ul className="space-y-2 font-semibold text-[#1e1b4b]">
                            {col.items.map((item) => (
                              <li key={item} className="flex items-start gap-2">
                                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ===============================================================
                TAB 3: OMNICHANNEL INBOX & CRM (NO FREE TIER)
            =============================================================== */}
            {activeProduct === 'omnichannel' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-black text-[#1e1b4b]">
                    One Unified Inbox for Voice, WhatsApp &amp; Social Customers
                  </h2>
                  <p className="text-xs sm:text-sm font-medium text-purple-950/70 mt-1">
                    Every tier starts with real customer CRM sync — no fragmented free trial inbox limits.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
                  {OMNICHANNEL_PLANS.map((plan) => (
                    <div
                      key={plan.name}
                      className={`crystal-glass-box rounded-3xl p-5 flex flex-col justify-between space-y-4 relative ${
                        plan.popular ? 'border-2 border-purple-600 shadow-xl' : ''
                      }`}
                    >
                      {plan.popular && (
                        <span className="absolute -top-3 right-5 px-3 py-0.5 rounded-full bg-gradient-to-r from-purple-700 to-fuchsia-600 text-white text-[10px] font-black uppercase">
                          Popular
                        </span>
                      )}
                      <div className="space-y-4">
                        <div>
                          <h3 className="text-lg font-black text-[#1e1b4b]">{plan.name}</h3>
                          <p className="text-[11px] font-semibold text-purple-950/65">{plan.subtitle}</p>
                        </div>
                        <div>
                          <div className="text-3xl font-black text-[#1e1b4b]">
                            {formatConvertedPrice(plan.usdMonthly)}
                          </div>
                          <div className="text-[11px] font-bold text-purple-800">{plan.unitLabel}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openTrial(
                              plan.ctaMode,
                              `${plan.name} • ${formatConvertedPrice(plan.usdMonthly)} (${CURRENCY_META[currency].badge}, ${billingCycle})`
                            )
                          }
                          className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black shadow-md"
                        >
                          {plan.ctaLabel}
                        </button>
                        <div className="flex justify-center py-1">
                          <SocialChannelIconsRow size="md" />
                        </div>
                        {plan.inheritsLabel && (
                          <div className="px-3 py-1 rounded-xl bg-purple-700/8 text-[11px] font-bold text-purple-900 text-center">
                            {plan.inheritsLabel}
                          </div>
                        )}
                        {plan.groups.map((grp) => (
                          <ul key={grp.groupTitle} className="space-y-1.5 pt-1">
                            {grp.items.map((item) => {
                              const showSocialIcons =
                                item.toLowerCase().includes('omnichannel') ||
                                item.toLowerCase().includes('social') ||
                                item.toLowerCase().includes('instagram') ||
                                item.toLowerCase().includes('messenger');
                              return (
                                <li key={item} className="space-y-1">
                                  <div className="flex items-start gap-2 text-[11px] font-semibold text-[#1e1b4b]">
                                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                    <span>{item}</span>
                                  </div>
                                  {showSocialIcons && (
                                    <div className="pl-5">
                                      <SocialChannelIconsRow size="sm" />
                                    </div>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ===============================================================
                TAB 4: WEBSITE VOICE AI & WHATSAPP BUSINESS API
            =============================================================== */}
            {activeProduct === 'website-whatsapp' && (
              <div className="crystal-glass-box rounded-3xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-6 space-y-5">
                  <div>
                    <h2 className="text-2xl font-black text-[#1e1b4b]">
                      Website Voice AI &amp; WhatsApp Business Messaging
                    </h2>
                    <p className="text-xs sm:text-sm font-medium text-purple-950/75 mt-1">
                      Engage website visitors by microphone or text and connect verified WhatsApp Business conversations directly into Customer 360° CRM.
                    </p>
                  </div>

                  <div>
                    <div className="text-4xl font-black text-[#1e1b4b]">
                      {formatConvertedPrice(22)}
                      <span className="text-xs font-bold text-purple-800 ml-1">/channel/mo</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      openTrial(
                        'FREE_TRIAL',
                        `Website AI & WhatsApp • ${formatConvertedPrice(22)}/ch/mo (${CURRENCY_META[currency].badge}, ${billingCycle})`
                      )
                    }
                    className="px-6 py-3 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs sm:text-sm font-black shadow-lg"
                  >
                    Start Website &amp; WhatsApp Trial
                  </button>

                  <div className="grid grid-cols-2 gap-2.5 text-xs font-semibold text-[#1e1b4b] pt-2">
                    {[
                      'Voice + Text Website Widget',
                      'WhatsApp Broadcast & API',
                      'Smart Guided Page Links',
                      'Instant Lead Capture to CRM',
                      'AI Ticket Auto-Creation',
                      'Multi-Language Nepali / EN',
                    ].map((pt) => (
                      <div key={pt} className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{pt}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Crystal UI Preview Card */}
                <div className="lg:col-span-6 rounded-3xl bg-gradient-to-br from-[#2e1065] via-[#4c1d95] to-[#1e1b4b] p-6 text-white space-y-4 shadow-xl">
                  <div className="flex items-center justify-between text-xs font-black">
                    <span className="flex items-center gap-2">
                      <Bot className="w-4 h-4 text-purple-300" /> Nexus Web + WhatsApp Console
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 text-[10px]">
                      ● 24/7 ONLINE
                    </span>
                  </div>
                  <div className="rounded-2xl bg-white/10 border border-white/20 p-4 space-y-2 text-xs">
                    <div className="font-bold text-purple-200">Visitor Inquiry (Voice Mode)</div>
                    <div>&ldquo;Can you share NPR pricing for our municipality extensions?&rdquo;</div>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1 rounded-xl bg-white/10 p-3 text-center">
                      <div className="text-xl font-black">182</div>
                      <div className="text-[10px] text-purple-200">Resolved Chats</div>
                    </div>
                    <div className="flex-1 rounded-xl bg-white/10 p-3 text-center">
                      <div className="text-xl font-black flex items-center justify-center gap-1">
                        <Mic className="w-4 h-4 text-sky-300" /> Live
                      </div>
                      <div className="text-[10px] text-purple-200">Voice Concierge</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ===============================================================
                TAB 5: AI COLD CALLING & PARALLEL DIALER
            =============================================================== */}
            {activeProduct === 'cold-dialer' && (
              <div className="space-y-6">
                <div className="crystal-glass-box rounded-3xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {[
                      {
                        name: 'Starter Dialer',
                        usd: 35,
                        items: [
                          'Up to 3 Concurrent Outbound Lines',
                          'Smart DID Caller ID Selection',
                          'CSV & CRM Contact Import',
                          'DNC One-Click Exclusion',
                        ],
                      },
                      {
                        name: 'Autonomous Batch AI',
                        usd: 149,
                        popular: true,
                        items: [
                          'Full AI Nepali & English Pitch Studio',
                          'Parallel High-Concurrency Dialing',
                          'Hot-Lead Live Transfer to Extensions',
                          'Auto-CRM Outcome & Transcript Sync',
                        ],
                      },
                    ].map((card) => (
                      <div
                        key={card.name}
                        className={`rounded-3xl bg-white/80 border p-5 space-y-4 ${
                          card.popular ? 'border-purple-600 shadow-lg' : 'border-purple-200'
                        }`}
                      >
                        <div>
                          <h3 className="text-lg font-black text-[#1e1b4b]">{card.name}</h3>
                          <div className="text-3xl font-black text-[#1e1b4b] mt-2">
                            {formatConvertedPrice(card.usd)}
                          </div>
                          <div className="text-[11px] font-bold text-purple-800">Per Seat / Month</div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openTrial(
                              'FREE_TRIAL',
                              `${card.name} • ${formatConvertedPrice(card.usd)}/seat/mo (${CURRENCY_META[currency].badge}, ${billingCycle})`
                            )
                          }
                          className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black shadow-md"
                        >
                          Launch Outbound Trial
                        </button>
                        <ul className="space-y-2 text-[11px] font-semibold text-[#1e1b4b]">
                          {card.items.map((pt) => (
                            <li key={pt} className="flex items-start gap-2">
                              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  {/* Right Crystal Outbound Dialer Visual */}
                  <div className="lg:col-span-5 rounded-3xl bg-gradient-to-br from-[#170f3d] to-[#3b1578] text-white p-6 space-y-4 shadow-xl">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black uppercase tracking-wider text-purple-200">
                        AI Cold Calling Engine
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 text-[10px] font-black">
                        ACTIVE BATCH
                      </span>
                    </div>
                    <div className="space-y-2 text-xs">
                      {[
                        { lead: 'Sita K. • Kathmandu', tag: 'HOT LEAD → EXT 101', color: 'bg-emerald-500/25 text-emerald-200' },
                        { lead: 'Ramesh T. • Pokhara', tag: 'CALLBACK BOOKED', color: 'bg-sky-500/25 text-sky-200' },
                        { lead: 'Hari P. • Lalitpur', tag: 'DNC TAGGED', color: 'bg-rose-500/25 text-rose-200' },
                      ].map((row) => (
                        <div
                          key={row.lead}
                          className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 flex items-center justify-between gap-2"
                        >
                          <span className="font-bold truncate">{row.lead}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-black shrink-0 ${row.color}`}>
                            {row.tag}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      title: 'Concurrency Pacing',
                      desc: 'Scale parallel AI outreach safely inside your organization provisioned SIP channels.',
                      icon: Zap,
                    },
                    {
                      title: 'Smart Voicemail & DNC Detection',
                      desc: 'Automatically classifies Hot Leads, Callbacks, No Answers, and respects opt-out DNC rules.',
                      icon: ShieldCheck,
                    },
                    {
                      title: 'Nepal & Global Timezone Windows',
                      desc: 'Schedule outreach batches strictly during authorized business calling windows.',
                      icon: Plus,
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.title} className="crystal-glass-box rounded-2xl p-5 space-y-2">
                        <span className="w-8 h-8 rounded-xl bg-purple-700/12 text-purple-800 flex items-center justify-center">
                          <Icon className="w-4 h-4" />
                        </span>
                        <h3 className="text-sm font-black text-[#1e1b4b]">{item.title}</h3>
                        <p className="text-xs font-medium text-purple-950/70">{item.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* =================================================================
            DEDICATED 3 AI AUTOMATION FEATURE SUITES (CRYSTAL PRICING)
            Website Voice AI Chatbot, Phone AI Receptionist (+ web), Outbound AI Caller
        ================================================================= */}
        <section className="space-y-8 pt-6 border-t border-purple-900/10">
          <div className="text-center max-w-3xl mx-auto space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full crystal-glass-box text-[11px] font-black uppercase tracking-wider text-purple-900">
              <Sparkles className="w-3.5 h-3.5 text-purple-700" />
              Dedicated Voice &amp; Web AI Suites
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#1e1b4b]">
              Modular AI Suite Packages ({currency})
            </h2>
            <p className="text-xs sm:text-sm font-medium text-purple-950/75">
              All three specialized AI automation suites convert dynamically based on your selected Country currency ({currency}).
            </p>
          </div>

          {/* SUITE A: Website Voice AI Chatbot */}
          <div className="crystal-glass-box rounded-[2rem] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-purple-900/10 pb-4">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-purple-700 to-violet-700 text-white flex items-center justify-center shrink-0 shadow-md">
                  <MessageCircle className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-[#1e1b4b]">
                    Website Voice AI Chatbot
                  </h3>
                  <p className="text-xs font-medium text-purple-950/70">
                    Interactive Voice + Text website widget with instant CRM lead capture and guided page routing.
                  </p>
                </div>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <div className="text-[10px] font-black uppercase tracking-wider text-purple-700">
                  Starting From
                </div>
                <div className="text-2xl font-black text-[#1e1b4b]">
                  {formatConvertedPrice(49)}
                  <span className="text-xs font-bold text-purple-800 ml-1">/mo</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  tier: 'STARTER',
                  usd: 49,
                  features: [
                    '1 AI Website Concierge Bot',
                    'Real-Time Voice + Chat Widget',
                    'Knowledge Base FAQ Answers',
                    'CRM Contact Capture',
                    'Monthly Reports & Logs',
                  ],
                  cta: 'Request Setup',
                  mode: 'FREE_TRIAL' as const,
                },
                {
                  tier: 'STANDARD',
                  usd: 175,
                  popular: true,
                  features: [
                    '350 Voice + Chat Sessions / mo',
                    'Automated Lead Qualification',
                    'Nepali & English Bilingual AI',
                    'Guided Page Link Suggestions',
                    'Priority Webhook & CRM Sync',
                  ],
                  cta: 'Request Setup',
                  mode: 'FREE_TRIAL' as const,
                },
                {
                  tier: 'BUSINESS',
                  usd: 385,
                  features: [
                    '1,000+ Monthly Sessions',
                    'Multi-Brand / Multi-Domain Support',
                    'Live Extension Callback Trigger',
                    'Custom Branding & Prompts',
                    'Dedicated Account Review',
                  ],
                  cta: 'Request Setup',
                  mode: 'FREE_TRIAL' as const,
                },
                {
                  tier: 'CUSTOM SCALE',
                  usd: null,
                  features: [
                    'Higher Monthly Conversation Volume',
                    'Custom Data Retention & Security',
                    'Full White-Label Deployment',
                    'API & Enterprise Integrations',
                    '24/7 Priority Technical SLA',
                  ],
                  cta: "Let's Talk",
                  mode: 'DEMO' as const,
                },
              ].map((card) => (
                <div
                  key={card.tier}
                  className={`rounded-2xl p-5 flex flex-col justify-between space-y-4 relative ${
                    card.popular
                      ? 'bg-white/95 border-2 border-purple-600 shadow-[0_18px_40px_-10px_rgba(109,40,217,0.3)]'
                      : 'bg-white/75 border border-white/95'
                  }`}
                >
                  {card.popular && (
                    <span className="absolute -top-2.5 left-4 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-purple-700 to-violet-700 text-white text-[9px] font-black uppercase">
                      Most Popular
                    </span>
                  )}
                  <div className="space-y-3">
                    <div className="text-[10px] font-black uppercase tracking-wider text-purple-800">
                      {card.tier}
                    </div>
                    <div className="text-2xl font-black text-[#1e1b4b]">
                      {card.usd !== null ? (
                        <>
                          {formatConvertedPrice(card.usd)}
                          <span className="text-xs font-bold text-purple-800 ml-1">/mo</span>
                        </>
                      ) : (
                        'Let’s Talk'
                      )}
                    </div>
                    <ul className="space-y-1.5 text-[11px] font-semibold text-[#1e1b4b]">
                      {card.features.map((f) => (
                        <li key={f} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openTrial(
                        card.mode,
                        `${card.tier} • ${card.usd !== null ? `${formatConvertedPrice(card.usd)}/mo` : "Let's Talk"} (${CURRENCY_META[currency].badge}, ${billingCycle})`
                      )
                    }
                    className={`w-full py-2 rounded-xl text-xs font-black transition-all ${
                      card.popular
                        ? 'bg-gradient-to-r from-purple-700 to-violet-700 text-white shadow-md'
                        : 'bg-white border border-purple-300 text-purple-900 hover:bg-purple-700 hover:text-white'
                    }`}
                  >
                    {card.cta}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* SUITE B: Phone AI Business Receptionist (+ web) */}
          <div className="crystal-glass-box rounded-[2rem] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-purple-900/10 pb-4">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shrink-0 shadow-md">
                  <Headphones className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-[#1e1b4b]">
                    Phone AI Business Receptionist (+ Web)
                  </h3>
                  <p className="text-xs font-medium text-purple-950/70">
                    24/7 First-Ring inbound voice receptionist + web widget fallback, appointment booking &amp; extension handoff.
                  </p>
                </div>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <div className="text-[10px] font-black uppercase tracking-wider text-purple-700">
                  Starting From
                </div>
                <div className="text-2xl font-black text-[#1e1b4b]">
                  {formatConvertedPrice(49)}
                  <span className="text-xs font-bold text-purple-800 ml-1">/mo</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  tier: 'STARTER DESK',
                  usd: 49,
                  features: [
                    '500 Inbound AI Minutes Included',
                    '24/7 Business Receptionist + Web',
                    'Bilingual Nepali & English Voice',
                    'Smart Extension Transfer',
                    'Auto-CRM Summary Notes',
                  ],
                  cta: 'Request Setup',
                  mode: 'FREE_TRIAL' as const,
                },
                {
                  tier: 'STANDARD PRO',
                  usd: 175,
                  popular: true,
                  features: [
                    '1,800 Voice Minutes / mo',
                    'Concurrent Multi-Caller Handling',
                    'Calendar & Callback Booking',
                    'Urgent Ticket Escalation',
                    'Mobile Fallback Routing',
                  ],
                  cta: 'Request Setup',
                  mode: 'FREE_TRIAL' as const,
                },
                {
                  tier: 'BUSINESS SUITE',
                  usd: 385,
                  features: [
                    '4,500+ Voice Minutes / mo',
                    'Dedicated AI PBX Intent Menus',
                    'Multiple Office Branches',
                    'Full Transcript Archive',
                    'Custom Workflow Integrations',
                  ],
                  cta: 'Request Setup',
                  mode: 'FREE_TRIAL' as const,
                },
                {
                  tier: 'ENTERPRISE DESK',
                  usd: null,
                  features: [
                    'Custom High-Volume Minutes',
                    'Dedicated SIP Trunk Channels',
                    'Custom Compliance Controls',
                    'Multi-Department Directory',
                    'Priority Engineering Support',
                  ],
                  cta: "Let's Talk",
                  mode: 'DEMO' as const,
                },
              ].map((card) => (
                <div
                  key={card.tier}
                  className={`rounded-2xl p-5 flex flex-col justify-between space-y-4 relative ${
                    card.popular
                      ? 'bg-white/95 border-2 border-purple-600 shadow-[0_18px_40px_-10px_rgba(109,40,217,0.3)]'
                      : 'bg-white/75 border border-white/95'
                  }`}
                >
                  {card.popular && (
                    <span className="absolute -top-2.5 left-4 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-purple-700 to-violet-700 text-white text-[9px] font-black uppercase">
                      Most Popular
                    </span>
                  )}
                  <div className="space-y-3">
                    <div className="text-[10px] font-black uppercase tracking-wider text-purple-800">
                      {card.tier}
                    </div>
                    <div className="text-2xl font-black text-[#1e1b4b]">
                      {card.usd !== null ? (
                        <>
                          {formatConvertedPrice(card.usd)}
                          <span className="text-xs font-bold text-purple-800 ml-1">/mo</span>
                        </>
                      ) : (
                        'Let’s Talk'
                      )}
                    </div>
                    <ul className="space-y-1.5 text-[11px] font-semibold text-[#1e1b4b]">
                      {card.features.map((f) => (
                        <li key={f} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openTrial(
                        card.mode,
                        `${card.tier} • ${card.usd !== null ? `${formatConvertedPrice(card.usd)}/mo` : "Let's Talk"} (${CURRENCY_META[currency].badge}, ${billingCycle})`
                      )
                    }
                    className={`w-full py-2 rounded-xl text-xs font-black transition-all ${
                      card.popular
                        ? 'bg-gradient-to-r from-purple-700 to-violet-700 text-white shadow-md'
                        : 'bg-white border border-purple-300 text-purple-900 hover:bg-purple-700 hover:text-white'
                    }`}
                  >
                    {card.cta}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* SUITE C: Outbound Phone AI Caller (AI Cold Calling Campaigns) */}
          <div className="crystal-glass-box rounded-[2rem] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-purple-900/10 pb-4">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-fuchsia-600 to-purple-800 text-white flex items-center justify-center shrink-0 shadow-md">
                  <PhoneOutgoing className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-[#1e1b4b]">
                    Outbound Phone AI Caller
                  </h3>
                  <p className="text-xs font-medium text-purple-950/70">
                    Autonomous outbound follow-up, qualification campaigns, live hot-lead handoff &amp; DNC management.
                  </p>
                </div>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <div className="text-[10px] font-black uppercase tracking-wider text-purple-700">
                  Starting From
                </div>
                <div className="text-2xl font-black text-[#1e1b4b]">
                  {formatConvertedPrice(500)}
                  <span className="text-xs font-bold text-purple-800 ml-1">/mo</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  tier: 'GROWTH OUTREACH',
                  usd: 500,
                  popular: true,
                  features: [
                    'Up to 2,500 Automated Calls / mo',
                    'CSV & CRM Contact Batch Import',
                    'AI Pitch Studio + Objection Rules',
                    'Live Hot-Lead Transfer to Ext 101',
                    'Auto DNC & Outcome Tagging',
                  ],
                  cta: 'Request Setup',
                  mode: 'FREE_TRIAL' as const,
                },
                {
                  tier: 'HIGH-VOLUME SCALE',
                  usd: 1250,
                  features: [
                    'Up to 7,500 Automated Calls / mo',
                    'Parallel Multi-Line Concurrency',
                    'Custom Campaign Playbooks',
                    'Full Transcripts & CRM Sync',
                    'Dedicated Campaign Optimization',
                  ],
                  cta: 'Request Setup',
                  mode: 'FREE_TRIAL' as const,
                },
                {
                  tier: 'ENTERPRISE CAMPAIGNS',
                  usd: null,
                  features: [
                    '10,000+ Monthly Outbound Calls',
                    'Dedicated High-Capacity SIP Pool',
                    'Multi-Branch Governance & SLAs',
                    'Custom API & Sheet Pipelines',
                    'Dedicated Solutions Architect',
                  ],
                  cta: "Let's Talk",
                  mode: 'DEMO' as const,
                },
              ].map((card) => (
                <div
                  key={card.tier}
                  className={`rounded-2xl p-5 flex flex-col justify-between space-y-4 relative ${
                    card.popular
                      ? 'bg-white/95 border-2 border-purple-600 shadow-[0_18px_40px_-10px_rgba(109,40,217,0.3)]'
                      : 'bg-white/75 border border-white/95'
                  }`}
                >
                  {card.popular && (
                    <span className="absolute -top-2.5 left-4 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-purple-700 to-violet-700 text-white text-[9px] font-black uppercase">
                      Most Popular
                    </span>
                  )}
                  <div className="space-y-3">
                    <div className="text-[10px] font-black uppercase tracking-wider text-purple-800">
                      {card.tier}
                    </div>
                    <div className="text-2xl font-black text-[#1e1b4b]">
                      {card.usd !== null ? (
                        <>
                          {formatConvertedPrice(card.usd)}
                          <span className="text-xs font-bold text-purple-800 ml-1">/mo</span>
                        </>
                      ) : (
                        'Let’s Talk'
                      )}
                    </div>
                    <ul className="space-y-1.5 text-[11px] font-semibold text-[#1e1b4b]">
                      {card.features.map((f) => (
                        <li key={f} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openTrial(
                        card.mode,
                        `${card.tier} • ${card.usd !== null ? `${formatConvertedPrice(card.usd)}/mo` : "Let's Talk"} (${CURRENCY_META[currency].badge}, ${billingCycle})`
                      )
                    }
                    className={`w-full py-2 rounded-xl text-xs font-black transition-all ${
                      card.popular
                        ? 'bg-gradient-to-r from-purple-700 to-violet-700 text-white shadow-md'
                        : 'bg-white border border-purple-300 text-purple-900 hover:bg-purple-700 hover:text-white'
                    }`}
                  >
                    {card.cta}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <NexusCopyrightFooter variant="public" />

      <OfficialTrialDialog
        mode={trialMode}
        open={trialOpen}
        selectedPlanSummary={selectedPlanSummary}
        onClose={() => setTrialOpen(false)}
      />
    </div>
  );
}
