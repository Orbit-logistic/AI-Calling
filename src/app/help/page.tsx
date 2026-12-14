import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookOpen } from 'lucide-react';
import { VisitorNavbar } from '@/components/public/VisitorNavbar';
import { NexusCopyrightFooter } from '@/components/layout/NexusCopyrightFooter';
import { HELP_ARTICLES } from '@/data/helpArticles';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildBreadcrumbSchema, BUSINESS_INFO, SITE_URL } from '@/lib/seo/seoConfig';

export const metadata: Metadata = {
  title: 'Help & Guides | Nexus AI Calling System',
  description:
    'Plain-English guides on 24/7 Nepali & English AI Receptionist, SIP/PABX setup, pricing credits, and sector CRM.',
  alternates: { canonical: `${SITE_URL}/help` },
  openGraph: {
    type: 'website',
    url: `${SITE_URL}/help`,
    title: 'Help & Guides | Nexus AI Calling System',
    description:
      'Answers to common questions about Nexus AI Calling System, SIP/PABX integration, pricing, and industry use cases.',
    images: [{ url: BUSINESS_INFO.ogImage, width: 1200, height: 630, alt: 'Nexus AI Help Guides' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Help & Guides | Nexus AI Calling System',
    description:
      'Plain-English guides on 24/7 Nepali & English AI Receptionist, SIP/PABX setup, and sector CRM.',
    images: [BUSINESS_INFO.ogImage],
  },
};

export default function HelpIndexPage() {
  const breadcrumb = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Help & Guides', path: '/help' },
  ]);

  return (
    <div className="min-h-screen text-[#1e1b4b] font-sans">
      <JsonLd data={breadcrumb} />
      <VisitorNavbar />

      <main className="pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-8">
        <header className="crystal-glass-box rounded-[2rem] p-8 sm:p-10 border border-white/85 space-y-3">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-100 text-purple-900 text-xs font-black uppercase tracking-wider">
            <BookOpen className="w-3.5 h-3.5" /> Nexus AI Knowledge Guides
          </span>
          <h1 className="text-3xl sm:text-4xl font-black text-[#1e1b4b]">
            Nexus AI Calling System Help &amp; Buying Guides
          </h1>
          <p className="text-sm sm:text-base text-purple-950/75 max-w-3xl">
            Clear answers to the most common questions about 24/7 Nepali and English AI Receptionists, SIP/PABX landline integration, per-minute credits, and industry workflows.
          </p>
        </header>

        <section aria-label="Help Articles" className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {HELP_ARTICLES.map((article) => (
            <article
              key={article.slug}
              className="glass-frosted-card rounded-3xl p-6 flex flex-col justify-between gap-4 border border-white/80"
            >
              <div className="space-y-2.5">
                <div className="text-[11px] font-bold text-purple-800">
                  Updated {article.updatedAt}
                </div>
                <h2 className="text-lg font-black text-[#1e1b4b] leading-snug">
                  <Link href={`/help/${article.slug}`} className="hover:text-purple-700 transition-colors">
                    {article.question}
                  </Link>
                </h2>
                <p className="text-xs text-purple-950/75 leading-relaxed">
                  {article.directAnswer}
                </p>
              </div>
              <Link
                href={`/help/${article.slug}`}
                className="inline-flex items-center gap-1.5 text-xs font-black text-purple-800 hover:underline"
              >
                Read full guide <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </article>
          ))}
        </section>
      </main>

      <NexusCopyrightFooter variant="public" />
    </div>
  );
}
