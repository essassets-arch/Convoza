import type { Metadata } from 'next';
import './globals.css';
import { WebsiteChrome } from '../components/WebsiteChrome';
import {
  SITE_URL,
  buildPageMetadata,
  buildOrganizationAndSoftwareJsonLd,
} from '../lib/seo';

const homeMetadata = buildPageMetadata({
  title: 'WA IGNITE — AI-Powered WhatsApp Business Automation by Emperor Smart Solutions',
  description:
    'Turn everyday WhatsApp conversations into business growth with WA IGNITE — AI chatbots, bulk WhatsApp messaging, shared team inbox & CRM, AI voice calling, and UPI payment links.',
  path: '/',
  keywords: [
    'wa ignite',
    'whatsapp business api provider india',
    'whatsapp business automation software',
    'ai whatsapp chatbot',
    'bulk whatsapp marketing software official',
    'whatsapp shared team inbox',
    'emperor smart solutions',
  ],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  ...homeMetadata,
  icons: {
    icon: [
      { url: '/wa-ignite/images/wa-ignite-favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/wa-ignite/images/wa-ignite-favicon-64.png', sizes: '64x64', type: 'image/png' },
    ],
    apple: [
      { url: '/wa-ignite/images/wa-ignite-apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
    shortcut: '/wa-ignite/images/wa-ignite-favicon-32.png',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const globalJsonLd = buildOrganizationAndSoftwareJsonLd();

  return (
    <html lang="en">
      <body className="antialiased min-h-screen flex flex-col justify-between overflow-x-hidden">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(globalJsonLd) }}
        />
        <WebsiteChrome>{children}</WebsiteChrome>
      </body>
    </html>
  );
}
