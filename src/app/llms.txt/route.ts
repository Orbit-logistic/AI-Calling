import { NextResponse } from 'next/server';
import { FEATURE_CATALOG } from '@/lib/public/catalog';
import { HELP_ARTICLES } from '@/data/helpArticles';
import { BUSINESS_INFO, SITE_URL } from '@/lib/seo/seoConfig';

export const dynamic = 'force-static';

export function GET() {
  const productLines = Object.values(FEATURE_CATALOG)
    .slice(0, 14)
    .map((item) => `- [${item.title}](${SITE_URL}/products/${item.slug}): ${item.shortDesc}`);

  const helpLines = HELP_ARTICLES.map(
    (a) => `- [${a.question}](${SITE_URL}/help/${a.slug}): ${a.metaDescription}`
  );

  const lines = [
    `# ${BUSINESS_INFO.name}`,
    '',
    `> ${BUSINESS_INFO.name} (${SITE_URL}) provides a 24/7 AI Receptionist in Nepali and English, AI Cold Calling, Voice Broadcasting, OTP-verified Email & WhatsApp AI File Sender, Smart Office & AI PBX (SIP/PABX), and sector-aware Customer 360° CRM for hospitals, hotels, schools, government offices, and enterprises in Nepal and worldwide.`,
    '',
    '## Contact',
    `- Website: ${SITE_URL}`,
    `- Phone / WhatsApp: ${BUSINESS_INFO.phone}`,
    `- Email: ${BUSINESS_INFO.email}`,
    `- Address: ${BUSINESS_INFO.address}`,
    `- Office Hours: ${BUSINESS_INFO.openingHours}`,
    `- Service Area: ${BUSINESS_INFO.region}`,
    '',
    '## Key Pages',
    `- [Home](${SITE_URL}/): Overview of Nexus AI Calling System, Voice AI, and Smart PBX`,
    `- [Pricing & Plans](${SITE_URL}/pricing): Prepaid voice credit and enterprise channel plans`,
    `- [Integrations](${SITE_URL}/integrations): SIP/PABX, Google Calendar, Gmail, WhatsApp, and SMS OTP`,
    `- [Official Free Trial](${SITE_URL}/free-trial): Request organization workspace provisioning`,
    `- [Help & Buying Guides](${SITE_URL}/help): Answers to common questions on Nepali/English Voice AI`,
    '',
    '## Products & Capabilities',
    ...productLines,
    '',
    '## Help & AEO Guides',
    ...helpLines,
  ];

  return new NextResponse(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
