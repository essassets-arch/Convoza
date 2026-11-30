import type { Metadata } from 'next';

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://convoza.emperorsmartsolutions.com'
).replace(/\/$/, '');

export const BRAND_NAME = 'CONVOZA';
export const LEGAL_ENTITY = 'Emperor Smart Solutions';
export const SUPPORT_PHONE = '+91-6354351080';
export const SUPPORT_EMAIL = 'support@emperorsmartsolutions.com';

export const HQ_ADDRESS = {
  streetAddress:
    '202, Shitiratna Complex, Panchavati Rd, near Radisson Hotel, Ellisbridge',
  addressLocality: 'Ahmedabad',
  addressRegion: 'Gujarat',
  postalCode: '380006',
  addressCountry: 'IN',
} as const;

export interface BuildPageMetadataOptions {
  title: string;
  description: string;
  path: string;
  noIndex?: boolean;
  keywords?: string[];
}

export function buildPageMetadata({
  title,
  description,
  path,
  noIndex = false,
  keywords,
}: BuildPageMetadataOptions): Metadata {
  const normalizedPath =
    !path || path === '/' ? '' : path.startsWith('/') ? path : `/${path}`;
  const canonicalUrl = normalizedPath ? `${SITE_URL}${normalizedPath}` : SITE_URL;
  const ogImageUrl = `${SITE_URL}/opengraph-image`;

  return {
    title,
    description,
    ...(keywords && keywords.length > 0 ? { keywords } : {}),
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: BRAND_NAME,
      locale: 'en_IN',
      type: 'website',
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImageUrl],
    },
    robots: noIndex
      ? {
          index: false,
          follow: true,
          googleBot: {
            index: false,
            follow: true,
          },
        }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-image-preview': 'large',
            'max-snippet': -1,
            'max-video-preview': -1,
          },
        },
  };
}

export interface FaqEntry {
  q?: string;
  a?: string;
  question?: string;
  answer?: string;
}

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export function buildOrganizationAndSoftwareJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organization`,
        name: 'CONVOZA by Emperor Smart Solutions',
        legalName: LEGAL_ENTITY,
        url: SITE_URL,
        logo: `${SITE_URL}/icon.svg`,
        telephone: SUPPORT_PHONE,
        email: SUPPORT_EMAIL,
        address: {
          '@type': 'PostalAddress',
          ...HQ_ADDRESS,
        },
        contactPoint: [
          {
            '@type': 'ContactPoint',
            telephone: SUPPORT_PHONE,
            email: SUPPORT_EMAIL,
            contactType: 'sales and customer support',
            areaServed: ['IN', 'AE', 'US', 'GB', 'SG'],
            availableLanguage: ['English', 'Hindi', 'Gujarati'],
          },
        ],
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${SITE_URL}/#software`,
        name: BRAND_NAME,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web, Cloud SaaS',
        url: SITE_URL,
        provider: {
          '@id': `${SITE_URL}/#organization`,
        },
        description:
          'Official Meta WhatsApp Business Cloud API v20.0 automation, bulk broadcasting, Dual-Mode AI chatbot, WebRTC business calling, and multi-agent shared inbox platform with zero message markups.',
        featureList: [
          '2-Minute Official Meta Embedded Signup & Coexistence',
          '50 to 250+ msg/sec High-Throughput Bulk Broadcast Outbox',
          'Zero Markup (₹0.00) Direct Meta Conversation Billing & Prepaid INR GST Wallet',
          '3-Column Multi-Agent Shared Team Inbox with Server-Side Phone Number Masking',
          'No-Code Visual Journey Builder, Abandoned Cart & COD RTO Verification',
          'Dual-Mode Custom LLM AI Agent & Official Business WebRTC Calling',
          'Miracle ERP (Official Partner), IndiaMART, Shopify, WooCommerce, Zoho & Tally Connectors',
        ],
        offers: {
          '@type': 'AggregateOffer',
          lowPrice: '1999',
          highPrice: '14999',
          priceCurrency: 'INR',
          offerCount: '3',
        },
      },
    ],
  };
}

export function buildLocalBusinessJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    '@id': `${SITE_URL}/contact#localbusiness`,
    name: 'CONVOZA — Emperor Smart Solutions (HQ)',
    url: `${SITE_URL}/contact`,
    telephone: SUPPORT_PHONE,
    email: SUPPORT_EMAIL,
    priceRange: '₹1,999 - ₹14,999/mo',
    address: {
      '@type': 'PostalAddress',
      ...HQ_ADDRESS,
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: 23.0258,
      longitude: 72.5573,
    },
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: [
          'Monday',
          'Tuesday',
          'Wednesday',
          'Thursday',
          'Friday',
          'Saturday',
        ],
        opens: '09:30',
        closes: '19:30',
      },
    ],
  };
}

export function buildFaqJsonLd(faqs: FaqEntry[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => {
      const questionText = (item.q ?? item.question ?? '').trim();
      const answerText = (item.a ?? item.answer ?? '')
        .replace(/&ldquo;|&rdquo;/g, '"')
        .replace(/&rsquo;/g, "'")
        .replace(/&amp;/g, '&')
        .trim();
      return {
        '@type': 'Question',
        name: questionText,
        acceptedAnswer: {
          '@type': 'Answer',
          text: answerText,
        },
      };
    }),
  };
}

export function buildBreadcrumbJsonLd(items: BreadcrumbItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => {
      const normalized =
        !item.path || item.path === '/'
          ? ''
          : item.path.startsWith('/')
            ? item.path
            : `/${item.path}`;
      return {
        '@type': 'ListItem',
        position: idx + 1,
        name: item.name,
        item: normalized ? `${SITE_URL}${normalized}` : SITE_URL,
      };
    }),
  };
}
