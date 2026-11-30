import type { Metadata } from 'next';
import { buildPageMetadata, buildBreadcrumbJsonLd } from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'WhatsApp Cloud REST API & Webhook Documentation | CONVOZA',
  description:
    'Integrate WhatsApp messaging & 1-tap OTPs into your ERP, CRM, or app in minutes. Explore CONVOZA REST API v1 endpoints, API keys & HMAC-SHA256 webhooks.',
  path: '/api-docs',
  keywords: [
    'whatsapp cloud rest api documentation',
    'whatsapp otp api india',
    'whatsapp webhook integration',
    'erp whatsapp api integration',
    'convoza rest api v1',
  ],
});

export default function ApiDocsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'API Documentation', path: '/api-docs' },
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
