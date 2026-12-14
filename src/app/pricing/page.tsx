import React from 'react';
import type { Metadata } from 'next';
import { PricingShowcase } from '@/components/public/PricingShowcase';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildBreadcrumbSchema, BUSINESS_INFO, SITE_URL } from '@/lib/seo/seoConfig';

export const metadata: Metadata = {
  title: 'Pricing & Plans | Nexus AI Calling System',
  description:
    'Explore prepaid voice credits, channel plans, and enterprise AI receptionist pricing for Nepal and global teams.',
  alternates: { canonical: `${SITE_URL}/pricing` },
  openGraph: {
    type: 'website',
    url: `${SITE_URL}/pricing`,
    title: 'Pricing & Plans | Nexus AI Calling System',
    description:
      'Transparent voice credit and channel plans for AI Receptionist, Cold Calling, and Smart PBX.',
    images: [{ url: BUSINESS_INFO.ogImage, width: 1200, height: 630, alt: 'Nexus AI Pricing' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Pricing & Plans | Nexus AI Calling System',
    description:
      'Transparent voice credit and channel plans for AI Receptionist, Cold Calling, and Smart PBX.',
    images: [BUSINESS_INFO.ogImage],
  },
};

export default function PricingPage() {
  return (
    <>
      <JsonLd data={buildBreadcrumbSchema([{ name: 'Home', path: '/' }, { name: 'Pricing', path: '/pricing' }])} />
      <PricingShowcase />
    </>
  );
}
