export type ToolSlug =
  | 'whatsapp-pricing-calculator'
  | 'whatsapp-link-generator'
  | 'whatsapp-qr-code-generator'
  | 'whatsapp-chat-widget-generator';

export interface FreeToolConfig {
  slug: ToolSlug;
  name: string;
  shortName: string;
  badge: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  heroEyebrow: string;
  h1: string;
  h1Highlight: string;
  subtitle: string;
  howItWorks: Array<{
    step: string;
    title: string;
    description: string;
  }>;
  faqs: Array<{
    q: string;
    a: string;
  }>;
}

export const FREE_TOOLS: FreeToolConfig[] = [
  {
    slug: 'whatsapp-pricing-calculator',
    name: 'WhatsApp Business API Pricing Calculator (2026)',
    shortName: 'API Pricing Calculator',
    badge: '₹0 Markup Savings',
    seoTitle:
      'WhatsApp Business API Pricing Calculator India & Global | CONVOZA',
    seoDescription:
      'Calculate official Meta WhatsApp Cloud API conversation charges (Marketing, Utility, Auth & Service) for India, UAE & Global. Compare CONVOZA ₹0 markup vs Wati & AiSensy.',
    keywords: [
      'whatsapp business api pricing calculator',
      'meta whatsapp conversation charges calculator india',
      'whatsapp cloud api cost calculator',
      'wati vs aisensy vs convoza pricing',
      'zero markup whatsapp api cost',
    ],
    heroEyebrow: 'Official Meta Cloud API v20.0 Rate Estimator',
    h1: 'WhatsApp Business API',
    h1Highlight: 'Pricing & Savings Calculator',
    subtitle:
      'Estimate exact monthly Meta Marketing, Utility, Authentication, and Free Service charges across India, UAE, UK & USA—and see how much you save switching from 20%–25% markup BSPs to CONVOZA (₹0.00 markup).',
    howItWorks: [
      {
        step: '01',
        title: 'Select Destination Market & Team Size',
        description:
          'Choose your primary recipient region (India INR, UAE, UK, North America, or Rest of Asia) and how many support/sales agents share your WhatsApp number.',
      },
      {
        step: '02',
        title: 'Enter Monthly Message Volumes by Category',
        description:
          'Slide your estimated Marketing promotions, Utility order/invoice updates, Authentication OTPs, and inbound Customer Service conversations (₹0.00 free within 24 hours).',
      },
      {
        step: '03',
        title: 'Compare Zero-Markup TCO vs Legacy BSPs',
        description:
          'Review your exact Meta pass-through bill alongside CONVOZA flat plans (from ₹1,999/mo) vs Wati and AiSensy per-message markups and per-seat add-ons.',
      },
    ],
    faqs: [
      {
        q: 'Does CONVOZA add any markup on official Meta WhatsApp conversation rates?',
        a: 'No. CONVOZA charges ₹0.00 (0%) markup on Meta Marketing, Utility, Authentication, and Service messages across Starter, Growth, and Enterprise plans. You pay official Meta rates directly via Meta Business Manager or our optional Prepaid INR GST Wallet.',
      },
      {
        q: 'Are inbound customer service conversations free on WhatsApp Cloud API?',
        a: 'Yes! User-initiated Service conversations answered within the 24-hour customer service window carry ₹0.00 Meta fee, allowing your multi-agent team on CONVOZA to resolve unlimited inbound customer queries without per-message Meta charges.',
      },
      {
        q: 'Why do Wati, AiSensy, and Interakt cost 20% to 35% more at scale?',
        a: 'Many legacy BSPs add a 15%–25% margin on every Marketing and Utility message on top of Meta official rates, plus extra charges for additional agent seats or chatbot flows. At 50,000+ monthly broadcasts, zero-markup billing on CONVOZA saves ₹1.2 Lakh to ₹3.5 Lakh+ annually.',
      },
      {
        q: 'Does CONVOZA provide GST-compliant tax invoices in India?',
        a: 'Yes. Emperor Smart Solutions (Ahmedabad, Gujarat) issues automated 18% GST tax invoices with GSTIN credit support for all INR SaaS subscriptions and Prepaid INR Wallet recharges.',
      },
    ],
  },
  {
    slug: 'whatsapp-link-generator',
    name: 'Free WhatsApp Click-to-Chat (wa.me) Link Generator',
    shortName: 'wa.me Link Generator',
    badge: '100% Free Forever',
    seoTitle:
      'Free WhatsApp Link Generator (wa.me with Prefilled Message) | CONVOZA',
    seoDescription:
      'Create official https://wa.me click-to-chat WhatsApp links with country code & custom pre-filled message in 5 seconds. Zero ads, live bubble preview & 1-click copy.',
    keywords: [
      'whatsapp link generator free',
      'wa.me link with prefilled message',
      'create whatsapp chat link',
      'click to whatsapp link builder',
      'instagram bio whatsapp link generator',
    ],
    heroEyebrow: 'Instant Official wa.me URL Builder',
    h1: 'Free WhatsApp Click-to-Chat',
    h1Highlight: 'Link Generator (wa.me)',
    subtitle:
      'Generate clean, official https://wa.me links with custom pre-filled customer messages for Instagram bios, Google Ads, email signatures, SMS campaigns, and product packaging—no login required.',
    howItWorks: [
      {
        step: '01',
        title: 'Pick Country Code & Enter Business Number',
        description:
          'Select your country dialing prefix (e.g., +91 India, +971 UAE, +1 USA) and enter your WhatsApp or WhatsApp Business number—spaces and symbols are cleaned automatically.',
      },
      {
        step: '02',
        title: 'Write or Pick a Pre-Filled Greeting',
        description:
          'Type the message your prospect will see pre-populated in their composer (supports *bold* and _italic_ WhatsApp formatting) so you know their exact intent immediately.',
      },
      {
        step: '03',
        title: 'Copy Short wa.me Link or HTML Button',
        description:
          'Copy the URL-encoded official https://wa.me link in one click, test it live in WhatsApp Web/App, or turn it into a printable QR code.',
      },
    ],
    faqs: [
      {
        q: 'Are links generated by CONVOZA routed through third-party tracking redirects?',
        a: 'Never. Every link generated here uses WhatsApp’s official https://wa.me/ domain directly in your browser. It never expires, never shows interstitial ads, and works at maximum speed on iOS, Android, and WhatsApp Web.',
      },
      {
        q: 'Should I include the plus (+) sign or leading zeros in a wa.me link?',
        a: 'No—Meta’s wa.me specification requires international digits only without +, 00, brackets, or hyphens (for example, https://wa.me/916354351080). Our generator formats this automatically for you.',
      },
      {
        q: 'How can I auto-reply 24/7 when customers click my wa.me link?',
        a: 'When you connect your number to CONVOZA Official WhatsApp Cloud API, our <150ms Visual Flow Builder and AI Chatbot automatically greet every lead based on their pre-filled message text and route hot buyers to your Shared Team Inbox.',
      },
      {
        q: 'Can I use different pre-filled messages to track different ad campaigns?',
        a: 'Yes! Creating distinct pre-filled messages (such as "Hi, I saw your Instagram Reel offer" vs "Hi, I need a B2B catalog") lets CONVOZA keyword triggers tag lead sources and trigger tailored automated flows.',
      },
    ],
  },
  {
    slug: 'whatsapp-qr-code-generator',
    name: 'Free WhatsApp QR Code & Printable Poster Generator',
    shortName: 'WhatsApp QR Generator',
    badge: 'SVG + HD Poster',
    seoTitle:
      'Free WhatsApp QR Code Generator (SVG & Printable PNG) | CONVOZA',
    seoDescription:
      'Generate high-resolution, zero-expiry WhatsApp QR codes & printable storefront posters with pre-filled messages. Pure client-side SVG & PNG download, 0% tracking.',
    keywords: [
      'whatsapp qr code generator',
      'free whatsapp business qr code',
      'printable whatsapp qr standee',
      'wa.me qr code svg download',
      'whatsapp scan to chat qr',
    ],
    heroEyebrow: 'Zero-Expiry Vector SVG & HD Print Card Studio',
    h1: 'Free WhatsApp Business',
    h1Highlight: 'QR Code & Poster Generator',
    subtitle:
      'Create crisp, 100% direct-to-WhatsApp vector QR codes and ready-to-print retail table tents, product box inserts, and event booth posters—encoded locally in your browser with zero scan limits.',
    howItWorks: [
      {
        step: '01',
        title: 'Enter WhatsApp Number & Pre-Filled Prompt',
        description:
          'Configure the exact phone number and pre-filled message that opens when a shopper or event visitor scans your QR code with their phone camera.',
      },
      {
        step: '02',
        title: 'Customize Brand Colors & Poster Headline',
        description:
          'Add your store or brand name, call-to-action badge, brand color palette, and ISO error-correction level (M, Q, or H) for reliable scanning on print materials.',
      },
      {
        step: '03',
        title: 'Download Crisp Vector SVG or 1200×1500 PNG Poster',
        description:
          'Export lossless SVG for Adobe Illustrator/Figma packaging or download a print-ready high-DPI PNG standee card in one click.',
      },
    ],
    faqs: [
      {
        q: 'Do WhatsApp QR codes generated on this page ever expire or have scan limits?',
        a: 'Never. Unlike freemium QR sites that pause your code after 14 days unless you pay, CONVOZA encodes the official https://wa.me URL directly into the ISO/IEC 18004 QR matrix. It works forever with unlimited scans.',
      },
      {
        q: 'Which QR error correction level should I choose for printed packaging?',
        a: 'Choose Level Q (25% recovery) or Level H (30% recovery) for physical product boxes, restaurant table tents, and outdoor banners so the code still scans instantly even if slightly scratched or curved.',
      },
      {
        q: 'Where do retail and D2C brands place WhatsApp QR codes for highest ROI?',
        a: 'Top D2C and retail teams print WhatsApp QR inserts inside delivery boxes ("Scan to claim warranty & ₹150 off next order"), at store billing counters, and on trade-show booths—capturing verified first-party opt-ins into CONVOZA.',
      },
      {
        q: 'Is my phone number or message uploaded to any external QR API?',
        a: 'No. Our QR matrix encoder runs 100% locally inside your browser using pure client-side Reed-Solomon mathematics and HTML5 Canvas/SVG rendering.',
      },
    ],
  },
  {
    slug: 'whatsapp-chat-widget-generator',
    name: 'Free Website WhatsApp Chat Button & Widget Generator',
    shortName: 'Website Chat Widget',
    badge: '1-Line Copy Script',
    seoTitle:
      'Free WhatsApp Chat Widget for Website (HTML, Shopify, WP) | CONVOZA',
    seoDescription:
      'Add a floating WhatsApp live chat button & welcome popup to Shopify, WordPress, Next.js or HTML websites in 60 seconds. Customize brand colors & copy 1 script tag.',
    keywords: [
      'free whatsapp chat button for website',
      'whatsapp chat widget generator',
      'add whatsapp button to html website',
      'shopify free whatsapp chat widget',
      'wordpress floating whatsapp widget script',
    ],
    heroEyebrow: 'Lightweight Zero-Dependency Embeddable Script',
    h1: 'Free Floating Website',
    h1Highlight: 'WhatsApp Chat Widget Builder',
    subtitle:
      'Design a sleek, conversion-optimized floating WhatsApp chat launcher with custom agent greeting, brand colors, and pre-filled intent—then paste a single lightweight <script> tag into Shopify, WordPress, Webflow, or Next.js.',
    howItWorks: [
      {
        step: '01',
        title: 'Customize Brand Colors, Position & Agent Welcome Card',
        description:
          'Set your WhatsApp number, support desk title, response-time badge, welcome bubble copy, and left/right screen placement while testing the live interactive widget preview.',
      },
      {
        step: '02',
        title: 'Copy the Lightweight 1-Line <script> Snippet',
        description:
          'Copy the generated async script tag powered by convoza-whatsapp.js (<4 KB, Shadow-DOM isolated so it never slows down Core Web Vitals or breaks site CSS).',
      },
      {
        step: '03',
        title: 'Paste Before </body> & Route Leads to Shared Inbox',
        description:
          'Paste into your site footer, Google Tag Manager, Shopify theme.liquid, or WordPress header/footer—and pair with CONVOZA so multiple agents can answer every website visitor.',
      },
    ],
    faqs: [
      {
        q: 'Is the CONVOZA WhatsApp website chat widget completely free to use?',
        a: 'Yes! The embeddable convoza-whatsapp.js widget is 100% free with zero monthly fees, unlimited impressions, and unlimited clicks across HTML, WordPress, WooCommerce, Shopify, Webflow, and React/Next.js websites.',
      },
      {
        q: 'Will adding this WhatsApp widget slow down my website Lighthouse or LCP score?',
        a: 'No. The script is under 4 KB, loads asynchronously with defer, uses zero external fonts or heavy frameworks, and isolates its styles inside Shadow DOM for 0.00 CLS impact.',
      },
      {
        q: 'Can multiple sales or support agents reply to chats started from this website widget?',
        a: 'Yes! When your widget number is connected to CONVOZA Official Meta Cloud API, every website visitor chat lands in our 3-Column Multi-Agent Shared Team Inbox with automated greeting bots, round-robin routing, and phone masking.',
      },
      {
        q: 'Does it work on both mobile and desktop browsers?',
        a: 'Yes. On mobile devices it deep-links directly into the native WhatsApp app with your pre-filled message; on desktop it opens WhatsApp Desktop or WhatsApp Web seamlessly.',
      },
    ],
  },
];

export function getToolBySlug(slug: string): FreeToolConfig | undefined {
  return FREE_TOOLS.find((tool) => tool.slug === slug);
}
