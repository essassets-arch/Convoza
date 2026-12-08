export interface CompetitorComparison {
  slug: string;
  competitorName: string;
  tagline: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  competitorBasePriceInr: string;
  competitorMarkupNote: string;
  annualSavingsEstimateInr: string;
  summaryVerdict: string;
  painPointsSolved: Array<{
    title: string;
    detail: string;
  }>;
  matrixRows: Array<{
    feature: string;
    convoza: string;
    competitor: string;
  }>;
  faqs: Array<{
    q: string;
    a: string;
  }>;
}

export const COMPETITOR_COMPARISONS: CompetitorComparison[] = [
  {
    slug: 'wati-alternative',
    competitorName: 'Wati',
    tagline: 'Switch from Wati 20% message markups & extra chatbot fees to ₹0.00 markup Cloud API.',
    seoTitle: 'Best Wati Alternative in India (2026) — ₹0 Markup | CONVOZA',
    seoDescription:
      'Compare CONVOZA vs Wati pricing, per-message markups, AI chatbot limits, WhatsApp voice calling, and agent seats. Save ₹1.8L+/year with 0% Meta markup.',
    keywords: [
      'wati alternative',
      'wati vs convoza',
      'wati pricing india alternative',
      'cheaper alternative to wati',
      'zero markup whatsapp api',
    ],
    competitorBasePriceInr: '₹2,499 – ₹16,999/mo + ~20% Meta markup',
    competitorMarkupNote: '~15%–20% per-message markup + paid AI session add-ons',
    annualSavingsEstimateInr: '₹1,85,000+/year at 50k msgs/mo',
    summaryVerdict:
      'Wati charges both a monthly subscription and a ~20% markup on Meta conversation rates, plus separate add-on fees for AI chatbot resolutions. CONVOZA delivers the Official Meta WhatsApp Business Platform with ₹0.00 markup, Custom AI Assistant, Built-In Voice Calling, and automatic phone masking included.',
    painPointsSolved: [
      {
        title: 'Eliminate 20% Per-Message Markups Instantly',
        detail:
          'Pay exact Meta official India rates (₹0.78–₹0.80 Marketing, ₹0.115 Utility, ₹0.00 Service) either directly on Meta Business Manager or via CONVOZA GST Wallet.',
      },
      {
        title: 'Bring Your Own Custom LLM (Zero Per-Ticket AI Tax)',
        detail:
          'Instead of paying per AI resolution, connect your own OpenAI-compatible or Custom Webhook LLM or use CONVOZA Knowledge Base autopilot inside the 24h free window.',
      },
      {
        title: 'Built-In WhatsApp Voice Calling & Miracle ERP Sync',
        detail:
          'Answer inbound WhatsApp voice calls in your browser and trigger automated GST invoices from Miracle ERP, Tally, Shopify, and IndiaMART.',
      },
    ],
    matrixRows: [
      { feature: 'Markup on Official Meta Rates', convoza: '₹0.00 (0% Markup)', competitor: '~15%–20% Markup' },
      { feature: 'Starting Plan Price (India)', convoza: '₹1,999/month', competitor: '₹2,499/month + add-ons' },
      { feature: 'Custom LLM / BYOK AI Chatbot', convoza: 'Included (OpenAI & Signed Webhook)', competitor: 'Paid per-ticket add-on' },
      { feature: 'WhatsApp Business Voice Calling', convoza: 'Built-in Browser Calling + Phone Bridge', competitor: 'Enterprise / Limited' },
      { feature: 'Agent Phone Number Masking', convoza: 'Automatic Server-Side Masking', competitor: 'Higher tiers only' },
      { feature: 'WhatsApp App Coexistence Mode', convoza: 'Supported (Keep Your Mobile App)', competitor: 'Limited availability' },
      { feature: 'Miracle ERP & IndiaMART Native Sync', convoza: '1-Click Webhook Connectors', competitor: 'Requires paid Zapier/Make' },
    ],
    faqs: [
      {
        q: 'Can I migrate my existing Wati WhatsApp number to CONVOZA without losing my number?',
        a: 'Yes! Disable Two-Step Verification (2FA PIN) inside Wati, launch CONVOZA Meta Embedded Signup, and migrate your existing WhatsApp Business number in under 5 minutes with zero number change.',
      },
      {
        q: 'Will my approved WhatsApp message templates carry over from Wati?',
        a: 'Approved templates stored on your WhatsApp Business Account sync automatically in 1 click via CONVOZA Template Studio ("Sync from Meta"), plus you get instant access to Meta’s Pre-Approved Template Library.',
      },
      {
        q: 'How much do D2C brands save switching from Wati to CONVOZA?',
        a: 'A brand sending 50,000 Marketing + 30,000 Utility messages per month typically saves ₹12,000–₹18,000 every single month on message markups and AI add-ons alone.',
      },
    ],
  },
  {
    slug: 'aisensy-alternative',
    competitorName: 'AiSensy',
    tagline: 'Upgrade from basic broadcast tools to enterprise Shared Inbox, Custom LLM AI & ₹0 markup.',
    seoTitle: 'Best AiSensy Alternative in India (2026) — Zero Markup | CONVOZA',
    seoDescription:
      'Compare CONVOZA vs AiSensy on Meta message markups, multi-agent inbox speed, Custom AI chatbot, WhatsApp voice calling, and CTWA ad attribution.',
    keywords: [
      'aisensy alternative',
      'aisensy vs convoza',
      'aisensy pricing markup',
      'whatsapp marketing platform india',
    ],
    competitorBasePriceInr: '₹999 – ₹3,200/mo + per-message margin & flow add-ons',
    competitorMarkupNote: 'Per-message margin above official Meta rate + paid flow builder add-on',
    annualSavingsEstimateInr: '₹1,20,000+/year at scale',
    summaryVerdict:
      'AiSensy charges extra monthly fees for its Drag-and-Drop Chatbot Builder and adds per-message markups on broadcasts. CONVOZA bundles Automation Flows, Custom LLM AI, Shared Inbox, CTWA CAPI attribution, and ₹0.00 Meta markup in one unified stack.',
    painPointsSolved: [
      {
        title: 'No Extra ₹1,999/mo Fee Just to Build Chatbot Flows',
        detail:
          'Every CONVOZA plan includes rule-based keyword flows, Knowledge Base AI, and 1-click Store/ERP connectors out of the box.',
      },
      {
        title: 'True 3-Column Real-Time Shared Team Inbox',
        detail:
          'Built for serious support and sales teams with internal private notes, role-based phone masking, and instant live sync.',
      },
      {
        title: 'Anti-Spam Quality Circuit-Breaker Protects Your Number',
        detail:
          'Automatic campaign pause if Meta downgrades quality rating or failure rates spike above 15%, protecting your WhatsApp Business Account from bans.',
      },
    ],
    matrixRows: [
      { feature: 'Per-Message Markup Over Meta', convoza: '₹0.00 (Direct Meta / 0% Pass-Through)', competitor: 'Markup on Marketing & Utility' },
      { feature: 'Automation & AI Chatbot Flows', convoza: 'Included in All Plans', competitor: 'Paid Flow Builder Add-On' },
      { feature: 'WhatsApp Business Voice Calling', convoza: 'Included in Shared Inbox', competitor: 'Not Built-In' },
      { feature: 'Agent Phone Masking (DPDP)', convoza: 'Server-Side Enforced', competitor: 'Enterprise Add-On' },
      { feature: 'CTWA Conversions API (CAPI)', convoza: '1-Click Purchase / Lead Dispatch', competitor: 'Limited' },
    ],
    faqs: [
      {
        q: 'Does CONVOZA charge extra for chatbot flows like AiSensy?',
        a: 'No. Keyword automation flows, Knowledge Base grounding, and Dual-Mode Custom LLM AI integration are included without separate flow-builder subscription fees.',
      },
      {
        q: 'Can I run Click-to-WhatsApp (CTWA) Facebook & Instagram Ads with CONVOZA?',
        a: 'Yes! CONVOZA captures ctwa_clid, ad headline, and source ID automatically on every inbound ad lead and lets your team fire Purchase and Lead conversions straight back to Meta CAPI.',
      },
    ],
  },
  {
    slug: 'interakt-alternative',
    competitorName: 'Interakt',
    tagline: 'Move beyond Shopify-only templates to full ERP, IndiaMART, Voice Calling & Custom LLM AI.',
    seoTitle: 'Best Interakt Alternative (2026) — Full CRM, ERP & D2C Suite | CONVOZA',
    seoDescription:
      'Compare CONVOZA vs Interakt (Jio Haptik) on zero-markup WhatsApp Cloud API pricing, Shopify COD verification, Miracle ERP sync, and Custom LLM AI.',
    keywords: ['interakt alternative', 'interakt vs convoza', 'shopify whatsapp cod verification india'],
    competitorBasePriceInr: '₹2,499+/mo + per-conversation markups',
    competitorMarkupNote: 'Category markups on Marketing/Utility + enterprise gating for advanced AI',
    annualSavingsEstimateInr: '₹1,45,000+/year',
    summaryVerdict:
      'While Interakt focuses primarily on basic D2C notifications, CONVOZA powers both high-converting D2C (Shopify/WooCommerce Abandoned Cart + 1-tap COD confirmation) and Indian B2B SMEs (Miracle ERP GST invoices, IndiaMART leads, and WhatsApp voice calling) with ₹0.00 message markup.',
    painPointsSolved: [
      {
        title: '1-Tap Interactive COD Order Confirmation to Slash RTO',
        detail:
          'Automatically send Confirm / Cancel interactive reply buttons on COD orders and tag contacts COD-Confirmed or COD-Cancelled in real time.',
      },
      {
        title: 'Unified D2C + B2B ERP Connectors',
        detail:
          'Native webhook connectors for Shopify, WooCommerce, Razorpay, Miracle ERP, and IndiaMART without third-party middleware.',
      },
      {
        title: 'Carousel & Limited-Time Offer (LTO) Template Studio',
        detail:
          'Launch swipeable 10-card product carousels and countdown coupon templates directly from CONVOZA.',
      },
    ],
    matrixRows: [
      { feature: 'Markup on Meta Conversations', convoza: '₹0.00 (0% Markup)', competitor: 'Markup per conversation' },
      { feature: '1-Tap COD Confirmation Tagging', convoza: 'Built-In Automated Tagging', competitor: 'Supported' },
      { feature: 'Miracle ERP & Tally GST Sync', convoza: 'Native Connector', competitor: 'Not Native' },
      { feature: 'Custom LLM Endpoint (BYOK)', convoza: 'Included', competitor: 'Locked to proprietary bot' },
      { feature: 'In-Browser WhatsApp Voice Desk', convoza: 'Included', competitor: 'Not Included' },
    ],
    faqs: [
      {
        q: 'Does CONVOZA support Shopify Cash-on-Delivery (COD) confirmation?',
        a: 'Yes! Our Shopify and WooCommerce connectors automatically detect COD orders, send 2-button interactive confirmation prompts, and tag contacts COD-Confirmed or COD-Cancelled immediately.',
      },
      {
        q: 'Can I keep using my mobile WhatsApp Business App when switching from Interakt?',
        a: 'Yes—CONVOZA supports official Meta Coexistence mode so eligible numbers can keep the mobile WhatsApp Business App active while syncing with your CONVOZA workspace.',
      },
    ],
  },
  {
    slug: 'gallabox-alternative',
    competitorName: 'Gallabox',
    tagline: 'Enterprise multi-agent WhatsApp CRM & Custom LLM AI without per-seat price bloat.',
    seoTitle: 'Best Gallabox Alternative (2026) — Zero Markup & Custom AI | CONVOZA',
    seoDescription:
      'Compare CONVOZA vs Gallabox for Indian & UAE sales teams: ₹0 Meta markup, generous team seats, Custom AI assistant, and WhatsApp Business voice calling.',
    keywords: ['gallabox alternative', 'gallabox vs convoza', 'multi agent whatsapp inbox india'],
    competitorBasePriceInr: '₹5,999+/mo (6 users) + conversation markups',
    competitorMarkupNote: 'Higher base seat bundles + per-message markup',
    annualSavingsEstimateInr: '₹1,60,000+/year',
    summaryVerdict:
      'Gallabox requires steep multi-seat base plans and still marks up Meta conversation costs. CONVOZA starts at ₹1,999/month with ₹0.00 Meta markup, automatic agent phone masking, and WhatsApp voice calling.',
    painPointsSolved: [
      {
        title: 'Lower Base Subscription + ₹0.00 Message Markup',
        detail: 'Scale from 5 to 25+ sales agents without punitive per-seat add-ons or hidden conversation markups.',
      },
      {
        title: 'Strict Server-Side Phone Number Masking for Sales Reps',
        detail: 'Prevent lead leakage: agent and viewer roles see +91 •••• ••1080 across live chats, workspace screens, and blocked CSV exports.',
      },
      {
        title: 'Instant Pre-Approved Meta Template Library',
        detail: 'Launch Meta-vetted OTP and order templates in seconds without 24-hour approval delays.',
      },
    ],
    matrixRows: [
      { feature: 'Entry Subscription Price', convoza: '₹1,999/month', competitor: '₹5,999+/month' },
      { feature: 'Meta Message Markup', convoza: '₹0.00 (0%)', competitor: 'Markup applied' },
      { feature: 'Automatic Phone Masking', convoza: 'Included (Always-On Protection)', competitor: 'Scale/Pro plans only' },
      { feature: 'In-Browser Voice Calling', convoza: 'Included', competitor: 'Limited' },
    ],
    faqs: [
      {
        q: 'How does CONVOZA protect our lead database when 15+ sales agents use the inbox?',
        a: 'Enable "Mask Customer Phone Numbers" in Workspace Settings. CONVOZA automatically hides customer phone digits (+91 •••• ••1080) across live chats and blocks CSV exports for agent and viewer roles.',
      },
      {
        q: 'Does CONVOZA support LeadSquared, Zoho, and IndiaMART leads?',
        a: 'Yes! Connect IndiaMART, Zoho, LeadSquared, or any custom CRM via 1-click webhook connectors or REST API keys.',
      },
    ],
  },
  {
    slug: 'doubletick-alternative',
    competitorName: 'DoubleTick',
    tagline: 'Replace rigid annual lock-ins with transparent monthly/annual billing & WhatsApp voice calling.',
    seoTitle: 'Best DoubleTick Alternative (2026) — Flexible Plans & ₹0 Markup | CONVOZA',
    seoDescription:
      'Compare CONVOZA vs DoubleTick: no mandatory annual lock-in, ₹0 Meta message markup, Custom LLM AI chatbot, and desktop/mobile Shared Inbox.',
    keywords: ['doubletick alternative', 'doubletick vs convoza', 'whatsapp broadcast tool india'],
    competitorBasePriceInr: '₹2,500–₹3,500/mo (billed annually) + message markup',
    competitorMarkupNote: 'Annual upfront billing required on most tiers + message margin',
    annualSavingsEstimateInr: '₹1,35,000+/year',
    summaryVerdict:
      'DoubleTick forces upfront annual commitments and marks up broadcast messages. CONVOZA offers transparent monthly or annual INR plans, ₹0.00 Meta markup, and high-throughput 50–250+ msg/sec broadcast queues.',
    painPointsSolved: [
      {
        title: 'Zero Mandatory Annual Lock-In',
        detail: 'Start monthly at ₹1,999/mo or choose annual billing only when you want extra savings.',
      },
      {
        title: 'High-Speed Bulk Campaigns with Auto-Refund on Failure',
        detail: 'Failed Meta deliveries automatically refund your CONVOZA Prepaid INR Wallet down to the exact paisa.',
      },
      {
        title: 'Desktop + Mobile Responsive Inbox + Voice Calls',
        detail: 'Give field and inside-sales reps fast mobile web access plus in-browser WhatsApp voice calling.',
      },
    ],
    matrixRows: [
      { feature: 'Billing Flexibility', convoza: 'Monthly or Annual (No Lock-In)', competitor: 'Annual Upfront Lock-In' },
      { feature: 'Meta Conversation Markup', convoza: '₹0.00 (0%)', competitor: 'Markup per message' },
      { feature: 'Auto Wallet Refund on Failed Msg', convoza: 'Automatic Paisa-Exact Refund', competitor: 'Manual / Varies' },
      { feature: 'Custom LLM AI Integration', convoza: 'Included', competitor: 'Limited' },
    ],
    faqs: [
      {
        q: 'Do I have to pay for 12 months upfront on CONVOZA like DoubleTick?',
        a: 'No. CONVOZA lets you subscribe month-to-month with instant Razorpay UPI/Card checkout and official 18% GST invoices.',
      },
      {
        q: 'What happens if Meta fails to deliver some numbers in a bulk broadcast?',
        a: 'When using CONVOZA Prepaid INR Wallet mode, any message marked FAILED by Meta webhooks triggers an automatic, idempotent wallet refund.',
      },
    ],
  },
  {
    slug: 'gupshup-alternative',
    competitorName: 'Gupshup',
    tagline: 'Escape legacy enterprise bureaucracy—get developer APIs + ready-to-use UI in 2 minutes.',
    seoTitle: 'Best Gupshup Alternative (2026) — Modern Cloud API + Shared Inbox | CONVOZA',
    seoDescription:
      'Compare CONVOZA vs Gupshup: 2-minute Meta Embedded Signup, modern 3-column Shared Inbox, SHA-256 REST API keys, and transparent INR pricing.',
    keywords: ['gupshup alternative', 'gupshup vs convoza', 'whatsapp cloud api developer platform india'],
    competitorBasePriceInr: 'Custom Enterprise Quotes + per-message platform fee ($0.001+)',
    competitorMarkupNote: 'Per-message Gupshup platform fee on every inbound & outbound message',
    annualSavingsEstimateInr: '₹2,40,000+/year at high OTP/Utility volume',
    summaryVerdict:
      'Gupshup charges a per-message gateway fee even on inbound messages and requires separate software if your support team needs a modern Shared Inbox. CONVOZA gives developers clean REST APIs + webhooks AND gives operations teams a full Shared Inbox, Template Studio, and AI Agent in one platform.',
    painPointsSolved: [
      {
        title: 'Zero Per-Message Gateway Fee on Inbound or Outbound',
        detail: 'Stop paying $0.001 per message on high-volume OTPs and free 24-hour customer service replies.',
      },
      {
        title: 'Ready-Made Team Inbox + Developer REST API Together',
        detail: 'Developers dispatch OTPs via x-api-key while support agents handle replies in the live Shared Inbox.',
      },
      {
        title: '2-Minute Self-Serve Onboarding',
        detail: 'No weeks-long enterprise sales cycles—connect your WhatsApp Business number live in 120 seconds.',
      },
    ],
    matrixRows: [
      { feature: 'Per-Message Gateway / Pass-Through Fee', convoza: '₹0.00', competitor: '$0.001+ per message (in & out)' },
      { feature: 'Built-In Multi-Agent Shared Inbox', convoza: 'Included', competitor: 'Separate paid product' },
      { feature: 'Self-Serve Onboarding Speed', convoza: '2 Minutes (Embedded Signup)', competitor: 'Days / Enterprise KYB' },
      { feature: 'REST API + HMAC Webhooks', convoza: 'Full OpenAPI v1 Included', competitor: 'Included' },
    ],
    faqs: [
      {
        q: 'Does CONVOZA charge a per-message fee on inbound WhatsApp messages like Gupshup?',
        a: 'Never. Inbound customer messages and 24-hour service replies carry ₹0.00 Meta fee and ₹0.00 CONVOZA fee.',
      },
      {
        q: 'Can our engineering team send Authentication OTPs via REST API?',
        a: 'Yes! Generate a scoped cvz_live_... API key in Settings and call POST /api/v1/messages/send with instant delivery over the official Meta WhatsApp Business Platform.',
      },
    ],
  },
  {
    slug: 'respond-io-alternative',
    competitorName: 'Respond.io',
    tagline: 'Enterprise WhatsApp automation, Custom LLM AI & Voice Calling at 75% lower INR cost.',
    seoTitle: 'Best Respond.io Alternative in India & UAE (2026) | CONVOZA',
    seoDescription:
      'Compare CONVOZA vs Respond.io: save 70%–80% on USD seat & MAC pricing with flat INR plans, Custom AI assistant, WhatsApp voice calling, and GST billing.',
    keywords: ['respond.io alternative', 'respond io pricing india', 'respond.io vs convoza'],
    competitorBasePriceInr: '$99 – $349+/mo (₹8,400 – ₹29,500+/mo) + MAC overages',
    competitorMarkupNote: 'Monthly Active Contact (MAC) overage tiers billed in USD',
    annualSavingsEstimateInr: '₹2,10,000+/year',
    summaryVerdict:
      'Respond.io bills in USD and penalizes fast-growing brands with Monthly Active Contact (MAC) overage charges. CONVOZA provides transparent INR GST billing, generous contact allowances, WhatsApp Business Voice Calling, and Custom AI BYOK at a fraction of the cost.',
    painPointsSolved: [
      {
        title: 'No Punitive Monthly Active Contact (MAC) USD Overages',
        detail: 'Predictable INR plans with 18% GST input tax credit for Indian & UAE businesses.',
      },
      {
        title: 'Native Indian Commerce Stack (Razorpay, Miracle ERP, IndiaMART)',
        detail: 'Purpose-built connectors for Indian B2B and D2C workflows that global USD tools ignore.',
      },
      {
        title: 'Full WhatsApp Cloud Voice API + SIP Trunking',
        detail: 'Handle voice calls in the browser or route to your SIP PBX / off-hours Voice-AI webhook.',
      },
    ],
    matrixRows: [
      { feature: 'Base Platform Cost', convoza: 'From ₹1,999/mo (INR + GST)', competitor: 'From $99–$349/mo (USD)' },
      { feature: 'Monthly Active Contact Overages', convoza: 'None', competitor: 'Strict MAC overage fees' },
      { feature: 'WhatsApp Voice Calling + SIP', convoza: 'Included', competitor: 'Higher tiers only' },
      { feature: 'Indian GST Tax Invoice (18% ITC)', convoza: 'Automated GST Invoice', competitor: 'Foreign USD card charge' },
    ],
    faqs: [
      {
        q: 'Does CONVOZA charge Monthly Active Contact (MAC) overage fees like Respond.io?',
        a: 'No. Your plan includes generous contact storage and campaign allowances with zero surprise USD MAC surcharges.',
      },
      {
        q: 'Can our Indian finance team claim 18% GST input tax credit on CONVOZA?',
        a: 'Yes! Add your company GSTIN in Workspace Settings and receive compliant Indian GST tax invoices from Emperor Smart Solutions.',
      },
    ],
  },
  {
    slug: 'sleekflow-alternative',
    competitorName: 'SleekFlow',
    tagline: 'Faster WhatsApp Cloud API broadcasts, Carousel templates & AI without USD enterprise pricing.',
    seoTitle: 'Best SleekFlow Alternative (2026) — High-Speed Cloud API | CONVOZA',
    seoDescription:
      'Compare CONVOZA vs SleekFlow on WhatsApp Cloud API pricing, Carousel & LTO templates, Custom LLM AI, and Shopify/ERP automation.',
    keywords: ['sleekflow alternative', 'sleekflow vs convoza', 'whatsapp omnichannel crm alternative'],
    competitorBasePriceInr: '$149 – $399+/mo (₹12,500 – ₹33,500+/mo) + number hosting fee',
    competitorMarkupNote: 'Per-number WhatsApp hosting fees ($15/number/mo) + USD subscription',
    annualSavingsEstimateInr: '₹2,25,000+/year',
    summaryVerdict:
      'SleekFlow charges steep USD subscriptions plus extra monthly hosting fees for every connected WhatsApp number. CONVOZA charges ₹0 per-number hosting fee inside your plan quota and ₹0.00 Meta message markup.',
    painPointsSolved: [
      {
        title: 'Zero $15/Month Per-Number Hosting Surcharge',
        detail: 'Connect official WhatsApp Business numbers inside your plan allowance without per-number hosting taxes.',
      },
      {
        title: 'Rich Carousel, Limited-Time Offer & Interactive Flows',
        detail: 'Ship high-ROAS swipeable product carousels, coupon timers, and interactive list menus effortlessly.',
      },
      {
        title: 'Dedicated Ahmedabad Engineering Support',
        detail: 'Direct WhatsApp & phone support from Emperor Smart Solutions engineers (+91 63543 51080).',
      },
    ],
    matrixRows: [
      { feature: 'Subscription Pricing', convoza: 'From ₹1,999/mo', competitor: 'From $149+/mo' },
      { feature: 'Extra Per-Number Hosting Fee', convoza: '₹0', competitor: '$15/number/month' },
      { feature: 'Carousel & LTO Template Studio', convoza: 'Included', competitor: 'Pro/Premium tiers' },
      { feature: 'Custom LLM BYOK Adapter', convoza: 'Included', competitor: 'Proprietary credits' },
    ],
    faqs: [
      {
        q: 'Does CONVOZA charge an extra monthly hosting fee per WhatsApp phone number?',
        a: 'No. Every CONVOZA plan includes WhatsApp Business number slots (up to 10+ on Enterprise) with zero per-number hosting fees.',
      },
      {
        q: 'Does CONVOZA support Multi-Card Carousel and Limited-Time Offer templates?',
        a: 'Yes! Build up to 10-card image/video Carousels and countdown Limited-Time Offer (LTO) templates directly in Template Studio.',
      },
    ],
  },
];

export function getComparisonBySlug(slug: string): CompetitorComparison | undefined {
  return COMPETITOR_COMPARISONS.find((item) => item.slug === slug);
}
