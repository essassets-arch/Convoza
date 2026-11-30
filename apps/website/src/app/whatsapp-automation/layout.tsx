import type { Metadata } from 'next';
import {
  buildPageMetadata,
  buildFaqJsonLd,
  buildBreadcrumbJsonLd,
} from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'WhatsApp Automation, AI Chatbot & COD Verification | CONVOZA',
  description:
    "Automate abandoned cart recovery, Cash-on-Delivery (COD) address verification & 24/7 AI customer replies in <150ms with CONVOZA's no-code flow builder.",
  path: '/whatsapp-automation',
  keywords: [
    'whatsapp automation software',
    'whatsapp chatbot for ecommerce',
    'whatsapp abandoned cart recovery shopify',
    'whatsapp cod order verification india',
    'reduce rto whatsapp automation',
    'visual whatsapp flow builder',
  ],
});

const AUTOMATION_FAQS = [
  {
    q: 'How quickly do automated workflows trigger after an event happens in our store?',
    a: 'CONVOZA webhooks trigger within 150 milliseconds of an event firing from Shopify, WooCommerce, or your custom database. The customer receives their WhatsApp message almost instantly.',
  },
  {
    q: 'Can I build multi-step journeys with custom delay timers?',
    a: 'Yes! You can add delay nodes such as "Wait 30 minutes", "Wait 2 hours", or "Wait until 10:00 AM in the recipient timezone" to create natural, non-intrusive nurture sequences.',
  },
  {
    q: 'How does the COD verification journey protect our business against RTO losses?',
    a: 'When a customer places a Cash on Delivery order, CONVOZA sends an interactive WhatsApp message with [Confirm Order] and [Cancel Order] buttons. If unconfirmed after 2 hours, it flags the order in your dashboard before courier pickup.',
  },
  {
    q: 'What happens when a customer sends a query that requires human attention?',
    a: 'The automation engine detects unhandled intents or frustration and immediately routes the chat to the Shared Team Inbox, alerting active agents while preserving complete context.',
  },
];

export default function WhatsAppAutomationLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'WhatsApp Automation', path: '/whatsapp-automation' },
  ]);
  const faqJsonLd = buildFaqJsonLd(AUTOMATION_FAQS);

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
