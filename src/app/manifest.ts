import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '設備博士｜住宅設備・照明の後継機種AI診断',
    short_name: '設備博士',
    description: '写真から既存機器を特定し、後継機種と必要部材を案内',
    start_url: '/',
    display: 'standalone',
    background_color: '#f1f5f9',
    theme_color: '#2563eb',
    icons: [
      {
        src: '/hakase.jpg',
        sizes: '512x512',
        type: 'image/jpeg',
      },
    ],
  };
}
