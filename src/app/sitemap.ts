import type { MetadataRoute } from 'next';
import { FEATURE_CATALOG } from '@/lib/public/catalog';
import { HELP_ARTICLES } from '@/data/helpArticles';
import { SITE_URL } from '@/lib/seo/seoConfig';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const staticRoutes: Array<{ path: string; priority: number; changeFrequency: 'weekly' | 'monthly' }> = [
    { path: '', priority: 1.0, changeFrequency: 'weekly' },
    { path: '/pricing', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/integrations', priority: 0.85, changeFrequency: 'weekly' },
    { path: '/help', priority: 0.85, changeFrequency: 'weekly' },
    { path: '/free-trial', priority: 0.85, changeFrequency: 'monthly' },
    { path: '/agents', priority: 0.75, changeFrequency: 'monthly' },
    { path: '/privacy-policy', priority: 0.4, changeFrequency: 'monthly' },
    { path: '/terms-and-conditions', priority: 0.4, changeFrequency: 'monthly' },
  ];

  const productRoutes: MetadataRoute.Sitemap = Object.keys(FEATURE_CATALOG).map((slug) => ({
    url: `${SITE_URL}/products/${slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  const helpRoutes: MetadataRoute.Sitemap = HELP_ARTICLES.map((article) => ({
    url: `${SITE_URL}/help/${article.slug}`,
    lastModified: new Date(article.updatedAt),
    changeFrequency: 'monthly',
    priority: 0.8,
  }));

  return [
    ...staticRoutes.map((r) => ({
      url: `${SITE_URL}${r.path}`,
      lastModified: now,
      changeFrequency: r.changeFrequency,
      priority: r.priority,
    })),
    ...productRoutes,
    ...helpRoutes,
  ];
}
