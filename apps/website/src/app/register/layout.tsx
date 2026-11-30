import type { Metadata } from 'next';
import { buildPageMetadata, buildBreadcrumbJsonLd } from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Start Your 14-Day Free WhatsApp Cloud API Trial | CONVOZA',
  description:
    'Create your CONVOZA workspace in 2 minutes with Official Meta Embedded Signup. Connect your WhatsApp number with ₹0 message markup and 14-day free trial.',
  path: '/register',
  keywords: [
    'convoza free trial',
    'whatsapp business api free trial india',
    'meta embedded signup whatsapp register',
    'create whatsapp cloud api account',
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
