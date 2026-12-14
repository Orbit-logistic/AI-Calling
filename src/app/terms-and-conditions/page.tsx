import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Scale, CheckCircle2, AlertTriangle, CreditCard } from 'lucide-react';
import { VisitorNavbar } from '@/components/public/VisitorNavbar';
import { NexusCopyrightFooter } from '@/components/layout/NexusCopyrightFooter';
import { BUSINESS_INFO, SITE_URL } from '@/lib/seo/seoConfig';

export const metadata: Metadata = {
  title: 'Terms & Conditions | Nexus AI Calling System',
  description:
    'Service terms, voice credit usage rules, and acceptable AI calling policies for Nexus AI Calling System.',
  alternates: { canonical: `${SITE_URL}/terms-and-conditions` },
  openGraph: {
    type: 'website',
    url: `${SITE_URL}/terms-and-conditions`,
    title: 'Terms & Conditions | Nexus AI Calling System',
    description: 'Terms and conditions for Nexus AI Calling System.',
    images: [{ url: BUSINESS_INFO.ogImage, width: 1200, height: 630, alt: 'Nexus AI Terms' }],
  },
};

export default function TermsAndConditionsPage() {
  return (
    <div className="min-h-screen text-[#1e1b4b] font-sans selection:bg-purple-500/25 flex flex-col">
      <VisitorNavbar />

      <main className="flex-1 pt-28 pb-16 px-4 sm:px-6 lg:px-8 max-w-5xl w-full mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full crystal-glass-box text-xs font-extrabold text-purple-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Home
          </Link>
          <Link
            href="/capabilities/dashboard"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-purple-700/12 border border-purple-500/25 text-xs font-extrabold text-purple-900 hover:bg-purple-700/20"
          >
            Open Main Dashboard
          </Link>
        </div>

        <article className="crystal-glass-box rounded-[2rem] p-7 sm:p-11 space-y-8">
          <header className="space-y-3 border-b border-purple-900/10 pb-6">
            <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-purple-700/12 border border-purple-500/25 text-purple-900 text-xs font-black uppercase tracking-wider">
              <Scale className="w-3.5 h-3.5" />
              Service Agreement
            </span>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[#1e1b4b]">
              Terms &amp; Conditions — NEXUS Platform
            </h1>
            <p className="text-xs sm:text-sm font-semibold text-purple-950/70">
              Operated by <strong>Smart soft &amp; Trade link Pvt.Ltd</strong> • Effective Date: November 28, 2026
            </p>
          </header>

          <section className="space-y-3">
            <h2 className="text-lg font-black flex items-center gap-2 text-[#1e1b4b]">
              <CheckCircle2 className="w-4 h-4 text-purple-700" />
              1. Acceptance of Terms &amp; Authorized Business Use
            </h2>
            <p className="text-sm leading-relaxed text-purple-950/80">
              By accessing or using the <strong>NEXUS</strong> platform powered by <strong>Smart soft &amp; Trade link Pvt.Ltd</strong>, your organization agrees to comply with these Terms &amp; Conditions. NEXUS is provisioned exclusively for verified businesses, public institutions, healthcare desks, and corporate teams — accounts registered for abuse, spam, or unauthorized automated dialing may be suspended immediately.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-black flex items-center gap-2 text-[#1e1b4b]">
              <AlertTriangle className="w-4 h-4 text-purple-700" />
              2. Lawful Calling, Cold Outreach &amp; DNC Compliance
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-sm text-purple-950/80 leading-relaxed">
              <li>
                Organizations operating <strong>AI Cold Calling</strong>, <strong>AI PBX Switching</strong>, or <strong>Voice Broadcasting</strong> are responsible for ensuring they have lawful permission or business justification to contact uploaded numbers.
              </li>
              <li>
                Organizations must honor opt-out / <strong>Do-Not-Call (DNC)</strong> requests promptly using NEXUS&apos;s built-in DNC marking and exclusion controls.
              </li>
              <li>
                Impersonation, fraudulent solicitation, emergency service interference, or deceptive AI scripts are strictly prohibited under applicable telecommunications laws.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-black flex items-center gap-2 text-[#1e1b4b]">
              <CreditCard className="w-4 h-4 text-purple-700" />
              3. Voice Minutes, Channel Capacity &amp; Account Governance
            </h2>
            <p className="text-sm leading-relaxed text-purple-950/80">
              Voice usage is metered against your organization&apos;s allocated voice minute balance and provisioned concurrent channel capacity. Platform administrators reserve the right to manage package assignments, concurrency limits, and service continuity based on active plan terms agreed with Smart soft &amp; Trade link Pvt.Ltd.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-black text-[#1e1b4b]">
              4. Intellectual Property &amp; Service Availability
            </h2>
            <p className="text-sm leading-relaxed text-purple-950/80">
              All NEXUS software, user interface designs, conversational orchestration workflows, and branding remain the intellectual property of <strong>Smart soft &amp; Trade link Pvt.Ltd</strong>. While we target continuous 24/7 operation for AI Receptionists, PBX routing, and Website Voice AI widgets, uninterrupted availability depends on carrier telephony lines and external cloud infrastructure outside our sole control.
            </p>
          </section>

          <section className="space-y-2 pt-2 border-t border-purple-900/10">
            <h2 className="text-base font-black text-[#1e1b4b]">
              5. Governing Law &amp; Related Policies
            </h2>
            <p className="text-sm leading-relaxed text-purple-950/80">
              These Terms &amp; Conditions are governed by the applicable laws of Nepal. Please also review our{' '}
              <Link href="/privacy-policy" className="text-purple-800 font-bold underline">
                Privacy Policy
              </Link>{' '}
              for details on how voice recordings, call summaries, and CRM data are protected.
            </p>
          </section>
        </article>
      </main>

      <NexusCopyrightFooter variant="public" />
    </div>
  );
}
