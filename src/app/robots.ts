import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo/seoConfig';

const PUBLIC_ALLOW = [
  '/',
  '/products/',
  '/pricing',
  '/integrations',
  '/help',
  '/agents',
  '/free-trial',
  '/privacy-policy',
  '/terms-and-conditions',
];

const PRIVATE_DISALLOW = [
  '/api/',
  '/admin/',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/update-password',
  '/capabilities/',
  '/dashboard-router/',
  '/billing/',
  '/team/',
  '/omnichannel/',
  '/social-commerce/',
  '/social-integrations/',
  '/commerce/',
  '/call-forwarding/',
  '/demo/',
  '/embed/',
  '/activate/',
  '/auth/',
  '/_next/',
];

export default function robots(): MetadataRoute.Robots {
  const crawlers = [
    '*',
    'Googlebot',
    'Bingbot',
    'OAI-SearchBot',
    'ChatGPT-User',
    'PerplexityBot',
    'Perplexity-User',
    'Claude-User',
    'Claude-SearchBot',
  ];

  return {
    rules: crawlers.map((userAgent) => ({
      userAgent,
      allow: PUBLIC_ALLOW,
      disallow: PRIVATE_DISALLOW,
    })),
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
