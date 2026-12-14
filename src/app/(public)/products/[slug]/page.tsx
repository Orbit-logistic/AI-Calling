import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  HelpCircle,
  MessageSquare,
  Mic,
  Sparkles,
} from 'lucide-react';
import { VisitorNavbar } from '@/components/public/VisitorNavbar';
import { NexusCopyrightFooter } from '@/components/layout/NexusCopyrightFooter';
import { FEATURE_CATALOG, PRODUCT_MENU_GROUPS } from '@/lib/public/catalog';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildBreadcrumbSchema, BUSINESS_INFO, SITE_URL } from '@/lib/seo/seoConfig';

const SLUG_ALIASES: Record<string, string> = {
  'omnichannel-gateway': 'omnichannel-inbox',
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const resolvedSlug = SLUG_ALIASES[slug] || slug;
  const item = FEATURE_CATALOG[resolvedSlug];
  if (!item) return {};
  const url = `${SITE_URL}/products/${resolvedSlug}`;
  const title = `${item.title} | Nexus AI`.slice(0, 60);
  const description = item.shortDesc.slice(0, 155);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      url,
      title,
      description,
      images: [{ url: BUSINESS_INFO.ogImage, width: 1200, height: 630, alt: item.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [BUSINESS_INFO.ogImage],
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const resolvedSlug = SLUG_ALIASES[slug] || slug;
  const item = FEATURE_CATALOG[resolvedSlug];

  if (!item) {
    notFound();
  }

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: item.title, path: `/products/${resolvedSlug}` },
  ]);

  const serviceSchema = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: item.title,
    description: item.shortDesc,
    provider: {
      '@type': 'Organization',
      name: BUSINESS_INFO.name,
      url: SITE_URL,
    },
    areaServed: ['Nepal', 'Worldwide'],
    url: `${SITE_URL}/products/${resolvedSlug}`,
  };

  return (
    <div className="min-h-screen text-[#1e1b4b] font-sans selection:bg-purple-500/25">
      <JsonLd data={[breadcrumbSchema, serviceSchema]} />
      <VisitorNavbar />

      <main className="pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-12">
        {/* Back + Category Breadcrumb */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass-frosted-card text-xs font-extrabold text-purple-900 hover:bg-white/90 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Nexus Overview
          </Link>

          <span className="px-3.5 py-1.5 rounded-full bg-purple-700/12 border border-purple-500/25 text-[11px] font-black uppercase tracking-wider text-purple-900">
            {item.groupLabel}
          </span>
        </div>

        {/* Crystal-Glassy Hero Card */}
        <section className="crystal-glass-box rounded-[2rem] p-8 sm:p-12 border border-white/85 relative overflow-hidden">
          <div className="max-w-3xl space-y-5 relative z-10">
            {item.badge && (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-gradient-to-r from-orange-500/15 to-rose-500/20 border border-rose-400/35 text-rose-800 text-xs font-black uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                {item.badge}
              </span>
            )}
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-[#1e1b4b] leading-tight">
              {item.title}
            </h1>
            <p className="text-base sm:text-lg text-purple-950/75 font-medium leading-relaxed">
              {item.heroTagline}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/free-trial"
                className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 hover:from-purple-600 hover:to-violet-600 text-white text-sm font-black shadow-[0_10px_25px_-6px_rgba(109,40,217,0.5)] inline-flex items-center gap-2 transition-transform hover:scale-[1.02]"
              >
                Start Official Free Trial <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/login"
                className="px-6 py-3.5 rounded-2xl bg-white/75 hover:bg-white border border-purple-300/60 text-sm font-extrabold text-[#1e1b4b] transition-colors"
              >
                Existing Team Sign In
              </Link>
            </div>
          </div>

          {item.slug === 'ai-business-receptionist' && (
            <div className="mt-8 rounded-3xl overflow-hidden border border-white/80 bg-[#170f3d] grid grid-cols-1 md:grid-cols-12 shadow-xl">
              <div className="md:col-span-5 relative min-h-[260px]">
                <Image
                  src="/images/nexus-receptionist-desk.jpg"
                  alt="AI Business Receptionist managing calls at Nexus front desk"
                  fill
                  sizes="(max-width: 768px) 100vw, 420px"
                  className="object-cover object-top"
                />
              </div>
              <div className="md:col-span-7 p-6 sm:p-8 text-white space-y-4 flex flex-col justify-center bg-gradient-to-br from-[#1b1245] to-[#2e1065]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-purple-200">
                    Front Desk Call Console • Live Preview
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black">
                    ● First-Ring Active
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="p-3 rounded-xl bg-white/10 border border-white/15 flex items-center justify-between">
                    <div>
                      <div className="font-black">Jordan P. • Citizen Desk</div>
                      <div className="text-purple-200 text-[11px]">Scheduled callback for Thu 10:30 AM</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-purple-600 text-[10px] font-black">BOOKED</span>
                  </div>
                  <div className="p-3 rounded-xl bg-white/10 border border-white/15 flex items-center justify-between">
                    <div>
                      <div className="font-black">Sita K. • Urgent Billing</div>
                      <div className="text-purple-200 text-[11px]">Transferred live with AI call summary → Ext 101</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-sky-500/25 text-sky-200 text-[10px] font-black">HANDOFF</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {item.slug === 'website-voice-ai-chatbot' && (
            <div className="mt-8 rounded-3xl border border-purple-300/50 bg-gradient-to-br from-[#ede9fe] via-[#f5f3ff] to-[#e0f2fe] p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center shadow-inner">
              <div className="md:col-span-6 space-y-3">
                <span className="text-xs font-black uppercase tracking-wider text-purple-800">
                  Interactive Website Assistant
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-[#1e1b4b]">
                  Voice + Text Concierge Right on Your Website
                </h2>
                <p className="text-xs sm:text-sm font-medium text-purple-950/75 leading-relaxed">
                  Visitors can speak live with microphone audio or chat in Nepali/English — backed by your Google Cloud AI engines once activated.
                </p>
              </div>
              <div className="md:col-span-6 rounded-2xl bg-gradient-to-br from-[#170f3d] to-[#3b1578] text-white p-5 border border-purple-300/40 shadow-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs font-black">
                    <Bot className="w-4 h-4 text-purple-300" /> Nexus Website Voice AI
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-purple-600/60 text-[10px] font-black">LIVE</span>
                </div>
                <div className="p-3 rounded-xl bg-white/10 text-xs text-purple-50">
                  &ldquo;Hi! Ask about AI Cold Calling, Office Extensions, or start your Official Free Trial right here.&rdquo;
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-purple-600 text-[11px] font-black">
                    <Mic className="w-3.5 h-3.5" /> Let&apos;s Talk
                  </span>
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/15 text-[11px] font-black">
                    <MessageSquare className="w-3.5 h-3.5" /> Let&apos;s Chat
                  </span>
                </div>
              </div>
            </div>
          )}

          {item.slug === 'ai-pbx-system' && (
            <div className="mt-8 rounded-3xl border border-purple-300/50 bg-gradient-to-br from-[#f3e8ff] via-[#f5f3ff] to-[#e0e7ff] p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-6 space-y-3">
                <span className="text-xs font-black uppercase tracking-wider text-purple-800">
                  Voice Command vs Legacy Keypad
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-[#1e1b4b]">
                  Intelligent Voice Routing Connected to Your Extensions &amp; CRM
                </h2>
                <p className="text-xs sm:text-sm font-medium text-purple-950/75 leading-relaxed">
                  Replace &ldquo;Press 1, Press 2&rdquo; trees with spoken Nepali/English routing that transfers directly to online staff extensions and records outcomes in Customer 360° CRM.
                </p>
              </div>
              <div className="md:col-span-6 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/85 border border-rose-200 p-4 space-y-2">
                  <span className="inline-block px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                    OLD KEYPAD
                  </span>
                  <div className="text-xs font-black text-[#1e1b4b]">&ldquo;Press 1 for Sales...&rdquo;</div>
                  <p className="text-[11px] text-rose-700 font-semibold">Slow IVR menus &amp; manual routing</p>
                </div>
                <div className="rounded-2xl bg-gradient-to-br from-[#2e1065] to-[#4c1d95] text-white p-4 space-y-2 shadow-lg">
                  <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 text-[10px] font-black">
                    NEXUS AI PBX
                  </span>
                  <div className="text-xs font-black">&ldquo;Route me to Billing&rdquo;</div>
                  <p className="text-[11px] text-purple-200 font-semibold">Instant Ext handoff + CRM sync</p>
                </div>
              </div>
            </div>
          )}

          {/* 3 Frosted Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-8 pt-8 border-t border-purple-950/10">
            {item.metrics.map((metric) => {
              const accentClass =
                metric.tone === 'rose'
                  ? 'text-rose-700 border-rose-300/50 bg-rose-500/10'
                  : metric.tone === 'sky'
                    ? 'text-sky-800 border-sky-300/50 bg-sky-500/10'
                    : 'text-purple-800 border-purple-400/35 bg-purple-700/10';
              return (
                <div
                  key={metric.label}
                  className={`rounded-2xl p-5 border backdrop-blur-md ${accentClass}`}
                >
                  <div className="text-2xl sm:text-3xl font-black">{metric.value}</div>
                  <div className="text-xs font-bold opacity-80 mt-1">{metric.label}</div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Key Operational Capabilities */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 glass-frosted-card rounded-3xl p-7 space-y-4">
            <h2 className="text-2xl font-black text-[#1e1b4b]">Core Capabilities</h2>
            <p className="text-sm font-medium text-purple-950/70">
              Clean operational tools designed directly for customer teams, officers, and
              supervisors — with internal complexity managed safely behind the scenes.
            </p>
            <ul className="space-y-3 pt-2">
              {item.highlights.map((hl) => (
                <li key={hl} className="flex items-start gap-3 text-sm font-semibold text-[#1e1b4b]">
                  <CheckCircle2 className="w-5 h-5 text-purple-700 shrink-0 mt-0.5" />
                  <span>{hl}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {item.workflowSteps.map((step) => (
              <div key={step.step} className="glass-frosted-card rounded-3xl p-6 space-y-2.5">
                <span className="inline-flex w-10 h-10 rounded-2xl bg-gradient-to-br from-purple-700 to-violet-700 text-white font-black text-sm items-center justify-center shadow-md">
                  {step.step}
                </span>
                <h3 className="text-lg font-black text-[#1e1b4b]">{step.title}</h3>
                <p className="text-xs sm:text-sm font-medium text-purple-950/70 leading-relaxed">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Frequently Asked Questions */}
        {item.faqs.length > 0 && (
          <section className="glass-frosted-card rounded-3xl p-7 sm:p-9 space-y-5">
            <div className="flex items-center gap-2.5">
              <HelpCircle className="w-5 h-5 text-purple-700" />
              <h2 className="text-xl font-black text-[#1e1b4b]">Frequently Asked Questions</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {item.faqs.map((faq) => (
                <div
                  key={faq.q}
                  className="rounded-2xl bg-white/70 border border-white/90 p-5 space-y-1.5"
                >
                  <h3 className="text-sm font-black text-[#1e1b4b]">{faq.q}</h3>
                  <p className="text-xs sm:text-sm font-medium text-purple-950/75 leading-relaxed">
                    {faq.a}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Explore Other Nexus Modules */}
        <section className="space-y-4">
          <h2 className="text-lg font-black text-[#1e1b4b]">Explore Related Capabilities</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {PRODUCT_MENU_GROUPS.filter((g) => g.slug !== item.slug)
              .slice(0, 3)
              .map((group) => (
                <Link
                  key={group.id}
                  href={`/products/${group.slug}`}
                  className="glass-frosted-card rounded-2xl p-5 hover:border-purple-400 transition-all group"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <h3 className="text-sm font-black text-[#1e1b4b] group-hover:text-purple-700">
                      {group.label}
                    </h3>
                    <ArrowRight className="w-4 h-4 text-purple-700" />
                  </div>
                  <p className="text-xs font-medium text-purple-950/70">{group.summary}</p>
                </Link>
              ))}
          </div>
        </section>
      </main>

      <NexusCopyrightFooter variant="public" />
    </div>
  );
}
