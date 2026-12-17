import type { Metadata } from 'next';
import './globals.css';

const SITE_URL = ['https', '://'].join('') + ['setsubi-hakasepro', 'jp'].join('.');

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: '設備博士｜住宅設備・照明の後継機種AI診断',
  description: '換気扇・照明・給湯器・エアコンなど12品目の写真から既存機器を特定し、後継機種・同等品と必要別売部材を即座に案内します。',
  icons: {
    icon: '/hakase.jpg',
    apple: '/hakase.jpg',
  },
  openGraph: {
    title: '設備博士｜住宅設備・照明の後継機種AI診断',
    description: '写真を送るだけで後継機種・他社同等品・必要部材・照明の推奨ルーメンまでAIが即診断！',
    url: SITE_URL,
    siteName: '設備博士',
    images: [{ url: '/hakase.jpg', width: 512, height: 512, alt: '設備博士' }],
    locale: 'ja_JP',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: '設備博士｜住宅設備・照明の後継機種AI診断',
    description: '写真を送るだけで後継機種・他社同等品・必要部材・照明の推奨ルーメンまでAIが即診断！',
    images: ['/hakase.jpg'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
