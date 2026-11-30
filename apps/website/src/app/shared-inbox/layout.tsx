import type { Metadata } from 'next';
import {
  buildPageMetadata,
  buildFaqJsonLd,
  buildBreadcrumbJsonLd,
} from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'WhatsApp Shared Team Inbox for Multi-Agent Support | CONVOZA',
  description:
    'Manage one official WhatsApp number across unlimited agents. Real-time collision detection, 24h window timers, private team notes & customer phone masking.',
  path: '/shared-inbox',
  keywords: [
    'whatsapp shared team inbox',
    'multiple users on one whatsapp business number',
    'whatsapp crm for support teams',
    'whatsapp inbox with phone number masking',
    'multi agent whatsapp live chat',
  ],
});

const SHARED_INBOX_FAQS = [
  {
    q: 'Can multiple team agents manage customer conversations on the same official WhatsApp number simultaneously?',
    a: 'Yes! CONVOZA is built specifically for team collaboration. Unlimited support agents can log in, answer chats, assign tickets, and leave private internal notes simultaneously on one official verified number.',
  },
  {
    q: 'How does collision prevention stop agents from sending duplicate answers?',
    a: 'When an agent clicks into a conversation or starts drafting a reply, a real-time typing indicator alerts all other team members that the thread is currently being answered, preventing duplicate or conflicting replies.',
  },
  {
    q: 'What are private internal notes and can customers see them?',
    a: 'Private internal notes are highlighted in amber within the chat thread. They are visible strictly to your internal staff to hand over context or record customer preferences, and are 100% invisible to the customer.',
  },
  {
    q: 'How does phone number masking protect our customer database?',
    a: 'Phone masking displays numbers as +91 •••• ••0001 to support representatives. Agents can message, call, and resolve issues freely without being able to export or scrape proprietary customer contact lists.',
  },
];

export default function SharedInboxLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Shared Team Inbox', path: '/shared-inbox' },
  ]);
  const faqJsonLd = buildFaqJsonLd(SHARED_INBOX_FAQS);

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
