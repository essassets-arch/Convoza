import type { Metadata } from 'next';
import './globals.css';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { CookieConsentBanner } from '../components/CookieConsentBanner';
import {
  SITE_URL,
  buildPageMetadata,
  buildOrganizationAndSoftwareJsonLd,
} from '../lib/seo';

const homeMetadata = buildPageMetadata({
  title: 'CONVOZA — Official WhatsApp Business API & Automation SaaS',
  description:
    'Grow revenue with CONVOZA on Official Meta WhatsApp Business Platform. Zero message markup, 50 msg/s bulk broadcasts, AI chatbots & multi-agent shared inbox.',
  path: '/',
  keywords: [
    'whatsapp business api provider india',
    'official meta whatsapp cloud api platform',
    'whatsapp business automation software',
    'zero markup whatsapp api',
    'meta embedded signup whatsapp provider',
    'bulk whatsapp marketing software official',
    'whatsapp shared team inbox',
    'convoza',
  ],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  ...homeMetadata,
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico', sizes: '32x32' },
      { url: '/favicon.png', type: 'image/png', sizes: '32x32' },
    ],
    apple: [
      { url: '/apple-icon.svg', type: 'image/svg+xml' },
      { url: '/apple-touch-icon.png', sizes: '32x32' },
    ],
    shortcut: '/icon.svg',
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
        <div>
          <Navbar />
          <main>{children}</main>
        </div>
        <Footer />
        <CookieConsentBanner />
      </body>
    </html>
  );
}
