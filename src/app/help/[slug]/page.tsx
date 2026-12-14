import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, Calendar } from 'lucide-react';
import { VisitorNavbar } from '@/components/public/VisitorNavbar';
import { NexusCopyrightFooter } from '@/components/layout/NexusCopyrightFooter';
import { HELP_ARTICLES } from '@/data/helpArticles';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildBreadcrumbSchema, BUSINESS_INFO, SITE_URL } from '@/lib/seo/seoConfig';

export function generateStaticParams() {
  return HELP_ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = HELP_ARTICLES.find((a) => a.slug === slug);
  if (!article) return {};
  const url = `${SITE_URL}/help/${article.slug}`;
  return {
    title: article.title,
    description: article.metaDescription,
    alternates: { canonical: url },
    openGraph: {
      type: 'article',
      url,
      title: article.title,
      description: article.metaDescription,
      images: [{ url: BUSINESS_INFO.ogImage, width: 1200, height: 630, alt: article.question }],
    },
    twitter: {
      card: 'summary_large_image',
      title: article.title,
      description: article.metaDescription,
      images: [BUSINESS_INFO.ogImage],
    },
  };
}

export default async function HelpArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = HELP_ARTICLES.find((a) => a.slug === slug);
  if (!article) notFound();

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Help & Guides', path: '/help' },
    { name: article.question, path: `/help/${article.slug}` },
  ]);

  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.question,
    description: article.metaDescription,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    author: { '@type': 'Organization', name: BUSINESS_INFO.name },
    publisher: { '@type': 'Organization', name: BUSINESS_INFO.name },
    mainEntityOfPage: `${SITE_URL}/help/${article.slug}`,
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: article.faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  return (
    <div className="min-h-screen text-[#1e1b4b] font-sans">
      <JsonLd data={[breadcrumbSchema, articleSchema, faqSchema]} />
      <VisitorNavbar />

      <main className="pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-8">
        <Link
          href="/help"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass-frosted-card text-xs font-extrabold text-purple-900 hover:bg-white/90 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Help &amp; Guides
        </Link>

        <article className="crystal-glass-box rounded-[2rem] p-8 sm:p-10 border border-white/85 space-y-6">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-purple-800">
            <Calendar className="w-3.5 h-3.5" /> Updated {article.updatedAt}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b] leading-tight">
            {article.question}
          </h1>

          <p className="text-sm sm:text-base font-medium text-[#1e1b4b] leading-relaxed bg-white/75 rounded-2xl p-4 border border-purple-200/70">
            {article.directAnswer}
          </p>

          <div className="space-y-5">
            {article.sections.map((sec) => (
              <section key={sec.heading} className="space-y-2">
                <h2 className="text-lg font-black text-[#1e1b4b]">{sec.heading}</h2>
                <p className="text-sm text-purple-950/80 leading-relaxed">{sec.body}</p>
              </section>
            ))}
          </div>

          <section aria-label="Frequently Asked Questions" className="pt-4 border-t border-purple-900/10 space-y-3">
            <h2 className="text-lg font-black text-[#1e1b4b]">Frequently Asked Questions</h2>
            <div className="space-y-3">
              {article.faqs.map((faq) => (
                <div key={faq.q} className="rounded-2xl bg-white/75 border border-purple-100 p-4 space-y-1">
                  <h3 className="text-sm font-black text-[#1e1b4b]">{faq.q}</h3>
                  <p className="text-xs sm:text-sm text-purple-950/80 leading-relaxed">{faq.a}</p>
                </div>
              ))}
            </div>
          </section>

          <div className="pt-4 flex flex-wrap items-center justify-between gap-3 border-t border-purple-900/10">
            <Link
              href={article.relatedService.href}
              className="px-5 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black inline-flex items-center gap-2 transition-colors"
            >
              {article.relatedService.label} <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/free-trial"
              className="px-5 py-2.5 rounded-xl bg-white border border-purple-200 text-purple-900 text-xs font-black hover:bg-purple-50 transition-colors"
            >
              Start Official Free Trial
            </Link>
          </div>
        </article>
      </main>

      <NexusCopyrightFooter variant="public" />
    </div>
  );
}
