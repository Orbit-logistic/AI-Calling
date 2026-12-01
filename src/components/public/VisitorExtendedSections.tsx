'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Building2,
  CheckCircle2,
  Headphones,
  Layers,
  Mic,
  Pause,
  PhoneCall,
  PhoneForwarded,
  PhoneOff,
  PhoneOutgoing,
  Play,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
  Zap,
} from 'lucide-react';

interface ExtendedSectionsProps {
  onOpenTrial: (mode: 'FREE_TRIAL' | 'DEMO') => void;
}

const CAPABILITY_TABS = [
  {
    id: 'phone-desk',
    label: 'Business Phone Desk',
    icon: PhoneCall,
    completed: 329,
    inbound: 101,
    outbound: 228,
    bars: [
      { day: 'Mon', out: 56, inb: 28 },
      { day: 'Tue', out: 48, inb: 32 },
      { day: 'Wed', out: 64, inb: 34 },
      { day: 'Thu', out: 68, inb: 30 },
      { day: 'Fri', out: 52, inb: 29 },
      { day: 'Sat', out: 41, inb: 22 },
    ],
    callerName: 'Aarav Sharma',
    callerStatus: 'On Call • Ext 101',
    href: '/products/business-phone-system',
  },
  {
    id: 'extensions',
    label: 'Office Extensions & Groups',
    icon: Headphones,
    completed: 418,
    inbound: 264,
    outbound: 154,
    bars: [
      { day: 'Mon', out: 38, inb: 54 },
      { day: 'Tue', out: 44, inb: 60 },
      { day: 'Wed', out: 41, inb: 66 },
      { day: 'Thu', out: 49, inb: 58 },
      { day: 'Fri', out: 46, inb: 52 },
      { day: 'Sat', out: 29, inb: 38 },
    ],
    callerName: 'Sita Gurung',
    callerStatus: 'Support Desk 102',
    href: '/products/smart-office-extensions',
  },
  {
    id: 'cold-dialer',
    label: 'AI Cold Calling Dialer',
    icon: PhoneOutgoing,
    completed: 612,
    inbound: 84,
    outbound: 528,
    bars: [
      { day: 'Mon', out: 78, inb: 14 },
      { day: 'Tue', out: 84, inb: 16 },
      { day: 'Wed', out: 72, inb: 12 },
      { day: 'Thu', out: 88, inb: 18 },
      { day: 'Fri', out: 79, inb: 15 },
      { day: 'Sat', out: 54, inb: 9 },
    ],
    callerName: 'Ramesh Thapa',
    callerStatus: 'Hot Lead Transfer',
    href: '/products/ai-cold-calling',
  },
  {
    id: 'omnichannel',
    label: 'Omnichannel Inbox',
    icon: Layers,
    completed: 510,
    inbound: 342,
    outbound: 168,
    bars: [
      { day: 'Mon', out: 34, inb: 62 },
      { day: 'Tue', out: 39, inb: 68 },
      { day: 'Wed', out: 44, inb: 74 },
      { day: 'Thu', out: 37, inb: 70 },
      { day: 'Fri', out: 42, inb: 66 },
      { day: 'Sat', out: 28, inb: 48 },
    ],
    callerName: 'Nisha Shrestha',
    callerStatus: 'WhatsApp + Voice',
    href: '/products/omnichannel-inbox',
  },
  {
    id: 'receptionist',
    label: '24/7 Voice Receptionist',
    icon: Bot,
    completed: 486,
    inbound: 412,
    outbound: 74,
    bars: [
      { day: 'Mon', out: 18, inb: 74 },
      { day: 'Tue', out: 14, inb: 82 },
      { day: 'Wed', out: 20, inb: 79 },
      { day: 'Thu', out: 16, inb: 85 },
      { day: 'Fri', out: 19, inb: 76 },
      { day: 'Sat', out: 12, inb: 64 },
    ],
    callerName: 'Ward 04 Citizen Desk',
    callerStatus: 'Nepali AI Active',
    href: '/products/outcome-based-voice-agents',
  },
  {
    id: 'call-flow',
    label: 'Visual Call Flow Studio',
    icon: Workflow,
    completed: 294,
    inbound: 190,
    outbound: 104,
    bars: [
      { day: 'Mon', out: 26, inb: 48 },
      { day: 'Tue', out: 29, inb: 52 },
      { day: 'Wed', out: 34, inb: 55 },
      { day: 'Thu', out: 31, inb: 49 },
      { day: 'Fri', out: 28, inb: 46 },
      { day: 'Sat', out: 20, inb: 32 },
    ],
    callerName: 'Main Helpdesk IVR',
    callerStatus: 'Flow Verified',
    href: '/products/visual-call-flow-studio',
  },
  {
    id: 'crm-copilot',
    label: 'AI Auto-CRM Copilot',
    icon: Users,
    completed: 378,
    inbound: 204,
    outbound: 174,
    bars: [
      { day: 'Mon', out: 42, inb: 45 },
      { day: 'Tue', out: 46, inb: 48 },
      { day: 'Wed', out: 51, inb: 52 },
      { day: 'Thu', out: 48, inb: 50 },
      { day: 'Fri', out: 45, inb: 46 },
      { day: 'Sat', out: 30, inb: 34 },
    ],
    callerName: 'Prakash Adhikari',
    callerStatus: '360° Synced',
    href: '/products/customer-360-crm',
  },
];

const PLAN_CATEGORY_TABS = [
  { id: 'voice', label: 'Voice & Extensions' },
  { id: 'cold', label: 'AI Cold Calling' },
  { id: 'omni', label: 'Omnichannel Hub' },
  { id: 'crm', label: 'Customer 360°' },
];

