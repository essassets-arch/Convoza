import type { Metadata } from 'next';
import {
  buildPageMetadata,
  buildFaqJsonLd,
  buildBreadcrumbJsonLd,
} from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'WhatsApp Business API Pricing India (₹0 Markup) | CONVOZA',
  description:
    'Transparent WhatsApp Cloud API pricing starting at ₹1,999/mo with ₹0.00 per-message markup. Calculate official Meta conversation costs & start a 14-day trial.',
  path: '/pricing',
  keywords: [
    'whatsapp business api pricing india',
    'zero markup whatsapp bsp',
    'cheapest official whatsapp api india',
    'meta whatsapp conversation charges india',
    'whatsapp cloud api subscription cost',
  ],
});

const PRICING_FAQS = [
  {
    q: 'Does CONVOZA charge any commission or markup on Meta WhatsApp conversation fees?',
    a: 'No, never. CONVOZA passes official Meta Cloud API conversation fees directly to you at 100% cost with exactly ₹0 markup. You pay Meta directly through your attached credit card or monthly business credit line, ensuring complete transparency and the lowest possible messaging costs.',
  },
  {
    q: 'How does the 14-day free trial work?',
    a: 'Your 14-day free trial gives you unrestricted access to all features of your chosen plan. You can connect your official WhatsApp Business phone number via Meta Embedded Signup in 5 minutes. No credit card is required to start, and there are no auto-charges.',
  },
  {
    q: 'Can I bring my existing WhatsApp Business phone number to CONVOZA?',
    a: 'Yes! You can easily migrate any landline, virtual, or mobile number to the official Meta WhatsApp Business Cloud API. If the number is currently registered on the mobile WhatsApp Business app, you simply delete the mobile account first, then connect it to CONVOZA via Meta Embedded Signup.',
  },
  {
    q: 'What is the difference between CONVOZA platform allowance and Meta conversation fees?',
    a: 'CONVOZA charges a software subscription for the team workspace, high-speed broadcast engine, automated flow engine, and shared inbox. Meta charges a small per-conversation fee (categorized as Marketing, Utility, Authentication, or Service) for 24-hour message windows. CONVOZA never marks up Meta fees.',
  },
  {
    q: 'What happens if my business exceeds the monthly campaign allowance?',
    a: 'Your service will never be abruptly interrupted. Additional campaign dispatches are billed at a flat rate of ₹0.04 per platform message processed, or you can seamlessly upgrade to the next tier with a single click in your dashboard.',
  },
  {
    q: 'Can multiple team agents reply from the same official WhatsApp number?',
    a: 'Yes, absolutely. The CONVOZA Shared Team Inbox is built specifically for multi-agent concurrency. Your entire support or sales team can log in simultaneously, claim chats, transfer conversations, and leave internal private notes without any customer seeing who is typing.',
  },
  {
    q: 'How do I obtain the official Meta Green Tick badge?',
    a: 'Once your business is verified in Meta Business Manager and your WhatsApp phone number reaches Tier 2 quality rating with consistent messaging volume, CONVOZA helps you submit an Official Business Account (OBA) application directly to Meta. Growth and Enterprise plans receive priority submission support.',
  },
];

export default function PricingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Pricing', path: '/pricing' },
  ]);
  const faqJsonLd = buildFaqJsonLd(PRICING_FAQS);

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
