export interface IntegrationGuide {
  slug: string;
  name: string;
  category: 'Accounting & ERP' | 'E-Commerce' | 'B2B Marketplace' | 'Payments' | 'CRM & Sales';
  badge: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  heroSummary: string;
  setupMinutes: string;
  useCases: Array<{
    trigger: string;
    whatsappAction: string;
    businessImpact: string;
  }>;
  sampleWebhookJson: string;
  faqs: Array<{
    q: string;
    a: string;
  }>;
}

export const INTEGRATION_GUIDES: IntegrationGuide[] = [
  {
    slug: 'miracle-erp',
    name: 'Miracle Accounting ERP',
    category: 'Accounting & ERP',
    badge: 'Official Partner Connector',
    seoTitle: 'Miracle Accounting Software WhatsApp API Integration | CONVOZA',
    seoDescription:
      'Automate GST Invoice PDFs, ledger statements, payment reminders & dispatch alerts from Miracle Accounting ERP on Official WhatsApp Cloud API via CONVOZA.',
    keywords: [
      'miracle accounting software whatsapp integration',
      'miracle erp whatsapp invoice pdf',
      'gst invoice whatsapp automation gujarat',
      'miracle software official whatsapp api',
    ],
    heroSummary:
      'Built by Emperor Smart Solutions for Indian manufacturers, wholesalers, and traders using Miracle Accounting Software: automatically deliver GST Tax Invoice PDFs, outstanding ledger reminders, and transport LR updates over Official Meta WhatsApp Cloud API.',
    setupMinutes: '3 Minutes',
    useCases: [
      {
        trigger: 'Sales Voucher / GST Invoice Saved in Miracle ERP',
        whatsappAction: 'Sends Utility PDF Document template with Party Name, Voucher No & Net Amount',
        businessImpact: 'Zero manual PDF saving or WhatsApp Web number bans; instant buyer confirmation.',
      },
      {
        trigger: 'Receivable Bill Crosses Due Date (30/45/60 Days)',
        whatsappAction: 'Dispatches polite automated Ledger Outstanding reminder with UPI/Razorpay link',
        businessImpact: 'Accelerates B2B payment collection cycles by 28%–40%.',
      },
      {
        trigger: 'Transport Bilty / LR Number Updated',
        whatsappAction: 'Notifies dealer with courier/transporter name and tracking details',
        businessImpact: 'Eliminates 70%+ of inbound "Where is my dispatch?" phone calls.',
      },
    ],
    sampleWebhookJson: `{
  "partyName": "Shreeji Industrial Traders",
  "partyPhone": "+919876543210",
  "invoiceNo": "GST/26-27/0841",
  "netAmount": "48,500.00",
  "invoicePdfUrl": "https://erp.yourdomain.com/invoices/0841.pdf"
}`,
    faqs: [
      {
        q: 'Why should Miracle ERP users switch from unofficial WhatsApp Web plugins to CONVOZA?',
        a: 'Unofficial browser-scraping bots violate Meta terms and get your business phone number permanently banned. CONVOZA uses the Official Meta WhatsApp Business Platform with verified Utility PDF templates (~₹0.115/invoice) and zero ban risk.',
      },
      {
        q: 'How do I connect Miracle ERP to CONVOZA?',
        a: 'Open Dashboard → AI & Automations → Store & ERP Connectors, select Miracle Accounting ERP, copy your unique HTTPS Webhook URL + X-Connector-Secret, and configure Miracle’s webhook/API export.',
      },
    ],
  },
  {
    slug: 'indiamart',
    name: 'IndiaMART Lead Sync',
    category: 'B2B Marketplace',
    badge: 'Instant B2B Lead Reply',
    seoTitle: 'IndiaMART to WhatsApp Automation & CRM Lead Sync | CONVOZA',
    seoDescription:
      'Reply to every new IndiaMART buyer inquiry on WhatsApp in under 3 seconds, send product PDF catalogs automatically, and assign leads to sales agents in CONVOZA.',
    keywords: [
      'indiamart whatsapp integration',
      'indiamart lead auto reply whatsapp',
      'indiamart crm whatsapp automation',
    ],
    heroSummary:
      'In B2B manufacturing and wholesale, the vendor who replies to an IndiaMART inquiry in the first 60 seconds wins the order. CONVOZA ingests IndiaMART Push API webhooks in real time, tags the contact IndiaMART-Lead, sends your catalog on WhatsApp, and alerts your sales desk.',
    setupMinutes: '2 Minutes',
    useCases: [
      {
        trigger: 'New IndiaMART BuyLead / Direct Inquiry Push Webhook',
        whatsappAction: 'Instant personalized greeting naming exact QUERY_PRODUCT_NAME + PDF brochure',
        businessImpact: '3.4× higher buyer response rate vs calling hours later.',
      },
      {
        trigger: 'Buyer Replies with Quantity or City',
        whatsappAction: 'Custom LLM AI qualifies MOQ & routes conversation to regional sales rep in Shared Inbox',
        businessImpact: 'Zero missed B2B inquiries even on Sundays and evenings.',
      },
    ],
    sampleWebhookJson: `{
  "UNIQUE_QUERY_ID": "IM-9920148",
  "SENDER_NAME": "Rohan Mehta",
  "SENDER_MOBILE": "+919825012345",
  "SENDER_CITY": "Rajkot",
  "QUERY_PRODUCT_NAME": "3-Ply Corrugated Packaging Boxes"
}`,
    faqs: [
      {
        q: 'Does CONVOZA work with IndiaMART’s official Push CRM Webhook API?',
        a: 'Yes! Paste your CONVOZA IndiaMART Connector URL directly into your IndiaMART Seller Panel Push API configuration—zero Zapier or Google Apps Script needed.',
      },
      {
        q: 'Can we hide IndiaMART buyer phone numbers from junior sales agents?',
        a: 'Yes! Turn on Agent Phone Masking in CONVOZA Settings so sales agents can chat and place browser voice calls without exporting or viewing full buyer phone numbers.',
      },
    ],
  },
  {
    slug: 'shopify',
    name: 'Shopify Store',
    category: 'E-Commerce',
    badge: 'COD + Abandoned Cart',
    seoTitle: 'Shopify WhatsApp API Integration — Abandoned Cart & COD | CONVOZA',
    seoDescription:
      'Recover 25%+ Shopify abandoned checkouts, verify Cash-on-Delivery (COD) orders with 1-tap WhatsApp buttons to reduce RTO, and send live shipping updates.',
    keywords: [
      'shopify whatsapp integration india',
      'shopify cod order confirmation whatsapp',
      'shopify abandoned cart whatsapp recovery',
    ],
    heroSummary:
      'Turn WhatsApp into your highest-ROAS Shopify revenue channel: verify HMAC-signed Shopify webhooks, recover abandoned checkouts with dynamic checkout links, and slash Indian COD RTO losses with 1-tap Confirm / Cancel interactive buttons.',
    setupMinutes: '2 Minutes',
    useCases: [
      {
        trigger: 'Shopify COD Order Created (orders/create)',
        whatsappAction: 'Sends Interactive Reply Buttons: [Confirm Order] / [Cancel Order]',
        businessImpact: 'Automatically tags contact COD-Confirmed or COD-Cancelled, cutting RTO by up to 35%.',
      },
      {
        trigger: 'Abandoned Checkout Detected (checkouts/update)',
        whatsappAction: 'Dispatches personalized recovery message with 1-tap checkout URL & LTO coupon',
        businessImpact: 'Recovers 18%–28% of high-intent abandoned carts.',
      },
    ],
    sampleWebhookJson: `{
  "id": 8890124,
  "name": "#SHP-4920",
  "gateway": "Cash on Delivery (COD)",
  "total_price": "2499.00",
  "customer": { "first_name": "Aarav", "last_name": "Patel", "phone": "+919876543210" }
}`,
    faqs: [
      {
        q: 'How does CONVOZA verify Shopify webhook security?',
        a: 'CONVOZA cryptographically verifies every incoming Shopify order event against your store signing secret to ensure only authentic requests trigger messages.',
      },
      {
        q: 'What happens when a customer taps "Confirm Order" on WhatsApp?',
        a: 'CONVOZA’s Meta webhook engine automatically applies the COD-Confirmed CRM tag to the contact and updates the Shared Inbox in real time.',
      },
    ],
  },
  {
    slug: 'woocommerce',
    name: 'WooCommerce (WordPress)',
    category: 'E-Commerce',
    badge: 'Native Webhook Sync',
    seoTitle: 'WooCommerce WhatsApp Order & COD Notification Plugin Alternative | CONVOZA',
    seoDescription:
      'Connect WordPress WooCommerce webhooks directly to Official Meta WhatsApp Cloud API for order confirmations, COD verification, and floating live chat.',
    keywords: ['woocommerce whatsapp notification', 'wordpress whatsapp cloud api integration'],
    heroSummary:
      'Connect any WordPress + WooCommerce store without heavy PHP plugins that slow down checkout: paste one native WooCommerce Webhook URL and our <4KB floating chat widget.',
    setupMinutes: '3 Minutes',
    useCases: [
      {
        trigger: 'WooCommerce Order Created (payment_method = cod)',
        whatsappAction: 'Sends interactive COD confirmation buttons before warehouse dispatch',
        businessImpact: 'Stops fake COD orders before courier pickup.',
      },
      {
        trigger: 'Order Status Changed to Completed / Shipped',
        whatsappAction: 'Sends Utility invoice & tracking notification',
        businessImpact: '98% open rate compared to <18% on WooCommerce transactional emails.',
      },
    ],
    sampleWebhookJson: `{
  "id": 5521,
  "number": "5521",
  "payment_method": "cod",
  "total": "1899.00",
  "billing": { "first_name": "Priya", "last_name": "Shah", "phone": "+919876543210" }
}`,
    faqs: [
      {
        q: 'Do I need to install a paid WordPress plugin to connect WooCommerce?',
        a: 'No! Go to WooCommerce → Settings → Advanced → Webhooks, add a webhook for "Order created", and paste your CONVOZA Connector URL.',
      },
    ],
  },
  {
    slug: 'razorpay',
    name: 'Razorpay Payments',
    category: 'Payments',
    badge: 'Instant UPI / Card Receipts',
    seoTitle: 'Razorpay WhatsApp Payment Confirmation & Link Automation | CONVOZA',
    seoDescription:
      'Send instant WhatsApp payment receipts, GST invoices, and failed-payment retry links via Razorpay HMAC-verified webhooks on CONVOZA.',
    keywords: ['razorpay whatsapp integration', 'razorpay payment receipt whatsapp'],
    heroSummary:
      'Delight Indian buyers the second their UPI or card payment clears: verify X-Razorpay-Signature webhooks and send instant WhatsApp payment receipts or failed-payment recovery links.',
    setupMinutes: '2 Minutes',
    useCases: [
      {
        trigger: 'payment.captured Webhook from Razorpay',
        whatsappAction: 'Instant WhatsApp confirmation with ₹ Amount & Payment Reference ID',
        businessImpact: 'Builds immediate buyer trust and eliminates payment status tickets.',
      },
      {
        trigger: 'payment.failed Event',
        whatsappAction: 'Sends helpful retry link & offers live agent assistance in 1 tap',
        businessImpact: 'Recovers 15%–22% of dropped UPI/card checkouts.',
      },
    ],
    sampleWebhookJson: `{
  "event": "payment.captured",
  "payload": {
    "payment": {
      "entity": { "id": "pay_P99xYz102", "amount": 499900, "contact": "+919876543210" }
    }
  }
}`,
    faqs: [
      {
        q: 'Is Razorpay webhook signature verification supported?',
        a: 'Yes. Save your Razorpay Webhook Secret in the CONVOZA Connector and every request is verified cryptographically via X-Razorpay-Signature.',
      },
    ],
  },
  {
    slug: 'tally-prime',
    name: 'TallyPrime GST & Ledger',
    category: 'Accounting & ERP',
    badge: 'TDL / JSON Webhook',
    seoTitle: 'TallyPrime Official WhatsApp Cloud API Integration | CONVOZA',
    seoDescription:
      'Send TallyPrime GST tax invoices, sales orders, and outstanding receivable reminders via Official Meta WhatsApp Cloud API with zero number ban risk.',
    keywords: ['tally prime whatsapp integration', 'tally official whatsapp cloud api'],
    heroSummary:
      'Connect TallyPrime TDL HTTP POST actions or middleware directly to CONVOZA’s REST API & Custom Webhook Connector for ban-safe Utility invoice and ledger delivery.',
    setupMinutes: '5 Minutes',
    useCases: [
      {
        trigger: 'TallyPrime Sales Invoice Print / Save',
        whatsappAction: 'Dispatches PDF GST Invoice template to registered buyer mobile',
        businessImpact: 'Saves 2+ hours of daily accounting admin work.',
      },
    ],
    sampleWebhookJson: `{
  "name": "Patel Hardware & Steels",
  "phone": "+919898012345",
  "referenceId": "TALLY/INV/1092",
  "amount": "82,600",
  "mediaUrl": "https://files.yourdomain.com/tally-inv-1092.pdf"
}`,
    faqs: [
      {
        q: 'Can TallyPrime send PDFs using CONVOZA x-api-key?',
        a: 'Yes! Use either our Custom Connector Webhook URL or POST /api/v1/messages/send with your cvz_live_... API key.',
      },
    ],
  },
  {
    slug: 'zoho-crm',
    name: 'Zoho CRM',
    category: 'CRM & Sales',
    badge: 'Two-Way Deal Sync',
    seoTitle: 'Zoho CRM WhatsApp Cloud API Integration (Zero Markup) | CONVOZA',
    seoDescription:
      'Trigger automated WhatsApp messages from Zoho CRM workflow rules, Deluge scripts, and deal stage updates using CONVOZA Official Cloud API.',
    keywords: ['zoho crm whatsapp integration india', 'zoho deluge whatsapp cloud api'],
    heroSummary:
      'Trigger instant WhatsApp welcome templates, demo reminders, and proposal follow-ups directly from Zoho CRM Workflow Webhooks or Deluge functions without paying Zoho per-message add-on markups.',
    setupMinutes: '3 Minutes',
    useCases: [
      {
        trigger: 'New Lead Created in Zoho CRM',
        whatsappAction: 'Sends personalized brochure & books discovery call via interactive buttons',
        businessImpact: 'Cuts lead-to-contact latency from hours to <2 seconds.',
      },
    ],
    sampleWebhookJson: `{
  "customerName": "Vikram Nair",
  "phone": "+919811098765",
  "referenceId": "ZOHO-DEAL-441",
  "message": "Hi Vikram, sharing our enterprise proposal as discussed."
}`,
    faqs: [
      {
        q: 'How do I trigger CONVOZA from Zoho CRM?',
        a: 'In Zoho CRM → Setup → Automation → Actions → Webhooks, paste your CONVOZA Connector URL with X-Connector-Secret header and map Lead/Contact Mobile.',
      },
    ],
  },
  {
    slug: 'leadsquared',
    name: 'LeadSquared CRM',
    category: 'CRM & Sales',
    badge: 'EdTech, Healthcare & BFSI',
    seoTitle: 'LeadSquared WhatsApp API Integration — Zero Markup | CONVOZA',
    seoDescription:
      'Connect LeadSquared Lapps & Automation Webhooks to CONVOZA Official WhatsApp Business Platform for counseling reminders, KYC updates, and WhatsApp voice calling.',
    keywords: ['leadsquared whatsapp integration', 'leadsquared whatsapp cloud api'],
    heroSummary:
      'Designed for high-velocity EdTech, hospital, real estate, and lending teams on LeadSquared: dispatch counseling alerts, collect documents on WhatsApp, and mask student/patient phone numbers from counselors.',
    setupMinutes: '4 Minutes',
    useCases: [
      {
        trigger: 'LeadSquared Stage Updated to Counseling Scheduled',
        whatsappAction: 'Sends WhatsApp session reminder + 1-tap Reschedule / Join buttons',
        businessImpact: 'Boosts counseling show-up rates by 32%+.',
      },
    ],
    sampleWebhookJson: `{
  "customerName": "Ananya Verma",
  "phone": "+919712345678",
  "referenceId": "LSQ-ADM-2026",
  "message": "Your counseling session is confirmed for 4:00 PM IST today."
}`,
    faqs: [
      {
        q: 'Does CONVOZA support phone number masking for LeadSquared tele-counselors?',
        a: 'Yes! Counselor seats assigned the AGENT role in CONVOZA see masked phone numbers (+91 •••• ••5678) across chat and WhatsApp voice calls.',
      },
    ],
  },
  {
    slug: 'hubspot',
    name: 'HubSpot CRM',
    category: 'CRM & Sales',
    badge: 'Workflows & CAPI',
    seoTitle: 'HubSpot WhatsApp Integration — Workflows & Shared Inbox | CONVOZA',
    seoDescription:
      'Trigger Official Meta WhatsApp templates from HubSpot Workflows and route inbound customer replies to your team with CONVOZA.',
    keywords: ['hubspot whatsapp integration india', 'hubspot workflow whatsapp webhook'],
    heroSummary:
      'Avoid $500+/month HubSpot WhatsApp add-on requirements: fire CONVOZA webhooks from any HubSpot Workflow or custom code action at ₹0.00 Meta markup.',
    setupMinutes: '3 Minutes',
    useCases: [
      {
        trigger: 'HubSpot Deal Enters Proposal Sent Stage',
        whatsappAction: 'Sends executive WhatsApp summary & interactive Q&A prompt',
        businessImpact: 'Shortens B2B enterprise deal cycles.',
      },
    ],
    sampleWebhookJson: `{
  "customerName": "Siddharth Rao",
  "phone": "+919900112233",
  "referenceId": "HS-DEAL-882",
  "message": "Hi Siddharth, your custom implementation roadmap is ready."
}`,
    faqs: [
      {
        q: 'Do we need HubSpot Marketing Hub Enterprise to use CONVOZA?',
        a: 'No! Any HubSpot tier with webhook actions or Zapier/Make/API access can trigger CONVOZA’s REST API or Connector Webhook.',
      },
    ],
  },
  {
    slug: 'google-sheets',
    name: 'Google Sheets Automation',
    category: 'CRM & Sales',
    badge: 'Zero-Code Row Trigger',
    seoTitle: 'Send Official WhatsApp Messages from Google Sheets (API) | CONVOZA',
    seoDescription:
      'Trigger official Meta WhatsApp templates automatically whenever a new row is added or updated in Google Sheets using CONVOZA Apps Script & Webhooks.',
    keywords: ['google sheets to whatsapp official api', 'send whatsapp from google sheets without ban'],
    heroSummary:
      'Replace risky Chrome extensions that get numbers banned: paste a 10-line Google Apps Script calling CONVOZA’s Official Cloud API whenever a new lead row or order status cell updates in Google Sheets.',
    setupMinutes: '3 Minutes',
    useCases: [
      {
        trigger: 'New Lead Row Appended from Google Forms / Meta Lead Ads',
        whatsappAction: 'Instant approved Welcome Template dispatched via CONVOZA',
        businessImpact: '100% compliant Meta Cloud API automation straight from spreadsheets.',
      },
    ],
    sampleWebhookJson: `{
  "customerName": "Karan Malhotra",
  "phone": "+919820011223",
  "referenceId": "SHEET-ROW-42",
  "message": "Thanks for submitting our inquiry form! How can we help?"
}`,
    faqs: [
      {
        q: 'Will my WhatsApp number get banned sending from Google Sheets via CONVOZA?',
        a: 'CONVOZA dispatches exclusively through the Official Meta WhatsApp Business Platform using approved templates and built-in Anti-Spam quality guards—never unofficial browser automation.',
      },
    ],
  },
];

export function getIntegrationBySlug(slug: string): IntegrationGuide | undefined {
  return INTEGRATION_GUIDES.find((item) => item.slug === slug);
}
