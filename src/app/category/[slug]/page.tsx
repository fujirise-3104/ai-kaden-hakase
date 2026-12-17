import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { CATEGORY_SEO_LIST } from '@/data/categories';

const SITE_URL = ['https', '://', 'setsubi-hakasepro', '.', 'jp'].join('');

export function generateStaticParams() {
  return CATEGORY_SEO_LIST.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const info = CATEGORY_SEO_LIST.find((c) => c.slug === slug);
  if (!info) return {};

  const pageUrl = `${SITE_URL}/category/${info.slug}`;
  return {
    title: `${info.title}｜設備博士`,
    description: info.description,
    alternates: { canonical: pageUrl },
    openGraph: {
      title: `${info.title}｜設備博士`,
      description: info.description,
      url: pageUrl,
      siteName: '設備博士',
      locale: 'ja_JP',
      type: 'article',
      images: [{ url: '/hakase.jpg', width: 800, height: 800, alt: info.name }],
    },
  };
}

export default async function CategorySeoPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const info = CATEGORY_SEO_LIST.find((c) => c.slug === slug);
  if (!info) notFound();

  return (
    <main style={{ maxWidth: 760, margin: '0 auto', padding: '24px 16px 60px', fontFamily: 'sans-serif', color: '#1e293b', lineHeight: 1.7 }}>
      <nav style={{ fontSize: 13, marginBottom: 16 }}>
        <Link href="/" style={{ color: '#0284c7', textDecoration: 'none' }}>設備博士 トップ</Link>
        <span style={{ margin: '0 8px', color: '#94a3b8' }}>/</span>
        <span>{info.name}のAI診断</span>
      </nav>

      <h1 style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', marginBottom: 12, lineHeight: 1.4 }}>
        {info.title}
      </h1>
      <p style={{ fontSize: 15, color: '#334155', marginBottom: 24 }}>
        {info.description}
      </p>

      <div style={{ background: '#f0f9ff', border: '2px solid #0284c7', borderRadius: 12, padding: 20, textAlign: 'center', marginBottom: 28 }}>
        <p style={{ fontWeight: 700, fontSize: 16, margin: '0 0 12px', color: '#0369a1' }}>
          写真と条件を送るだけで後継機種・同等品を無料AI診断
        </p>
        <Link
          href="/"
          style={{ display: 'inline-block', background: '#0284c7', color: '#fff', fontWeight: 700, padding: '12px 28px', borderRadius: 8, textDecoration: 'none', fontSize: 15 }}
        >
          今すぐ「{info.name}」のAI診断を始める →
        </Link>
      </div>

      <section style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 20, marginBottom: 24 }}>
        <h2 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 12px', color: '#0f172a' }}>
          診断時に撮影・確認するポイント
        </h2>
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          {info.checkPoints.map((pt, i) => (
            <li key={i} style={{ marginBottom: 8, fontSize: 14 }}>{pt}</li>
          ))}
        </ul>
      </section>

      <section style={{ marginBottom: 32 }}>
        <h2 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 10px', color: '#0f172a' }}>
          {info.name}の交換・機種選定の注意点
        </h2>
        <p style={{ fontSize: 14, color: '#334155', margin: 0 }}>
          {info.guideText}
        </p>
      </section>

      <section style={{ borderTop: '1px solid #e2e8f0', paddingTop: 20 }}>
        <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>他の設備品目のAI診断ページ</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {CATEGORY_SEO_LIST.map((item) => (
            <Link
              key={item.slug}
              href={`/category/${item.slug}`}
              style={{ fontSize: 13, padding: '6px 12px', borderRadius: 6, background: item.slug === info.slug ? '#0284c7' : '#f1f5f9', color: item.slug === info.slug ? '#fff' : '#334155', textDecoration: 'none' }}
            >
              {item.name}
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
