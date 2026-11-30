import type { Metadata } from 'next';
import {
  buildPageMetadata,
  buildBreadcrumbJsonLd,
  buildLocalBusinessJsonLd,
} from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Contact CONVOZA Sales & WhatsApp API Engineers | Ahmedabad',
  description:
    "Talk to CONVOZA's WhatsApp Cloud API engineers in Ahmedabad, India. Book a live product demo, request enterprise SLA pricing, or get Green Tick onboarding help.",
  path: '/contact',
  keywords: [
    'contact convoza',
    'whatsapp business api provider in ahmedabad',
    'whatsapp cloud api demo india',
    'emperor smart solutions contact',
    'green tick whatsapp verification support',
  ],
});

export default function ContactLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Contact Sales & Support', path: '/contact' },
  ]);
  const localBusinessJsonLd = buildLocalBusinessJsonLd();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(localBusinessJsonLd),
        }}
      />
      {children}
    </>
  );
}
