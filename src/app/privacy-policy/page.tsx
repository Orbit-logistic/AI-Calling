import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck, Lock, Database, FileCheck2, PhoneCall } from 'lucide-react';
import { VisitorNavbar } from '@/components/public/VisitorNavbar';
import { NexusCopyrightFooter } from '@/components/layout/NexusCopyrightFooter';
import { BUSINESS_INFO, SITE_URL } from '@/lib/seo/seoConfig';

export const metadata: Metadata = {
  title: 'Privacy Policy | Nexus AI Calling System',
  description:
    'Read how Nexus AI Calling System protects voice call data, Google OAuth tokens, OTP logs, and CRM records.',
  alternates: { canonical: `${SITE_URL}/privacy-policy` },
  openGraph: {
    type: 'website',
    url: `${SITE_URL}/privacy-policy`,
    title: 'Privacy Policy | Nexus AI Calling System',
    description: 'Data privacy and security practices for Nexus AI Calling System.',
    images: [{ url: BUSINESS_INFO.ogImage, width: 1200, height: 630, alt: 'Nexus AI Privacy Policy' }],
  },
};

export default function PrivacyPolicyPage() {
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
              <ShieldCheck className="w-3.5 h-3.5" />
              Official Legal Policy
            </span>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[#1e1b4b]">
              Privacy Policy — NEXUS Voice AI Platform
            </h1>
            <p className="text-xs sm:text-sm font-semibold text-purple-950/70">
              Operated by <strong>Smart soft &amp; Trade link Pvt.Ltd</strong> • Effective Date: November 28, 2026
            </p>
          </header>

          <section className="space-y-3">
            <h2 className="text-lg font-black flex items-center gap-2 text-[#1e1b4b]">
              <Lock className="w-4 h-4 text-purple-700" />
              1. Scope &amp; Commitment to Data Privacy
            </h2>
            <p className="text-sm leading-relaxed text-purple-950/80">
              <strong>Smart soft &amp; Trade link Pvt.Ltd</strong> (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;NEXUS&rdquo;) respects the privacy of all organizations, municipalities, healthcare providers, financial teams, corporate staff, and end callers using our AI Voice Calling, AI PBX Switching, AI Business Receptionist, AI Cold Calling, Website Voice AI Chatbot, Omnichannel Inbox, and Customer 360° CRM platform.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-black flex items-center gap-2 text-[#1e1b4b]">
              <Database className="w-4 h-4 text-purple-700" />
              2. Information We Collect &amp; Process
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-sm text-purple-950/80 leading-relaxed">
              <li>
                <strong>Organization Account &amp; Trial Registration Data:</strong> Contact names, official emails, verified mobile numbers, institution names, department roles, and workspace configurations provided during Official Trial registration or onboarding.
              </li>
              <li>
                <strong>Telephony &amp; Voice Interaction Data:</strong> Inbound and outbound call metadata (duration, status, timestamps, public caller/extension labels), conversational transcripts, AI call summaries, and office extension routing preferences processed strictly on behalf of the subscribing organization.
              </li>
              <li>
                <strong>Customer 360° CRM &amp; Omnichannel Records:</strong> Contact profiles, notes, support tickets, follow-up reminders, WhatsApp/Messenger/Instagram conversation threads, and organization-entered NPR service transaction records.
              </li>
              <li>
                <strong>Knowledge Base Content:</strong> Documents, FAQs, pitch templates, and scripts uploaded by authorized organization administrators to ground AI responses.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-black flex items-center gap-2 text-[#1e1b4b]">
              <PhoneCall className="w-4 h-4 text-purple-700" />
              3. Multi-Tenant Data Isolation &amp; White-Label Security
            </h2>
            <p className="text-sm leading-relaxed text-purple-950/80">
              Each client organization operates inside an isolated workspace tenant. One organization&apos;s call logs, customer contacts, transcripts, office extensions, and CRM records are strictly inaccessible to any other organization. Access is authenticated per user session and enforced by role-based controls between Organization Members and Platform Super Administrators.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-black flex items-center gap-2 text-[#1e1b4b]">
              <FileCheck2 className="w-4 h-4 text-purple-700" />
              4. Data Retention, AI Processing &amp; Caller Rights
            </h2>
            <p className="text-sm leading-relaxed text-purple-950/80">
              We do not sell organization contact lists or customer voice recordings to third parties. Voice audio streams and text prompts are transmitted securely only to configured AI processing services solely to generate live spoken replies, transcripts, call routing intents, and CRM summaries. Subscribing organizations retain full ownership of their CRM records and may add Do-Not-Call (DNC) flags or request account deletion or export at any time through their Platform Administrator.
            </p>
          </section>

          <section className="space-y-2 pt-2 border-t border-purple-900/10">
            <h2 className="text-base font-black text-[#1e1b4b]">
              5. Policy Updates &amp; Contact
            </h2>
            <p className="text-sm leading-relaxed text-purple-950/80">
              Smart soft &amp; Trade link Pvt.Ltd may revise this Privacy Policy to reflect operational or regulatory updates in Nepal and partner jurisdictions. For official privacy inquiries, organizations may reach out through their assigned NEXUS account coordinator or the{' '}
              <Link href="/free-trial" className="text-purple-800 font-bold underline">
                Official Contact &amp; Trial Portal
              </Link>.
            </p>
          </section>
        </article>
      </main>

      <NexusCopyrightFooter variant="public" />
    </div>
  );
}
