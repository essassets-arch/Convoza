import type { Metadata } from 'next';
import {
  buildPageMetadata,
  buildFaqJsonLd,
  buildBreadcrumbJsonLd,
} from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Official Bulk WhatsApp Broadcast Software (0% Ban) | CONVOZA',
  description:
    'Send 50–250+ personalized WhatsApp broadcasts/sec via Official Meta Cloud API. Dynamic CSV variables, auto STOP opt-outs, live read analytics & zero ban risk.',
  path: '/bulk-messaging',
  keywords: [
    'bulk whatsapp marketing software official',
    'send bulk whatsapp messages without ban',
    'whatsapp broadcast software for business',
    'official whatsapp campaign tool india',
  ],
});

const BULK_FAQS = [
  {
    q: 'How does CONVOZA protect our business numbers against WhatsApp bans?',
    a: 'CONVOZA integrates exclusively via the official Meta WhatsApp Business Cloud API. Official Cloud API numbers are backed by direct Meta servers, meaning you are completely protected from account bans when sending approved templates and honoring opt-outs.',
  },
  {
    q: 'How fast can we dispatch 100,000+ broadcast messages?',
    a: 'Our standard outbox worker throughput is 50 messages per second per phone number. For high-volume enterprise brands, multi-number load balancing can scale beyond 250+ messages per second.',
  },
  {
    q: 'Do you charge a per-message commission or platform markup on conversation costs?',
    a: 'Zero markup! CONVOZA operates on a transparent wholesale model. Meta official conversation fees are billed directly to your Meta Business payment method with ₹0.00 added markup.',
  },
  {
    q: 'How does automatic opt-out suppression work?',
    a: 'When a customer replies with "STOP" or taps your template opt-out button, our webhook listener immediately flags their contact as OPTED_OUT. They are instantly suppressed from all future campaigns.',
  },
];

export default function BulkMessagingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Bulk Messaging', path: '/bulk-messaging' },
  ]);
  const faqJsonLd = buildFaqJsonLd(BULK_FAQS);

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
