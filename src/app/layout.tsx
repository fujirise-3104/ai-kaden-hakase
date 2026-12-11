import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '設備博士',
  description: '写真から既存機器を特定し、後継機種と必要部材を案内',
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
