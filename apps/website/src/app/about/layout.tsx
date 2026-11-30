import type { Metadata } from 'next';
import { buildPageMetadata, buildBreadcrumbJsonLd } from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'About CONVOZA | Official Meta Cloud API Platform by ESS',
  description:
    'Learn how Emperor Smart Solutions engineered CONVOZA to give fast-growing brands bank-grade WhatsApp Cloud API infrastructure with zero message markups.',
  path: '/about',
  keywords: [
    'about convoza',
    'emperor smart solutions whatsapp platform',
    'official meta whatsapp cloud api company india',
    'whatsapp automation company ahmedabad',
  ],
});

export default function AboutLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'About CONVOZA', path: '/about' },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {children}
    </>
  );
}
