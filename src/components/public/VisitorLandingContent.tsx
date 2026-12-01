'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowUpRight,
  Bot,
  Brain,
  Camera,
  Cpu,
  Headset,
  MessageCircle,
  MessageSquare,
  PhoneCall,
  PhoneOutgoing,
  Rocket,
  Send,
  Share2,
  ShieldCheck,
  Users,
  Video,
  Workflow,
} from 'lucide-react';
import { VisitorNavbar } from '@/components/public/VisitorNavbar';
import { VisitorExtendedSections } from '@/components/public/VisitorExtendedSections';
import { NexusCopyrightFooter } from '@/components/layout/NexusCopyrightFooter';
import { SocialChannelIconsRow } from '@/components/public/SocialChannelIcons';

const OMNICHANNEL_CIRCLES = [
  { label: 'WhatsApp', href: '/products/omnichannel-inbox', icon: MessageCircle },
  { label: 'Voice Call', href: '/products/business-phone-system', icon: PhoneCall },
  { label: 'Instagram', href: '/products/omnichannel-inbox', icon: Camera },
  { label: 'Facebook', href: '/products/omnichannel-inbox', icon: Share2 },
  { label: 'TikTok', href: '/products/omnichannel-inbox', icon: Video },
  { label: 'Telegram', href: '/products/omnichannel-inbox', icon: Send },
  { label: 'Messenger', href: '/products/omnichannel-inbox', icon: MessageSquare },
];

const HERO_PILLARS = [
  { label: 'Smarter Solutions', icon: Brain, href: '/products/outcome-based-voice-agents' },
  { label: 'Better Decisions', icon: Cpu, href: '/products/call-analytics' },
  { label: 'Faster Innovation', icon: Rocket, href: '/products/ai-cold-calling' },
  { label: 'Stronger Together', icon: Users, href: '/products/smart-office-extensions' },
];