const PLAN_TIERS = [
  {
    id: 'sandbox',
    name: 'Starter Sandbox',
    subtitle: 'Ideal for initial pilot testing',
    priceTag: 'Official Trial',
    desc: 'Activate an official institutional workspace, test bilingual voice calls, and connect core desk extensions.',
    perks: ['Dedicated Organization Space', 'Nepali & English AI Voice', 'Up to 5 Desk Extensions', 'Live Call Transcripts'],
  },
  {
    id: 'growth',
    name: 'Growth Team',
    subtitle: 'For clinics & growing offices',
    priceTag: 'Flexible Scale',
    desc: 'Automate inbound reception, mobile fallback forwarding, and Customer 360° follow-ups effortlessly.',
    perks: ['Smart Extension Routing', 'Mobile Fallback Forwarding', 'Customer 360° CRM & Tickets', 'Visual Voicemail Alerts'],
  },
  {
    id: 'professional',
    name: 'Professional Desk',
    subtitle: 'Complete outreach & AI suite',
    priceTag: 'Most Popular',
    popular: true,
    desc: 'Full Voice AI automation paired with AI Cold Calling campaigns, Hot-Lead transfer, and Omnichannel Inbox.',
    perks: ['Unlimited Office Extensions', 'AI Cold Calling & Batch Dialer', 'AI Auto-CRM Copilot & Sync', 'WhatsApp, IG & Messenger Hub'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise Scale',
    subtitle: 'Municipalities & multi-branch',
    priceTag: 'Custom SLA',
    desc: 'High concurrent channel capacity, strict governance isolation, 3-way supervisor intercept, and dedicated onboarding.',
    perks: ['High-Concurrency Channels', '3-Way Supervisor Monitor', 'Custom Knowledge Base Vault', 'Dedicated SLA & Onboarding'],
  },
];

const STAGE_DATA = {
  growing: {
    id: 'growing' as const,
    cardTitle: 'Growing Offices',
    cardSub: '1–50 staff',
    badge: '1–50 STAFF • AGILE OFFICES',
    heading: 'Growing Offices',
    desc: 'Get your business phone & AI receptionist running in minutes — no dedicated IT team required.',
    checks: ['Rapid Cloud Setup', 'Flexible Institutional Plans', 'Nepali & EN Voice Calling', 'Official Sandbox Trial'],
    primaryCta: 'Start Free Trial',
    primaryMode: 'FREE_TRIAL' as const,
    secondaryCta: 'See Plans',
    secondaryHref: '/pricing',
    whyHeading: 'WHY NEXUS FOR GROWING OFFICES',
    whyItems: [
      { title: 'Live in minutes', desc: 'Operate cleanly from your browser and office desks with zero hardware clutter.' },
      { title: 'Add desks as you hire', desc: 'Assign new numbered extensions and fallback mobiles anytime your staff grows.' },
      { title: "Let AI answer when you're busy", desc: 'Digital assistants handle routine inquiries and schedule CRM callbacks while teams focus.' },
    ],
  },
  mid: {
    id: 'mid' as const,
    cardTitle: 'Mid-Size Organizations',
    cardSub: '50–500 staff',
    badge: '50–500 STAFF • EXPANDING TEAMS',
    heading: 'Mid-Size Organizations',
    desc: 'Smart extension routing, AI Cold Calling, and unified CRM for growing multi-desk teams.',
    checks: ['Smart Desk & Mobile Routing', 'Customer 360° & Sheet Sync', 'Real-Time Call Analytics', 'AI Pitch & Outcome Copilot'],
    primaryCta: 'Book a Demo',
    primaryMode: 'DEMO' as const,
    secondaryCta: 'Start Free Trial',
    secondaryHref: '/free-trial',
    whyHeading: 'WHY NEXUS FOR GROWING TEAMS',
    whyItems: [
      { title: 'Every call to the right desk', desc: 'Visual call flows, desk groups, and mobile fallbacks send inquiries exactly where they belong.' },
      { title: 'Your CRM, always in sync', desc: 'Completed calls, AI notes, and urgent tickets log directly into Customer 360°.' },
      { title: 'See performance as it happens', desc: 'Live volume trends, missed-call popouts, and 3-way supervisor monitoring.' },
    ],
  },
  enterprise: {
    id: 'enterprise' as const,
    cardTitle: 'Enterprise & Public Sector',
    cardSub: '500+ staff',
    badge: '500+ STAFF & MULTI-DESK',
    heading: 'Enterprise & Public Sector',
    desc: 'Give every team, ward, branch, and citizen one unified platform with complete oversight.',
    checks: ['Role-Based Access & Isolation', 'Dedicated Account Onboarding', 'Custom Channel Capacity', 'Priority 99.95% Support SLA'],
    primaryCta: 'Book a Demo',
    primaryMode: 'DEMO' as const,
    secondaryCta: 'Start Official Trial',
    secondaryHref: '/free-trial',
    whyHeading: 'WHY NEXUS FOR LARGE ORGANIZATIONS',
    whyItems: [
      { title: 'Strict governance & tenant isolation', desc: 'Organization admins focus strictly on outcomes while platform engineers manage security behind the scenes.' },
      { title: 'Unified voice + omnichannel console', desc: 'Handle high-volume citizen/buyer inquiries across voice, WhatsApp, Messenger, and Instagram.' },
      { title: 'Dedicated onboarding & extension routing', desc: 'Coordinated launch support tuned to your organizational departments and call capacity.' },
    ],
  },
};

export function VisitorExtendedSections({ onOpenTrial }: ExtendedSectionsProps) {
  const [activeCapId, setActiveCapId] = useState(CAPABILITY_TABS[0].id);
  const [activePlanCat, setActivePlanCat] = useState(PLAN_CATEGORY_TABS[0].id);
  const [activeTierId, setActiveTierId] = useState('professional');
  const [activeStage, setActiveStage] = useState<'growing' | 'mid' | 'enterprise'>('enterprise');
  const [playingSample, setPlayingSample] = useState<string | null>(null);

  const activeCap = CAPABILITY_TABS.find((c) => c.id === activeCapId) || CAPABILITY_TABS[0];
  const activeTier = PLAN_TIERS.find((t) => t.id === activeTierId) || PLAN_TIERS[2];
  const stage = STAGE_DATA[activeStage];

  const handlePlaySample = (id: string, sampleText: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (playingSample === id) {
      window.speechSynthesis.cancel();
      setPlayingSample(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(sampleText);
    utter.onend = () => setPlayingSample(null);
    utter.onerror = () => setPlayingSample(null);
    setPlayingSample(id);
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="space-y-16 pt-8">
      {/* SECTION 1: Interactive Live Operations & Capabilities Showcase */}
      <section className="glass-frosted-card rounded-[2rem] p-5 sm:p-8 border border-white/85 shadow-[0_24px_60px_-16px_rgba(76,29,149,0.2)] relative">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Capabilities Selector */}
          <div className="lg:col-span-4 space-y-1.5">
            <div className="px-3 py-1.5 text-[11px] font-black uppercase tracking-widest text-purple-950/60">
              Nexus Capabilities
            </div>
            {CAPABILITY_TABS.map((tab) => {
              const Icon = tab.icon;
              const isSelected = tab.id === activeCap.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCapId(tab.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-left transition-all ${
                    isSelected
                      ? 'bg-purple-700/14 border border-purple-500/30 shadow-sm'
                      : 'hover:bg-white/70 border border-transparent'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-gradient-to-br from-purple-700 to-violet-700 text-white shadow-sm'
                        : 'bg-purple-700/10 text-purple-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-[#1e1b4b]">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Right Frosted Analytics Board + Floating Live Call Preview */}
          <div className="lg:col-span-8 relative">
            <div className="rounded-3xl bg-white/75 border border-white/95 p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-[#1e1b4b]">
                    Live Operations Analytics — {activeCap.label}
                  </h2>
                  <p className="text-xs font-medium text-purple-950/65">
                    Real-time volume, channel distribution &amp; active desk overview
                  </p>
                </div>
                <Link
                  href={activeCap.href}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-purple-700/12 hover:bg-purple-700 hover:text-white text-purple-900 text-xs font-extrabold transition-colors"
                >
                  Explore Details <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-3 sm:gap-4">
                <div className="rounded-2xl bg-purple-50/80 border border-purple-200/70 p-3.5">
                  <div className="text-[11px] font-bold text-purple-950/65">Completed Calls</div>
                  <div className="text-2xl sm:text-3xl font-black text-[#1e1b4b] mt-1">
                    {activeCap.completed}
                  </div>
                </div>
                <div className="rounded-2xl bg-sky-50/75 border border-sky-200/70 p-3.5">
                  <div className="text-[11px] font-bold text-purple-950/65">Inbound Desk</div>
                  <div className="text-2xl sm:text-3xl font-black text-[#1e1b4b] mt-1">
                    {activeCap.inbound}
                  </div>
                </div>
                <div className="rounded-2xl bg-violet-50/80 border border-violet-200/70 p-3.5">
                  <div className="text-[11px] font-bold text-purple-950/65">AI Cold Outreach</div>
                  <div className="text-2xl sm:text-3xl font-black text-[#1e1b4b] mt-1">
                    {activeCap.outbound}
                  </div>
                </div>
              </div>

              {/* Stacked Channel Bar Chart */}
              <div className="rounded-2xl bg-white/85 border border-purple-200/50 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <span className="text-xs font-black text-[#1e1b4b]">Call Outcomes by Channel</span>
                  <div className="flex items-center gap-4 text-[11px] font-bold text-purple-950/75">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-purple-700" />
                      Outbound AI
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
                      Inbound Desk
                    </span>
                  </div>
                </div>

                <div className="h-44 flex items-end justify-between gap-3 sm:gap-5 px-2 pt-4">
                  {activeCap.bars.map((bar) => (
                    <div key={bar.day} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                      <div className="w-full max-w-[38px] flex flex-col justify-end rounded-t-xl overflow-hidden bg-purple-100/60 h-full">
                        <div
                          className="w-full bg-sky-400/90 transition-all duration-300"
                          style={{ height: `${Math.min(48, bar.inb * 0.55)}%` }}
                        />
                        <div
                          className="w-full bg-gradient-to-t from-purple-800 to-violet-600 transition-all duration-300"
                          style={{ height: `${Math.min(72, bar.out * 0.72)}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-purple-950/65">{bar.day}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Floating Mini Frosted Live Call Card (non-overlapping right/bottom position on mobile, inset corner on xl) */}
            <div className="mt-4 xl:mt-0 xl:absolute xl:-bottom-6 xl:-right-4 w-full sm:w-56 glass-frosted-card rounded-2xl p-4 border border-white/95 shadow-[0_18px_40px_-10px_rgba(76,29,149,0.3)] text-center space-y-2.5">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-700 to-violet-700 text-white font-black text-sm flex items-center justify-center mx-auto shadow-md">
                {activeCap.callerName.charAt(0)}
              </div>
              <div>
                <div className="text-xs font-black text-[#1e1b4b]">{activeCap.callerName}</div>
                <span className="inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 text-[10px] font-extrabold">
                  <Radio className="w-3 h-3" />
                  {activeCap.callerStatus}
                </span>
                <div className="text-[11px] font-mono font-bold text-purple-950/65 mt-1">01:15</div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-[9px] font-bold text-purple-950/70">
                <div className="flex flex-col items-center gap-0.5">
                  <Mic className="w-3.5 h-3.5 text-purple-800" />
                  Mute
                </div>
                <div className="flex flex-col items-center gap-0.5">
                  <Pause className="w-3.5 h-3.5 text-purple-800" />
                  Hold
                </div>
                <div className="flex flex-col items-center gap-0.5">
                  <PhoneForwarded className="w-3.5 h-3.5 text-purple-800" />
                  Transfer
                </div>
              </div>
              <div className="pt-1 flex justify-center">
                <span className="w-8 h-8 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 text-white flex items-center justify-center shadow-md">
                  <PhoneOff className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: Flexible Institutional Plans + Outcome-Driven Voice AI */}
      <section className="space-y-8">
        {/* Dark-Violet Translucent Plans Matrix */}
        <div className="rounded-[2rem] p-7 sm:p-10 bg-gradient-to-br from-[#170f3d] via-[#27155f] to-[#1e1b4b] text-white border border-purple-300/30 shadow-[0_26px_60px_-15px_rgba(46,16,101,0.5)] space-y-7">
          <div className="text-center space-y-3">
            <span className="text-[11px] font-black uppercase tracking-[0.18em] text-purple-300">
              Plans &amp; Scaling
            </span>
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
              Flexible plans for every stage of growth
            </h2>

            {/* Category Filter Pills */}
            <div className="inline-flex flex-wrap justify-center gap-1.5 p-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md">
              {PLAN_CATEGORY_TABS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActivePlanCat(cat.id)}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    activePlanCat === cat.id
                      ? 'bg-gradient-to-r from-purple-600 to-violet-600 text-white shadow-md'
                      : 'text-purple-100/80 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Tier List */}
            <div className="lg:col-span-5 space-y-2.5">
              {PLAN_TIERS.map((tier) => {
                const isActive = tier.id === activeTier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setActiveTierId(tier.id)}
                    className={`w-full relative flex items-center justify-between px-4 py-3.5 rounded-2xl text-left transition-all border ${
                      isActive
                        ? 'bg-white/15 border-purple-400 shadow-[0_0_20px_rgba(167,139,250,0.3)]'
                        : 'bg-white/5 border-white/12 hover:bg-white/10'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-black text-white flex items-center gap-2">
                        <span>{tier.name}</span>
                        {tier.popular && (
                          <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[9px] font-black uppercase">
                            Popular
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-medium text-purple-200/75">{tier.subtitle}</div>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                        isActive ? 'border-purple-300 bg-purple-500' : 'border-white/35'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Right Active Plan Card */}
            <div className="lg:col-span-7 rounded-3xl bg-white/10 border border-white/20 backdrop-blur-xl p-6 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-xl sm:text-2xl font-black text-white">{activeTier.name}</h3>
                  <p className="text-xs sm:text-sm font-medium text-purple-100/80 mt-1">
                    {activeTier.desc}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-purple-500/25 border border-purple-300/40 text-xs font-black text-purple-100 shrink-0">
                  {activeTier.priceTag}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/15">
                {activeTier.perks.map((perk) => (
                  <div key={perk} className="flex items-center gap-2 text-xs font-bold text-purple-50">
                    <CheckCircle2 className="w-4 h-4 text-purple-300 shrink-0" />
                    <span>{perk}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenTrial('FREE_TRIAL')}
                  className="px-6 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-lg"
                >
                  Start Free Trial <ArrowRight className="w-4 h-4" />
                </button>
                <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold text-purple-200/80">
                  <span>✓ Zero Hardware Lock-In</span>
                  <span>✓ Rapid Setup</span>
                  <span>✓ Enterprise Isolation</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Outcome-Driven Voice AI Frosted Card */}
        <div className="glass-frosted-card rounded-[2rem] p-7 sm:p-10 border border-white/85 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5">
            <span className="text-[11px] font-black uppercase tracking-[0.16em] text-purple-700">
              Outcome-Driven Voice AI
            </span>
            <h2 className="text-2xl sm:text-4xl font-black text-[#1e1b4b] tracking-tight leading-tight">
              Your digital team, measured by{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-700 to-violet-600">
                real outcomes.
              </span>
            </h2>
            <p className="text-sm font-medium text-purple-950/75 leading-relaxed">
              Every inquiry receives an instant call. Nexus qualifies prospects, handles questions
              in fluent Nepali or English, and hands over hot leads cleanly.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              {[
                { title: 'Instant Lead Callback', desc: 'Answers and dials within seconds.' },
                { title: 'Live Desk Routing', desc: 'Transfers warm buyers straight to Ext 101.' },
                { title: 'Smart Intent Scoring', desc: 'Filters Hot Leads, Callbacks & DNC.' },
                { title: 'Auto CRM Logging', desc: 'Syncs notes & tickets into CRM 360°.' },
              ].map((feat) => (
                <div key={feat.title} className="rounded-2xl bg-white/75 border border-white/90 p-3.5">
                  <div className="text-xs font-black text-[#1e1b4b] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-purple-700" />
                    {feat.title}
                  </div>
                  <p className="text-[11px] font-medium text-purple-950/65 mt-0.5">{feat.desc}</p>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onOpenTrial('FREE_TRIAL')}
              className="px-6 py-3 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs sm:text-sm font-black shadow-lg inline-flex items-center gap-2 hover:scale-[1.02] transition-transform"
            >
              Request Official Trial <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-3xl bg-gradient-to-br from-[#170f3d] via-[#27155f] to-[#1e1b4b] p-6 sm:p-7 text-white border border-purple-300/30 shadow-2xl space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-full bg-purple-600/40 border border-purple-300/50 flex items-center justify-center">
                    <Bot className="w-4 h-4 text-purple-100" />
                  </span>
                  <div>
                    <div className="text-xs font-black">Nexus AI Qualifier • Live Session</div>
                    <div className="text-[10px] font-medium text-purple-200">
                      Working toward confirmed outcome
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-purple-500/30 border border-purple-300/40 text-[10px] font-black">
                  LIVE
                </span>
              </div>

              <div className="py-5 flex flex-col items-center gap-3">
                <div className="flex items-center gap-1 h-10">
                  {[28, 60, 40, 85, 55, 95, 70, 45, 80, 50, 35, 65].map((h, idx) => (
                    <span
                      key={idx}
                      className="w-1.5 rounded-full bg-gradient-to-t from-purple-500 to-cyan-300 animate-pulse"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
                <span className="px-3.5 py-1 rounded-full bg-purple-600/45 border border-purple-300/40 text-[11px] font-black">
                  Listening &amp; Scoring
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-[11px] font-bold">
                <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/15">
                  ✓ Nepali &amp; EN Verified
                </div>
                <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/15">
                  ✓ Intent Qualified
                </div>
                <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/15">
                  ✓ Desk 101 Ready
                </div>
                <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/15">
                  ✓ Logged to CRM
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: Interactive Stage Selector ("Designed for every stage of growth") */}
      <section className="space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="inline-block px-3.5 py-1 rounded-full glass-frosted-card text-[11px] font-black uppercase tracking-widest text-purple-900">
            Built for Your Scale
          </span>
          <h2 className="text-3xl sm:text-4xl font-black text-[#1e1b4b] tracking-tight">
            Designed for every{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-700 to-violet-600">
              stage of growth
            </span>
          </h2>
          <p className="text-sm font-medium text-purple-950/75">
            Whether you run a 10-person clinic or a 500+ staff municipality or enterprise, Nexus
            adapts cleanly.
          </p>
        </div>

        {/* 3 Stage Selector Cards (Growing 1-50, Mid-Size 50-500, Enterprise 500+) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-5xl mx-auto">
          {(
            [
              { key: 'growing', icon: Building2 },
              { key: 'mid', icon: Layers },
              { key: 'enterprise', icon: ShieldCheck },
            ] as const
          ).map(({ key, icon: Icon }) => {
            const item = STAGE_DATA[key];
            const isSelected = activeStage === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveStage(key)}
                className={`glass-frosted-card rounded-2xl p-4 sm:p-5 flex items-center justify-between text-left transition-all border-2 ${
                  isSelected
                    ? 'border-purple-700 shadow-[0_14px_34px_-10px_rgba(109,40,217,0.35)] scale-[1.01]'
                    : 'border-white/75 hover:border-purple-400/50'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-purple-700/15 text-purple-800'
                        : 'bg-purple-900/5 text-purple-950/70'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <div>
                    <div className="text-sm font-black text-[#1e1b4b]">{item.cardTitle}</div>
                    <div
                      className={`text-xs font-bold ${
                        isSelected ? 'text-purple-700' : 'text-purple-950/60'
                      }`}
                    >
                      {item.cardSub}
                    </div>
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    isSelected ? 'border-purple-700' : 'border-purple-900/20'
                  }`}
                >
                  {isSelected && <span className="w-2.5 h-2.5 rounded-full bg-purple-700" />}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Stage Detail Card (Updates Dynamically per Selected Stage) */}
        <div className="glass-frosted-card rounded-[2rem] p-7 sm:p-10 max-w-5xl mx-auto border border-white/90 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5">
            <span className="inline-block px-3 py-1 rounded-full bg-purple-700/12 border border-purple-500/25 text-[10px] font-black uppercase tracking-wider text-purple-900">
              {stage.badge}
            </span>
            <div>
              <h3 className="text-2xl sm:text-3xl font-black text-[#1e1b4b]">{stage.heading}</h3>
              <p className="text-xs sm:text-sm font-medium text-purple-950/75 mt-2 leading-relaxed">
                {stage.desc}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {stage.checks.map((c) => (
                <div key={c} className="flex items-center gap-2 text-xs font-bold text-[#1e1b4b]">
                  <CheckCircle2 className="w-4 h-4 text-purple-700 shrink-0" />
                  <span>{c}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onOpenTrial(stage.primaryMode)}
                className="px-6 py-3 rounded-full bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs sm:text-sm font-black shadow-lg inline-flex items-center gap-2 hover:scale-[1.02] transition-transform"
              >
                {stage.primaryCta} <ArrowRight className="w-4 h-4" />
              </button>
              <Link
                href={stage.secondaryHref}
                className="text-xs sm:text-sm font-extrabold text-[#1e1b4b] hover:text-purple-700 inline-flex items-center gap-1"
              >
                {stage.secondaryCta} <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 lg:border-l lg:border-purple-900/10 lg:pl-8 space-y-4">
            <div className="text-[11px] font-black uppercase tracking-widest text-purple-950/60">
              {stage.whyHeading}
            </div>
            <div className="space-y-4">
              {stage.whyItems.map((why) => (
                <div key={why.title} className="flex items-start gap-3.5">
                  <span className="w-9 h-9 rounded-xl bg-purple-700/12 border border-purple-500/20 flex items-center justify-center text-purple-800 shrink-0">
                    <Zap className="w-4 h-4" />
                  </span>
                  <div>
                    <h4 className="text-sm font-black text-[#1e1b4b]">{why.title}</h4>
                    <p className="text-xs font-medium text-purple-950/70 mt-0.5 leading-relaxed">
                      {why.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: Three Voice AI Engines Grid */}
      <section className="space-y-8">
        <div className="space-y-2">
          <h2 className="text-2xl sm:text-4xl font-black text-[#1e1b4b] tracking-tight">
            Voice AI agents that scale{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-700 to-fuchsia-600">
              outreach and customer care
            </span>
          </h2>
          <p className="text-sm font-medium text-purple-950/75">
            Deploy one product or unify all three inside your organization workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {[
            {
              num: '01',
              eyebrow: 'Inbound Voice Desk',
              title: 'AI Front-Desk Receptionist',
              desc: 'Answers every incoming call 24/7 in fluent Nepali & English, resolves FAQs, and logs tickets in CRM.',
              bullets: [
                'Fluent Nepali & English 24/7',
                'Answers policy & FAQ queries',
                'Creates CRM notes & tickets',
                'Transfers live to Desk 101',
              ],
              cta: 'Explore AI Receptionist',
              href: '/products/ai-business-receptionist',
              sample:
                'Namaste! Welcome to Nexus Voice AI. How can I assist your inquiry or connect you with our office desk today?',
              artGradient: 'from-purple-200/80 via-indigo-200/70 to-sky-200/80',
              icon: PhoneCall,
            },
            {
              num: '02',
              eyebrow: 'Autonomous Outreach',
              title: 'AI Cold Calling Engine',
              desc: 'Dials your CRM & lead lists cleanly, handles objections, respects Do-Not-Call, and transfers hot buyers.',
              bullets: [
                'Dials CRM & lead lists in batches',
                'Handles objections dynamically',
                'Respects Do-Not-Call rules',
                'Transfers hot leads live to sales',
              ],
              cta: 'Explore AI Cold Calling',
              href: '/products/ai-cold-calling',
              sample:
                'Hello! I am calling from Nexus regarding your upcoming organizational inquiry. Would you like me to connect you live with an advisor?',
              artGradient: 'from-[#2e1065] via-[#4c1d95] to-[#312e81]',
              darkArt: true,
              icon: PhoneOutgoing,
            },
            {
              num: '03',
              eyebrow: 'Web & Social Channels',
              title: 'Website Voice AI Chatbot',
              desc: 'Resolves visitor questions across your website concierge, WhatsApp, Messenger & Instagram with instant CRM sync.',
              bullets: [
                'Talks & chats on any website 24/7',
                'Guides visitors with page links',
                'Captures leads & schedules callbacks',
                'Syncs full history to CRM 360°',
              ],
              cta: 'Explore Website AI Chatbot',
              href: '/products/website-voice-ai-chatbot',
              sample:
                'Hi! I can answer questions across WhatsApp, Instagram, and voice, or sync your request directly into Customer 360 CRM.',
              artGradient: 'from-sky-200/80 via-purple-200/75 to-indigo-200/80',
              icon: Sparkles,
            },
          ].map((card) => {
            const Icon = card.icon;
            const isPlaying = playingSample === card.num;
            return (
              <div
                key={card.num}
                className="glass-frosted-card rounded-3xl p-5 flex flex-col justify-between space-y-5 border border-white/85"
              >
                <div className="space-y-4">
                  {/* Frosted 3D Visual Header Thumbnail */}
                  <div
                    className={`relative h-40 rounded-2xl bg-gradient-to-br ${card.artGradient} overflow-hidden flex items-center justify-center border border-white/60`}
                  >
                    <div className="flex items-center gap-1.5 opacity-80">
                      {[24, 52, 36, 78, 48, 86, 62, 38, 66, 30].map((h, i) => (
                        <span
                          key={i}
                          className={`w-1.5 rounded-full ${
                            card.darkArt ? 'bg-purple-200/80' : 'bg-purple-700/45'
                          }`}
                          style={{ height: `${h}px` }}
                        />
                      ))}
                    </div>

                    <span className="absolute bottom-3 left-3 w-9 h-9 rounded-xl bg-white/90 text-purple-800 flex items-center justify-center shadow-md">
                      <Icon className="w-4 h-4" />
                    </span>

                    <button
                      type="button"
                      onClick={() => handlePlaySample(card.num, card.sample)}
                      className="absolute px-4 py-2 rounded-full bg-gradient-to-r from-purple-700 to-violet-700 hover:from-purple-600 hover:to-violet-600 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-xl transition-transform hover:scale-105"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{isPlaying ? 'Stop' : 'Listen Sample'}</span>
                    </button>
                  </div>

                  <div className="space-y-2.5 px-1">
                    <span className="inline-block px-2.5 py-0.5 rounded-lg bg-purple-700/10 text-purple-900 text-[10px] font-black">
                      {card.num}
                    </span>
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-purple-800">
                      {card.eyebrow}
                    </div>
                    <h3 className="text-lg font-black text-[#1e1b4b]">{card.title}</h3>
                    <p className="text-xs font-medium text-purple-950/75 leading-relaxed">
                      {card.desc}
                    </p>

                    <ul className="space-y-2 pt-2">
                      {card.bullets.map((b) => (
                        <li
                          key={b}
                          className="flex items-center gap-2 text-xs font-semibold text-[#1e1b4b]"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <Link
                  href={card.href}
                  className="px-1 pt-2 inline-flex items-center gap-1.5 text-xs font-black text-purple-800 hover:text-purple-950 hover:underline"
                >
                  {card.cta} <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* ===================================================================
          SECTION 5: NEXUS AI PBX SYSTEM SHOWCASE (CRYSTAL GLASSMORPHISM)
      =================================================================== */}
      <section className="space-y-8">
        {/* Top Crystal Robot & AI PBX Hero Card */}
        <div className="crystal-glass-box rounded-[2rem] p-7 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-purple-700/12 border border-purple-500/25 text-purple-900 text-xs font-black uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              Next-Generation Cloud Switching
            </span>
            <h2 className="text-2xl sm:text-4xl font-black text-[#1e1b4b] leading-tight">
              AI PBX System for <span className="text-purple-700">Intelligent Business Communications</span>
            </h2>
            <p className="text-sm sm:text-base text-purple-950/75 font-medium leading-relaxed">
              Upgrade legacy phone trees into a unified conversational Nexus AI PBX that understands Nepali &amp; English callers natively, routes to smart office extensions, and logs every interaction in Customer 360° CRM.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onOpenTrial('DEMO')}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 hover:from-purple-600 hover:to-violet-600 text-white text-xs sm:text-sm font-black shadow-[0_12px_28px_-6px_rgba(109,40,217,0.5)] transition-transform hover:scale-[1.02]"
              >
                Talk to Our AI PBX Experts
              </button>
              <Link
                href="/products/ai-pbx-system"
                className="px-5 py-3 rounded-2xl crystal-glass-box text-xs sm:text-sm font-extrabold text-purple-900 inline-flex items-center gap-1.5"
              >
                Explore AI PBX System <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Original Crystal Violet Robot Visual Card */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="w-full max-w-sm rounded-3xl bg-gradient-to-br from-[#2e1065] via-[#4c1d95] to-[#1e1b4b] p-6 border border-white/60 shadow-[0_24px_50px_-14px_rgba(76,29,149,0.55)] text-white relative overflow-hidden">
              <div className="flex items-center justify-between mb-4">
                <span className="text-[11px] font-black uppercase tracking-wider text-purple-200">
                  Nexus Voice Core
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 text-[10px] font-black">
                  ● AI Switching Live
                </span>
              </div>
              <div className="flex items-center justify-center py-3">
                <svg
                  viewBox="0 0 180 140"
                  className="w-44 h-36 drop-shadow-[0_12px_24px_rgba(167,139,250,0.45)]"
                  aria-label="Nexus AI PBX Voice Assistant Robot"
                >
                  <defs>
                    <linearGradient id="nexusBotShell" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#f5f3ff" />
                      <stop offset="55%" stopColor="#ddd6fe" />
                      <stop offset="100%" stopColor="#a78bfa" />
                    </linearGradient>
                    <linearGradient id="nexusBotVisor" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#1e1b4b" />
                      <stop offset="100%" stopColor="#3b0764" />
                    </linearGradient>
                  </defs>
                  <circle cx="90" cy="70" r="56" fill="rgba(196,181,253,0.16)" />
                  <rect x="40" y="28" width="100" height="74" rx="30" fill="url(#nexusBotShell)" />
                  <rect x="28" y="48" width="14" height="32" rx="7" fill="#c084fc" />
                  <rect x="138" y="48" width="14" height="32" rx="7" fill="#c084fc" />
                  <rect x="52" y="44" width="76" height="38" rx="16" fill="url(#nexusBotVisor)" />
                  <circle cx="74" cy="63" r="6" fill="#38bdf8" />
                  <circle cx="106" cy="63" r="6" fill="#38bdf8" />
                  <path d="M76 74 Q90 81 104 74" stroke="#a855f7" strokeWidth="3.5" fill="none" strokeLinecap="round" />
                  <rect x="64" y="106" width="52" height="14" rx="7" fill="url(#nexusBotShell)" />
                </svg>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/20 px-4 py-2.5 text-center text-xs font-bold text-purple-100">
                &ldquo;Routing caller intent directly to Ext 101 — Support Desk&rdquo;
              </div>
            </div>
          </div>
        </div>

        {/* Two-Phone Visual Comparison: The Old Way vs The Nexus Smart Way */}
        <div className="crystal-glass-box rounded-[2rem] p-6 sm:p-10 space-y-6">
          <div className="text-center max-w-3xl mx-auto space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-purple-700/12 text-purple-900 text-xs font-black uppercase tracking-wider">
              What is Nexus AI PBX?
            </span>
            <p className="text-xs sm:text-sm font-medium text-purple-950/75 leading-relaxed">
              Instead of forcing callers through tedious numeric menus, Nexus AI PBX blends conversational Voice AI with smart office switching to route calls faster and sync every outcome automatically.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-11 gap-6 items-center">
            {/* Phone 1: THE OLD WAY */}
            <div className="lg:col-span-5 rounded-3xl bg-gradient-to-br from-rose-50/90 to-white/90 border border-rose-200/80 p-6 flex flex-col items-center space-y-4">
              <span className="px-4 py-1 rounded-full bg-rose-600 text-white text-[11px] font-black uppercase tracking-wider">
                The Old Way
              </span>
              <p className="text-sm font-extrabold text-[#1e1b4b]">
                Instead of <span className="text-rose-600">pressing</span>:
              </p>
              <div className="px-4 py-2 rounded-2xl bg-white border border-rose-200 text-xs font-bold text-rose-700 text-center shadow-sm">
                &ldquo;Press 1 for Sales, Press 2 for Support...&rdquo;
              </div>
              <div className="w-44 rounded-3xl bg-slate-900 p-3 shadow-xl border-4 border-slate-800">
                <div className="rounded-2xl bg-white p-3 space-y-2 text-center">
                  <div className="text-[10px] font-bold text-slate-400">Calling...</div>
                  <div className="grid grid-cols-3 gap-1.5 text-xs font-black text-slate-800">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((k) => (
                      <div key={k} className="h-7 rounded-lg bg-slate-100 flex items-center justify-center">
                        {k}
                      </div>
                    ))}
                  </div>
                  <div className="pt-1 flex justify-center">
                    <span className="w-8 h-8 rounded-full bg-rose-500 text-white flex items-center justify-center">
                      <PhoneOff className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 w-full text-[11px] font-bold text-rose-900/80 pt-1">
                <span>• Time Consuming</span>
                <span>• Complex IVR Menus</span>
                <span>• Frustrating Wait</span>
                <span>• Manual Routing</span>
              </div>
            </div>

            {/* Center Connector Arrow + AI Badge */}
            <div className="lg:col-span-1 flex lg:flex-col items-center justify-center gap-2 py-2">
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-purple-700 to-violet-700 text-white font-black text-sm flex items-center justify-center shadow-[0_10px_25px_-5px_rgba(109,40,217,0.55)] border-4 border-white">
                AI
              </div>
              <ArrowRight className="w-5 h-5 text-purple-700 rotate-90 lg:rotate-0" />
            </div>

            {/* Phone 2: THE NEXUS SMART WAY */}
            <div className="lg:col-span-5 rounded-3xl bg-gradient-to-br from-purple-100/90 via-violet-50/90 to-sky-50/85 border border-purple-300/80 p-6 flex flex-col items-center space-y-4">
              <span className="px-4 py-1 rounded-full bg-gradient-to-r from-purple-700 to-violet-700 text-white text-[11px] font-black uppercase tracking-wider">
                The Nexus Smart Way
              </span>
              <p className="text-sm font-extrabold text-[#1e1b4b]">
                Caller gives a <span className="text-purple-700">Voice Command</span>:
              </p>
              <div className="px-4 py-2 rounded-2xl bg-white border border-purple-200 text-xs font-bold text-purple-800 text-center shadow-sm">
                &ldquo;I want to speak with the sales team.&rdquo;
              </div>
              <div className="w-44 rounded-3xl bg-slate-900 p-3 shadow-xl border-4 border-purple-900/80">
                <div className="rounded-2xl bg-gradient-to-b from-purple-700 via-violet-700 to-indigo-900 p-4 h-48 flex flex-col items-center justify-center text-white space-y-3">
                  <span className="w-12 h-12 rounded-full bg-white text-purple-700 flex items-center justify-center shadow-lg">
                    <Mic className="w-6 h-6" />
                  </span>
                  <div className="flex items-center gap-1">
                    {[12, 22, 16, 28, 18, 14].map((h, i) => (
                      <span key={i} className="w-1 rounded-full bg-purple-200" style={{ height: `${h}px` }} />
                    ))}
                  </div>
                  <span className="text-[11px] font-black tracking-wide text-purple-100">
                    Listening...
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 w-full text-[11px] font-bold text-purple-950/85 pt-1">
                <span>• Instant Connections</span>
                <span>• Voice AI Understanding</span>
                <span>• Accurate Desk Routing</span>
                <span>• Delightful Experience</span>
              </div>
            </div>
          </div>
        </div>

        {/* Comparison Cards: Traditional PBX vs Nexus AI PBX */}
        <div className="space-y-5">
          <div className="text-center max-w-2xl mx-auto space-y-1.5">
            <h3 className="text-xl sm:text-3xl font-black text-[#1e1b4b]">
              Why Businesses Upgrade from <span className="text-purple-700">Traditional PBX to Nexus AI PBX</span>
            </h3>
            <p className="text-xs sm:text-sm font-medium text-purple-950/70">
              Deliver instant responses, smart department handoffs, and native CRM intelligence from day one.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="crystal-glass-box rounded-3xl p-6 sm:p-7 space-y-4">
              <h4 className="text-lg font-black text-rose-700 text-center">Traditional PBX</h4>
              <ul className="space-y-3 text-xs sm:text-sm font-semibold text-[#1e1b4b]">
                {[
                  'Rigid keypad IVR menus frustrate callers',
                  'Manual call routing wastes staff time',
                  'Long hold queues and poor caller experience',
                  'Siloed phone hardware with zero CRM sync',
                  'Fixed wiring that cannot scale with teams',
                ].map((pt) => (
                  <li key={pt} className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-rose-500 text-white text-xs font-black flex items-center justify-center shrink-0">
                      ✕
                    </span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="crystal-glass-box rounded-3xl p-6 sm:p-7 space-y-4 border-purple-400/50">
              <h4 className="text-lg font-black text-purple-800 text-center">Nexus AI PBX</h4>
              <ul className="space-y-3 text-xs sm:text-sm font-semibold text-[#1e1b4b]">
                {[
                  'Natural Nepali & English voice interaction',
                  'Autonomous call routing & AI cold calling',
                  'Zero wait time with instant desk handoffs',
                  'Native Customer 360° CRM & helpdesk sync',
                  'Cloud-ready switching built to scale effortlessly',
                ].map((pt) => (
                  <li key={pt} className="flex items-center gap-3">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
