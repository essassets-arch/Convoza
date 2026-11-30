import type { MetadataRoute } from 'next';
import { SITE_URL } from '../lib/seo';
import { FREE_TOOLS } from '../data/tools';
import { COMPETITOR_COMPARISONS } from '../data/comparisons';
import { INTEGRATION_GUIDES } from '../data/integrations';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const staticRoutes: Array<{
    path: string;
    priority: number;
    changeFrequency: 'daily' | 'weekly' | 'monthly';
  }> = [
    { path: '', priority: 1.0, changeFrequency: 'weekly' },
    { path: '/features', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/pricing', priority: 0.95, changeFrequency: 'weekly' },
    { path: '/whatsapp-automation', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/bulk-messaging', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/shared-inbox', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/templates', priority: 0.85, changeFrequency: 'weekly' },
    { path: '/tools', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/compare', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/integrations', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/api-docs', priority: 0.8, changeFrequency: 'monthly' },
    { path: '/about', priority: 0.75, changeFrequency: 'monthly' },
    { path: '/contact', priority: 0.8, changeFrequency: 'monthly' },
    { path: '/register', priority: 0.8, changeFrequency: 'monthly' },
    { path: '/privacy', priority: 0.4, changeFrequency: 'monthly' },
    { path: '/terms', priority: 0.4, changeFrequency: 'monthly' },
    { path: '/acceptable-use', priority: 0.4, changeFrequency: 'monthly' },
  ];

  const entries: MetadataRoute.Sitemap = staticRoutes.map((r) => ({
    url: r.path ? `${SITE_URL}${r.path}` : SITE_URL,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));

  for (const tool of FREE_TOOLS) {
    entries.push({
      url: `${SITE_URL}/tools/${tool.slug}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.92,
    });
  }

  for (const comp of COMPETITOR_COMPARISONS) {
    entries.push({
      url: `${SITE_URL}/compare/${comp.slug}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.88,
    });
  }

  for (const integ of INTEGRATION_GUIDES) {
    entries.push({
      url: `${SITE_URL}/integrations/${integ.slug}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.88,
    });
  }

  return entries;
}