export function VisitorLandingContent({
  initialSignInError,
}: {
  initialSignInError?: string | null;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'FREE_TRIAL' | 'DEMO'>('FREE_TRIAL');

  const openModal = (mode: 'FREE_TRIAL' | 'DEMO') => {
    setModalMode(mode);
    setModalOpen(true);
  };

  return (
    <div className="min-h-screen text-[#1e1b4b] font-sans selection:bg-purple-500/25 flex flex-col">
      <VisitorNavbar
        externalModalOpen={modalOpen}
        externalModalMode={modalMode}
        onClearExternalModal={() => setModalOpen(false)}
        initialSignInError={initialSignInError}
      />

      <main className="flex-1 pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto space-y-6">
        {/* Main Cognitive Synthesis Glass Hero Banner */}
        <section className="relative rounded-[2rem] overflow-hidden border border-white/55 shadow-[0_28px_70px_-18px_rgba(46,16,101,0.48)] bg-[#140e36]">
          <Image
            src="/images/nexus-hero-visual.jpg"
            alt="Nexus AI assistant collaborating with a human operator on a holographic workspace"
            fill
            priority
            sizes="(max-width: 1280px) 100vw, 1280px"
            className="object-cover object-right opacity-95"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#170f3d]/95 via-[#25175d]/82 to-[#170f3d]/25"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 ring-1 ring-inset ring-white/25 rounded-[2rem] pointer-events-none"
          />

          <div className="relative z-10 p-7 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-6 text-white">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 border border-white/25 backdrop-blur-md text-[11px] font-extrabold uppercase tracking-[0.14em] text-purple-100 shadow-sm">
                <span className="w-2 h-2 rounded-full bg-fuchsia-400 animate-pulse" />
                Neural Networks + Human Intellect
              </div>

              <div className="space-y-3">
                <h1 className="text-3xl sm:text-5xl lg:text-[3.25rem] font-black tracking-tight leading-[1.06] text-white drop-shadow-sm">
                  The Nexus of
                  <br />
                  Cognitive Synthesis
                </h1>
                <p className="text-sm sm:text-base text-purple-100/85 max-w-xl font-medium leading-relaxed">
                  All-in-One Voice AI Calling, Autonomous Cold Outreach, Smart Office Extensions
                  &amp; Customer 360° CRM built for modern institutions and teams.
                </p>
              </div>

              <div className="space-y-5 pt-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  {OMNICHANNEL_CIRCLES.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.label}
                        href={item.href}
                        title={item.label}
                        aria-label={`Explore ${item.label} capabilities`}
                        className="group relative w-11 h-11 rounded-full p-[1.5px] bg-gradient-to-br from-cyan-300/75 via-purple-400/75 to-pink-400/75 shadow-[0_0_18px_rgba(168,85,247,0.45)] hover:scale-110 transition-transform"
                      >
                        <span className="w-full h-full rounded-full bg-[#1b1245]/85 backdrop-blur-md flex items-center justify-center text-cyan-100 group-hover:text-white">
                          <Icon className="w-4 h-4" />
                        </span>
                      </Link>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  {HERO_PILLARS.map((pillar) => {
                    const Icon = pillar.icon;
                    return (
                      <Link
                        key={pillar.label}
                        href={pillar.href}
                        className="group flex flex-col items-start gap-2 p-2.5 rounded-2xl bg-white/8 hover:bg-white/15 border border-white/15 backdrop-blur-md transition-colors"
                      >
                        <span className="w-9 h-9 rounded-full bg-gradient-to-br from-purple-500/35 to-cyan-400/25 border border-white/30 flex items-center justify-center text-white group-hover:scale-105 transition-transform">
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="text-[10px] font-black uppercase tracking-wider text-purple-100 leading-tight">
                          {pillar.label}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="px-4 py-2 rounded-xl bg-white/10 border border-white/25 backdrop-blur-md text-[11px] font-black uppercase tracking-[0.16em] text-purple-100">
                  Innovate. Interconnect. Transcend.
                </span>
                <button
                  type="button"
                  onClick={() => openModal('FREE_TRIAL')}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 text-xs font-black text-white shadow-lg transition-transform hover:scale-[1.02]"
                >
                  Start Official Free Trial →
                </button>
              </div>
            </div>

            <div className="hidden lg:block lg:col-span-5" aria-hidden="true" />
          </div>
        </section>

        {/* 4 Frosted Glass Interactive Feature Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          {/* Card 1: AI Cold Calling */}
          <Link
            href="/products/ai-cold-calling"
            className="glass-frosted-card rounded-3xl p-5 flex flex-col justify-between hover:-translate-y-1 transition-all group"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-purple-700 to-violet-700 text-white flex items-center justify-center shadow-md">
                    <PhoneOutgoing className="w-5 h-5" />
                  </span>
                  <h2 className="text-base font-black text-[#1e1b4b] group-hover:text-purple-700 transition-colors">
                    AI Cold Calling
                  </h2>
                </div>
                <ArrowUpRight className="w-4 h-4 text-purple-700/60 group-hover:text-purple-700" />
              </div>
              <p className="text-xs font-medium text-purple-950/75 leading-relaxed mb-4">
                Automated batch outreach in Nepali &amp; English, smart qualification &amp; Hot-Lead
                live handoff to staff extensions.
              </p>
            </div>

            <div className="rounded-2xl bg-white/70 border border-white/90 p-3.5 space-y-2.5 shadow-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#1e1b4b]">
                    <span>Hot Leads</span>
                    <span className="font-black text-purple-800">24</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-purple-900/10 mt-1 overflow-hidden">
                    <div className="h-full w-4/5 rounded-full bg-gradient-to-r from-purple-700 to-violet-500" />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#1e1b4b]">
                    <span>Callbacks</span>
                    <span className="font-black text-purple-800">12</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-purple-900/10 mt-1 overflow-hidden">
                    <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-purple-500 to-sky-400" />
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between text-[10px] font-bold text-purple-950/65 pt-1 border-t border-purple-900/10">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-purple-600" />
                  Batch Dialer Ready
                </span>
                <span>DNC &amp; Outcome Analytics</span>
              </div>
            </div>
          </Link>

          {/* Card 2: Customer 360° CRM */}
          <Link
            href="/products/customer-360-crm"
            className="glass-frosted-card rounded-3xl p-5 flex flex-col justify-between hover:-translate-y-1 transition-all group"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-purple-700 to-indigo-700 text-white flex items-center justify-center shadow-md">
                    <Users className="w-5 h-5" />
                  </span>
                  <h2 className="text-base font-black text-[#1e1b4b] group-hover:text-purple-700 transition-colors">
                    Customer 360° CRM
                  </h2>
                </div>
                <ArrowUpRight className="w-4 h-4 text-purple-700/60 group-hover:text-purple-700" />
              </div>
              <p className="text-xs font-medium text-purple-950/75 leading-relaxed mb-4">
                Unified customer timeline with automatic AI call summaries, team notes, tickets &amp;
                follow-up reminders.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-orange-500/20 to-rose-500/25 border border-rose-400/40 text-rose-700 text-[10px] font-extrabold uppercase">
                  Urgent Ticket Alert
                </span>
                <span className="text-[10px] font-bold text-purple-950/60">Auto-Synced</span>
              </div>
              <div className="rounded-2xl bg-white/70 border border-white/90 p-3 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-1 rounded-lg bg-purple-700/12 text-purple-800 text-[10px] font-black">
                    NPR
                  </span>
                  <div>
                    <div className="text-xs font-extrabold text-[#1e1b4b]">Service Ledger</div>
                    <div className="text-[10px] font-semibold text-purple-950/60">
                      Recent Record • Verified
                    </div>
                  </div>
                </div>
                <span className="text-sm font-black text-[#1e1b4b]">48,500</span>
              </div>
            </div>
          </Link>

          {/* Card 3: Smart Office Extensions */}
          <Link
            href="/products/smart-office-extensions"
            className="glass-frosted-card rounded-3xl p-5 flex flex-col justify-between hover:-translate-y-1 transition-all group"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-700 to-purple-700 text-white flex items-center justify-center shadow-md">
                    <Headset className="w-5 h-5" />
                  </span>
                  <h2 className="text-base font-black text-[#1e1b4b] group-hover:text-purple-700 transition-colors leading-tight">
                    Smart Office Extensions
                  </h2>
                </div>
                <ArrowUpRight className="w-4 h-4 text-purple-700/60 group-hover:text-purple-700 shrink-0" />
              </div>
              <p className="text-xs font-medium text-purple-950/75 leading-relaxed mb-4">
                Seamless AI-to-Human handoff, mobile fallback forwarding &amp; 3-way supervisor
                monitoring across desks.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="rounded-2xl bg-white/75 border border-white/90 px-3 py-2 flex items-center justify-between shadow-sm">
                <span className="text-xs font-extrabold text-[#1e1b4b]">101 Support Desk</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 text-[10px] font-extrabold">
                  Active
                </span>
              </div>
              <div className="flex items-center justify-between px-1 text-[11px] font-bold text-[#1e1b4b]">
                <span>Mobile Fallback Forwarding</span>
                <span className="w-7 h-4 rounded-full bg-purple-700 inline-flex items-center justify-end p-0.5">
                  <span className="w-3 h-3 rounded-full bg-white" />
                </span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-purple-700/10 border border-purple-700/15 text-[10px] font-extrabold text-purple-900">
                <ShieldCheck className="w-3.5 h-3.5 text-purple-700" />
                3-Way Supervisor Monitor
              </div>
            </div>
          </Link>

          {/* Card 4: Visual Call Flow & Omnichannel */}
          <Link
            href="/products/visual-call-flow-studio"
            className="glass-frosted-card rounded-3xl p-5 flex flex-col justify-between hover:-translate-y-1 transition-all group"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-700 to-purple-700 text-white flex items-center justify-center shadow-md">
                    <Workflow className="w-5 h-5" />
                  </span>
                  <h2 className="text-base font-black text-[#1e1b4b] group-hover:text-purple-700 transition-colors leading-tight">
                    Visual Call Flow &amp; Omnichannel
                  </h2>
                </div>
                <ArrowUpRight className="w-4 h-4 text-purple-700/60 group-hover:text-purple-700 shrink-0" />
              </div>
              <p className="text-xs font-medium text-purple-950/75 leading-relaxed mb-4">
                Interactive voice routing paired with a unified WhatsApp, Messenger &amp; Instagram
                commerce inbox.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-1 text-[10px] font-black">
                <span className="px-2.5 py-1 rounded-full bg-purple-700 text-white">AI Greet</span>
                <span className="text-purple-700">→</span>
                <span className="px-2.5 py-1 rounded-full bg-purple-700/15 text-purple-900 border border-purple-400/30">
                  Qualify
                </span>
                <span className="text-purple-700">→</span>
                <span className="px-2.5 py-1 rounded-full bg-violet-700 text-white">Agent</span>
              </div>
              <div className="rounded-2xl bg-white/75 border border-white/90 px-3 py-2 flex items-center justify-between gap-2 shadow-sm">
                <SocialChannelIconsRow size="sm" />
                <span className="text-[10px] font-extrabold text-[#1e1b4b] whitespace-nowrap">
                  Unified Social
                </span>
              </div>
            </div>
          </Link>
        </section>

        {/* Two Highlighted Capabilities Right Below Main Cards: AI Business Receptionist & Website Voice AI Chatbot */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
          {/* Card 5: AI Business Receptionist (With Desk Visual + Live Monitor UI — Zero Video Controls) */}
          <Link
            href="/products/ai-business-receptionist"
            className="glass-frosted-card rounded-[2rem] p-6 border border-white/90 hover:-translate-y-1 transition-all group flex flex-col justify-between gap-5"
          >
            <div className="relative rounded-2xl overflow-hidden border border-white/80 bg-[#170f3d] h-56 shadow-md">
              <Image
                src="/images/nexus-receptionist-desk.jpg"
                alt="AI Business Receptionist answering calls at the Nexus front desk"
                fill
                sizes="(max-width: 1024px) 100vw, 560px"
                className="object-cover object-top"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#170f3d]/35 via-transparent to-[#170f3d]/85"
              />

              {/* Overlaid Frosted Computer Screen Call Manager Preview */}
              <div className="absolute right-3 top-3 bottom-3 w-52 sm:w-56 rounded-xl bg-white/90 backdrop-blur-md border border-white p-3 shadow-xl flex flex-col justify-between text-[#1e1b4b]">
                <div className="flex items-center justify-between border-b border-purple-900/10 pb-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-purple-800">
                    Front Desk • Live
                  </span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 text-[9px] font-black">
                    ● 24/7 Active
                  </span>
                </div>

                <div className="space-y-1.5 text-[10px]">
                  <div className="p-1.5 rounded-lg bg-purple-700/10 border border-purple-400/25 flex items-center justify-between">
                    <div>
                      <div className="font-black">Aarti K. • Inbound</div>
                      <div className="text-[9px] text-purple-950/65">Booked Thu 10:30 AM</div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-purple-700 text-white text-[8px] font-black">
                      BOOKED
                    </span>
                  </div>
                  <div className="p-1.5 rounded-lg bg-white border border-purple-200/70 flex items-center justify-between">
                    <div>
                      <div className="font-black">Bikash M. • Support</div>
                      <div className="text-[9px] text-purple-950/65">Transferred → Ext 101</div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-800 text-[8px] font-black">
                      HANDOFF
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[9px] font-bold text-purple-900/75 pt-1 border-t border-purple-900/10">
                  <span>Auto-CRM Synced</span>
                  <span className="text-purple-700 font-black">First-Ring Pickup</span>
                </div>
              </div>
            </div>

            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-700/12 border border-purple-500/25 text-[10px] font-black uppercase tracking-wider text-purple-900">
                  Inbound Phone + Desk
                </div>
                <h2 className="text-xl font-black text-[#1e1b4b] group-hover:text-purple-700 transition-colors">
                  AI Business Receptionist
                </h2>
                <p className="text-xs sm:text-sm font-medium text-purple-950/75 leading-relaxed">
                  Answers every call on the first ring day and night in Nepali or English, schedules
                  appointments into CRM, and hands urgent callers directly to office extensions.
                </p>
              </div>
              <span className="w-9 h-9 rounded-full bg-purple-700/12 text-purple-800 flex items-center justify-center shrink-0 group-hover:bg-purple-700 group-hover:text-white transition-colors">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </div>
          </Link>

          {/* Card 6: Website Voice AI Chatbot (Clean Crystal-Glassy Browser & Concierge Graphic — Zero Video Controls) */}
          <Link
            href="/products/website-voice-ai-chatbot"
            className="glass-frosted-card rounded-[2rem] p-6 border border-white/90 hover:-translate-y-1 transition-all group flex flex-col justify-between gap-5"
          >
            <div className="relative rounded-2xl overflow-hidden border border-purple-300/50 bg-gradient-to-br from-[#ede9fe] via-[#f5f3ff] to-[#e0f2fe] h-56 p-4 shadow-inner flex flex-col justify-between">
              {/* Mini Frosted Browser Mock */}
              <div className="rounded-xl bg-white/85 backdrop-blur-md border border-white p-3 shadow-sm flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  <span className="ml-2 text-[10px] font-bold text-purple-950/55">
                    your-organization.com.np
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-purple-700 text-white text-[9px] font-black">
                  Voice + Chat Live
                </span>
              </div>

              <div className="grid grid-cols-12 gap-3 items-end pt-2">
                <div className="col-span-5 space-y-1.5">
                  <div className="px-2.5 py-1.5 rounded-xl bg-white/80 border border-white text-[10px] font-bold text-[#1e1b4b]">
                    ✓ Answers questions 24/7
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-white/80 border border-white text-[10px] font-bold text-[#1e1b4b]">
                    ✓ Captures lead details
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-white/80 border border-white text-[10px] font-bold text-[#1e1b4b]">
                    ✓ Syncs Customer CRM
                  </div>
                </div>

                {/* Popped-Open Violet Website Concierge Card */}
                <div className="col-span-7 rounded-2xl bg-gradient-to-br from-[#170f3d] to-[#3b1578] text-white p-3 border border-purple-300/40 shadow-xl space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-black">
                    <span className="flex items-center gap-1.5">
                      <Bot className="w-3.5 h-3.5 text-purple-300" />
                      Nexus Web AI
                    </span>
                    <span className="text-[9px] text-purple-200">Voice • Text</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white/10 text-[9px] leading-snug text-purple-50">
                    &ldquo;Ask me anything about our services by voice or text, or request a demo!&rdquo;
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-purple-600 text-[9px] font-black">
                      Let&apos;s Talk
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white/15 text-[9px] font-black">
                      Let&apos;s Chat
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-700/12 border border-purple-500/25 text-[10px] font-black uppercase tracking-wider text-purple-900">
                  Website Concierge • Voice + Text
                </div>
                <h2 className="text-xl font-black text-[#1e1b4b] group-hover:text-purple-700 transition-colors">
                  Website Voice AI Chatbot
                </h2>
                <p className="text-xs sm:text-sm font-medium text-purple-950/75 leading-relaxed">
                  Engages website visitors through real-time voice or text, explains your services
                  accurately, shares guided page links, and captures qualified leads directly into CRM.
                </p>
              </div>
              <span className="w-9 h-9 rounded-full bg-purple-700/12 text-purple-800 flex items-center justify-center shrink-0 group-hover:bg-purple-700 group-hover:text-white transition-colors">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </div>
          </Link>
        </section>

        {/* Extended 4 Crystal-Glassy Sections (Analytics, Plans/Outcome AI, Stage Selector, 3 AI Agents) */}
        <VisitorExtendedSections onOpenTrial={openModal} />
      </main>

      <footer className="glass-frosted-topbar border-t border-white/75 pt-6 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-semibold text-purple-950/70">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-purple-700" />
            <span className="font-black text-sm text-[#1e1b4b]">Nexus</span>
            <span>• Institutional Voice AI &amp; Customer 360° Platform</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/products/ai-cold-calling" className="hover:text-purple-800">
              AI Cold Calling
            </Link>
            <Link href="/products/customer-360-crm" className="hover:text-purple-800">
              Customer 360° CRM
            </Link>
            <Link href="/integrations" className="hover:text-purple-800">
              Integrations
            </Link>
            <Link href="/pricing" className="hover:text-purple-800">
              Pricing
            </Link>
            <Link href="/free-trial" className="text-purple-800 font-bold hover:underline">
              Official Free Trial
            </Link>
          </div>
        </div>
        <NexusCopyrightFooter variant="public" />
      </footer>
    </div>
  );
}
