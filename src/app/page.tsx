import React from 'react';
import type { Metadata } from 'next';
import { VisitorLandingContent } from '@/components/public/VisitorLandingContent';
import { BUSINESS_INFO, SITE_URL } from '@/lib/seo/seoConfig';

export const metadata: Metadata = {
  title: 'AI Receptionist & Voice AI | Nexus AI Calling System',
  description:
    '24/7 Nepali & English AI Receptionist, SIP/PABX, AI Cold Calling, and Customer 360° CRM for hospitals, hotels & offices.',
  alternates: { canonical: SITE_URL },
  openGraph: {
    type: 'website',
    url: SITE_URL,
    title: 'AI Receptionist & Voice AI | Nexus AI Calling System',
    description:
      '24/7 Nepali & English AI Receptionist, SIP/PABX, AI Cold Calling, and Customer 360° CRM for hospitals, hotels & offices.',
    images: [{ url: BUSINESS_INFO.ogImage, width: 1200, height: 630, alt: BUSINESS_INFO.name }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AI Receptionist & Voice AI | Nexus AI Calling System',
    description:
      '24/7 Nepali & English AI Receptionist, SIP/PABX, AI Cold Calling, and Customer 360° CRM.',
    images: [BUSINESS_INFO.ogImage],
  },
};

export default function LandingPage() {
  return <VisitorLandingContent />;
}
