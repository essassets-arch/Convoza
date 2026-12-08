import type { Metadata } from 'next';
import {
  buildPageMetadata,
  buildFaqJsonLd,
  buildBreadcrumbJsonLd,
} from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'WhatsApp Business API Features: Broadcasts, AI & CRM | CONVOZA',
  description:
    "Explore CONVOZA's enterprise WhatsApp suite: Meta Embedded Signup, 50 msg/s bulk broadcasts, visual workflow builder, CTWA ad attribution & masked inbox.",
  path: '/features',
  keywords: [
    'whatsapp business api features',
    'official meta whatsapp business platform',
    'meta embedded signup whatsapp',
    'whatsapp ctwa ad attribution',
    'whatsapp phone number masking',
    'whatsapp business voice calling',
  ],
});

const FEATURES_FAQS = [
  {
    q: 'How does CONVOZA prevent WhatsApp account bans during bulk broadcasts?',
    a: 'CONVOZA exclusively communicates through official Meta WhatsApp Business Cloud API servers. Unlike illegal web scrapers or browser extensions that Meta actively blocks, official Cloud API numbers are immune to account bans when using approved message templates and honoring opt-outs.',
  },
  {
    q: 'What is Meta Embedded Signup and how quickly can my business go live?',
    a: 'Meta Embedded Signup is an official popup dialog powered by Facebook Login for Business. It lets you register, connect, and verify your existing phone number or purchase a new one in under 2 minutes directly from the CONVOZA dashboard, with zero manual paperwork.',
  },
  {
    q: 'Can multiple customer support agents share one WhatsApp phone number?',
    a: 'Yes! CONVOZA provides a high-performance 3-Column Shared Team Inbox. Unlimited team members can collaborate on the same number, view conversation histories, assign chats, send internal notes, and use canned replies simultaneously.',
  },
  {
    q: 'Do you charge per-message commissions on top of Meta conversation rates?',
    a: 'No. CONVOZA operates on a transparent wholesale model with flat subscription pricing. Meta conversation fees (Utility, Marketing, Authentication, Service) are billed directly through your Meta Business payment method with zero added markup.',
  },
];

export default function FeaturesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Features', path: '/features' },
  ]);
  const faqJsonLd = buildFaqJsonLd(FEATURES_FAQS);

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
