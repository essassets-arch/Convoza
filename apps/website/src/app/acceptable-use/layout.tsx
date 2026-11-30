import type { Metadata } from 'next';
import { buildPageMetadata, buildBreadcrumbJsonLd } from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Acceptable Use & Meta WhatsApp Messaging Policy | CONVOZA',
  description:
    'Read CONVOZA Acceptable Use Policy covering opt-in consent, STOP suppression, anti-spam guardrails, and Meta WhatsApp Business Platform compliance.',
  path: '/acceptable-use',
});

export default function AcceptableUseLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Acceptable Use Policy', path: '/acceptable-use' },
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
