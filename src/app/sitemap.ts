import type { MetadataRoute } from 'next';
import { CATEGORY_SEO_LIST } from '@/data/categories';

const SITE_URL = ['https', '://', 'setsubi-hakasepro', '.', 'jp'].join('');

export default function sitemap(): MetadataRoute.Sitemap {
  const categoryPages: MetadataRoute.Sitemap = CATEGORY_SEO_LIST.map((item) => ({
    url: `${SITE_URL}/category/${item.slug}`,
    lastModified: new Date(),
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  return [
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    ...categoryPages,
  ];
}
