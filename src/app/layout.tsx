import type { Metadata } from 'next';
import React from 'react';

const SITE_URL = ['https', '://', 'setsubi-hakasepro', '.', 'jp'].join('');

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: '設備博士｜住宅設備・照明・厨房フードの後継機種AI診断',
  description:
    '換気扇・レンジフード・エアコン・食洗機・ガスコンロ・IH・トイレ・水栓・給湯器・エコキュート・照明器具・厨房フードの銘板写真から後継機種・他社同等品をAIが自動選定。必要風量や静圧損失も自動計算。',
  alternates: {
    canonical: SITE_URL,
  },
  verification: {
    google: 'VJYe6xKlTlhCvfivKg3F64if5l3tHHmTiH0hOVBTAa4',
  },
  appleWebApp: {
    capable: true,
    title: '設備博士',
    statusBarStyle: 'default',
  },
  icons: {
    icon: '/hakase.jpg',
    apple: '/hakase.jpg',
  },
  openGraph: {
    title: '設備博士｜住宅設備・照明・厨房フードの後継機種AI診断',
    description:
      '銘板シールと設置状況の写真から後継機種・他社同等品をAI診断。必要風量・照度・静圧計算も自動対応。',
    url: SITE_URL,
    siteName: '設備博士',
    locale: 'ja_JP',
    type: 'website',
    images: [{ url: '/hakase.jpg', width: 800, height: 800, alt: '設備博士' }],
  },
  twitter: {
    card: 'summary',
    title: '設備博士｜住宅設備・照明・厨房フードの後継機種AI診断',
    description:
      '銘板シールと設置状況の写真から後継機種・他社同等品をAI診断。',
    images: ['/hakase.jpg'],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <body style={{ margin: 0, padding: 0 }}>{children}</body>
    </html>
  );
}
