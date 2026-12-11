import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/products',
          '/pricing',
          '/integrations',
          '/privacy-policy',
          '/terms-and-conditions',
          '/free-trial',
        ],
        disallow: [
          '/api/',
          '/admin/',
          '/capabilities/',
          '/dashboard-router/',
          '/billing/',
          '/team/',
          '/omnichannel/',
          '/social-commerce/',
          '/embed/',
          '/activate/',
          '/auth/',
          '/_next/',
        ],
      },
    ],
  };
}
