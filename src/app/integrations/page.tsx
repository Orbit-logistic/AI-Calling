import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Layers } from 'lucide-react';
import { VisitorNavbar } from '@/components/public/VisitorNavbar';
import { NexusCopyrightFooter } from '@/components/layout/NexusCopyrightFooter';
import { INTEGRATIONS_LIST } from '@/lib/public/catalog';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildBreadcrumbSchema, BUSINESS_INFO, SITE_URL } from '@/lib/seo/seoConfig';

export const metadata: Metadata = {
  title: 'SIP, Google & WhatsApp Integrations | Nexus AI',
  description:
    'Connect Yeastar/Asterisk SIP PBX, Google Calendar, Gmail OAuth, WhatsApp, and SMS OTP in one AI calling platform.',
  alternates: { canonical: `${SITE_URL}/integrations` },
  openGraph: {
    type: 'website',
    url: `${SITE_URL}/integrations`,
    title: 'SIP, Google & WhatsApp Integrations | Nexus AI',
    description:
      'Connect SIP/PABX, Google Calendar, Gmail, WhatsApp, and SMS OTP into one unified AI calling workspace.',
    images: [{ url: BUSINESS_INFO.ogImage, width: 1200, height: 630, alt: 'Nexus AI Integrations' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SIP, Google & WhatsApp Integrations | Nexus AI',
    description:
      'Connect SIP/PABX, Google Calendar, Gmail, WhatsApp, and SMS OTP into one unified AI calling workspace.',
    images: [BUSINESS_INFO.ogImage],
  },
};

export default function IntegrationsPage() {
  return (
    <div className="min-h-screen text-[#1e1b4b] font-sans selection:bg-purple-500/25 flex flex-col">
      <JsonLd data={buildBreadcrumbSchema([{ name: 'Home', path: '/' }, { name: 'Integrations', path: '/integrations' }])} />
      <VisitorNavbar />

      <main className="flex-1 pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-6xl w-full mx-auto space-y-10">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full glass-frosted-card text-xs font-extrabold uppercase tracking-wider text-purple-900">
            <Layers className="w-3.5 h-3.5 text-purple-700" />
            Seamless Ecosystem Integrations
          </span>
          <h1 className="text-3xl sm:text-5xl font-black text-[#1e1b4b] tracking-tight">
            Connect Voice, Social &amp; CRM Effortlessly
          </h1>
          <p className="text-sm sm:text-base text-purple-950/75 font-medium">
            Every Nexus organization workspace unifies customer calling, social messaging,
            follow-ups, and spreadsheets automatically.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {INTEGRATIONS_LIST.map((item) => (
            <div key={item.name} className="glass-frosted-card rounded-3xl p-7 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-purple-800">
                    {item.category}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-purple-700/12 border border-purple-500/25 text-[10px] font-black text-purple-900">
                    {item.badge}
                  </span>
                </div>
                <h2 className="text-xl font-black text-[#1e1b4b] mb-2">{item.name}</h2>
                <p className="text-xs sm:text-sm font-medium text-purple-950/75 leading-relaxed">
                  {item.desc}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-bold text-purple-800 pt-2 border-t border-purple-900/10">
                <CheckCircle2 className="w-4 h-4 text-purple-700" />
                Included in Organization Workspace
              </div>
            </div>
          ))}
        </div>

        <div className="glass-frosted-card rounded-3xl p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-black text-[#1e1b4b]">
              Ready to connect your organization channels?
            </h2>
            <p className="text-xs sm:text-sm font-medium text-purple-950/70 mt-1">
              Submit your official trial request and we will activate your workspace cleanly.
            </p>
          </div>
          <Link
            href="/free-trial"
            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-sm font-black inline-flex items-center gap-2 shadow-lg shrink-0"
          >
            Start Free Trial <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </main>

      <NexusCopyrightFooter variant="public" />
    </div>
  );
}
