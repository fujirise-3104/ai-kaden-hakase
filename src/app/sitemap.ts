import type { MetadataRoute } from 'next';

const SITE_URL = ['https', '://', 'setsubi-hakasepro', '.', 'jp'].join('');

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
  ];
}
