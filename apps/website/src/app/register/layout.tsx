import type { Metadata } from 'next';
import { buildPageMetadata, buildBreadcrumbJsonLd } from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Start Your 14-Day Free Trial | WA IGNITE by Emperor Smart Solutions',
  description:
    'Create your WA IGNITE workspace in 2 minutes. Launch multilingual AI WhatsApp chatbots, shared team inbox, bulk campaigns, and AI voice calling.',
  path: '/register',
  keywords: [
    'wa ignite free trial',
    'whatsapp business automation free trial india',
    'whatsapp ai chatbot signup',
    'create whatsapp business workspace',
  ],
});

export default function RegisterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Start Free Trial', path: '/register' },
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
