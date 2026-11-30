import type { Metadata } from 'next';
import { buildPageMetadata, buildBreadcrumbJsonLd } from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Privacy Policy & Data Protection | CONVOZA',
  description:
    'Read how CONVOZA by Emperor Smart Solutions protects customer data with AES-256-GCM encryption, tenant isolation, phone masking, and GDPR/DPDP compliance.',
  path: '/privacy',
});

export default function PrivacyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Privacy Policy', path: '/privacy' },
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
