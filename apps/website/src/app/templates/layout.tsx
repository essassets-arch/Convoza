import type { Metadata } from 'next';
import {
  buildPageMetadata,
  buildFaqJsonLd,
  buildBreadcrumbJsonLd,
} from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'WhatsApp Template Builder: Marketing, Utility & OTP | CONVOZA',
  description:
    'Design, preview & approve interactive Meta WhatsApp templates in minutes. Supports PDF invoices, dynamic CTA buttons & 1-tap autofill security OTPs.',
  path: '/templates',
  keywords: [
    'whatsapp template builder',
    'whatsapp authentication otp api india',
    '1 tap otp whatsapp cloud api',
    'whatsapp utility message templates',
    'meta whatsapp template approval',
  ],
});

const TEMPLATES_FAQS = [
  {
    q: 'How long does Meta take to approve WhatsApp templates submitted via CONVOZA?',
    a: 'Most templates submitted through CONVOZA are evaluated and approved by Meta automated review systems in under 15 minutes. Once approved, the template status in your dashboard updates automatically to APPROVED.',
  },
  {
    q: 'Can I edit a template after it has been approved by Meta?',
    a: 'Yes! Meta allows editing existing approved templates with a fast re-review. CONVOZA supports template versioning so active broadcast campaigns continue running without interruption.',
  },
  {
    q: 'What is the difference between Marketing, Utility, and Authentication templates?',
    a: 'Marketing templates promote products, sales, and offers. Utility templates provide transaction receipts, shipping alerts, and billing updates. Authentication templates deliver single-use security OTPs with 1-tap autofill buttons.',
  },
  {
    q: 'How do dynamic variable placeholders (e.g. {{1}}, {{2}}) work?',
    a: 'Dynamic positional parameters let you customize each message per recipient. When launching a campaign via CSV or API, CONVOZA substitutes {{1}} with the customer name, {{2}} with their order number, and so on.',
  },
];

export default function TemplatesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Template Studio', path: '/templates' },
  ]);
  const faqJsonLd = buildFaqJsonLd(TEMPLATES_FAQS);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      {children}
    </>
  );
}
