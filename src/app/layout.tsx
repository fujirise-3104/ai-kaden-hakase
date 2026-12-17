import type { Metadata } from 'next';
import React from 'react';
import './globals.css';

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

const jsonLd = {
  '@context': ['https', '://', 'schema', '.', 'org'].join(''),
  '@graph': [
    {
      '@type': 'WebApplication',
      name: '設備博士',
      url: SITE_URL,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'All',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'JPY',
      },
      description:
        '換気扇・レンジフード・エアコン・食洗機・ガスコンロ・IH・トイレ・水栓・給湯器・エコキュート・照明器具・厨房フードの銘板写真から後継機種・他社同等品をAIが自動診断する無料Webアプリ。',
    },
    {
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: '銘板シールが消えていたり型番が見えなくても診断できますか？',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'はい、可能です。設置状況の全体写真や、開口寸法・ダクト径・部屋の広さ・調理機器などの条件を入力することで、必要風量や照度、静圧損失を自動計算して適合機種を選定します。',
          },
        },
        {
          '@type': 'Question',
          name: '業務用厨房フードの風量やダクト静圧計算にも対応していますか？',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'はい、対応しています。フード開口寸法、コンロからの距離、熱源、ダクト長さや曲がり数を入力することで、面風速法による必要風量とダクト径別の静圧損失を自動計算し、適合するシロッコファンや有圧換気扇を選定します。',
          },
        },
      ],
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body style={{ margin: 0, padding: 0 }}>{children}</body>
    </html>
  );
}
