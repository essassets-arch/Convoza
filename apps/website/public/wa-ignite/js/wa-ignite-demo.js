(() => {
  'use strict';

  const DOUBLE_TICK_SVG =
    '<svg class="wad-ticks" viewBox="0 0 16 11" width="14" height="10" fill="none" aria-hidden="true"><path d="M11.1 1.1L4.6 8.3L1.7 5.4" stroke="#138A24" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M14.7 1.1L8.2 8.3L6.9 7" stroke="#00A87E" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const BOX_ICON_SVG =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>';

  const SUPPORT_ICON_SVG =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>';

  const PAY_ICON_SVG =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>';

  const PHONE_ICON_SVG =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z"/></svg>';

  const TRUCK_ICON_SVG =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0B5A24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1" y="3" width="15" height="13" rx="2"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>';

  const WAVE_ICON_SVG =
    '<svg width="16" height="14" viewBox="0 0 20 14" fill="none" aria-hidden="true"><rect x="1" y="5" width="2.2" height="4" rx="1.1" fill="#138A24"/><rect x="5" y="2" width="2.2" height="10" rx="1.1" fill="#00A87E"/><rect x="9" y="0.5" width="2.2" height="13" rx="1.1" fill="#6CE000"/><rect x="13" y="3" width="2.2" height="8" rx="1.1" fill="#00A87E"/><rect x="17" y="5" width="2.2" height="4" rx="1.1" fill="#138A24"/></svg>';

  function getActionIcon(label) {
    const low = String(label || '').toLowerCase();
    if (low.includes('upi') || low.includes('pay')) return PAY_ICON_SVG;
    if (low.includes('voice') || low.includes('call')) return PHONE_ICON_SVG;
    if (low.includes('support')) return SUPPORT_ICON_SVG;
    return BOX_ICON_SVG;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatINR(num) {
    return '₹' + Number(num || 0).toLocaleString('en-IN');
  }

  function nowTimeLabel() {
    const d = new Date();
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function initLiveDashboard() {
    const root = document.getElementById('waLiveDashboard');
    if (!root) return;

    /* ------------------------------------------------------------------
       Shared Centralized Workspace State (Synced Across All 5 Modules)
       ------------------------------------------------------------------ */
    const state = {
      activeView: 'inbox',
      activeThreadId: 'aarav',
      searchQuery: '',
      crmFilter: 'All',
      showAddLeadForm: false,
      threads: {
        aarav: {
          id: 'aarav',
          initials: 'AM',
          name: 'Aarav Mehta',
          city: 'Mumbai, India',
          lang: 'Hinglish',
          timeAgo: '2m ago',
          preview: 'Hi, can you share the tracking & UPI link?',
          agent: 'Maya Kapoor',
          stage: 'Qualified',
          stageLocked: false,
          leadValueNum: 12400,
          aiMode: true,
          dripOn: true,
          orderId: '#WI-4820',
          orderStatusOverride: null,
          orderItems: ['Premium Smart Watch (x1)', 'Leather Strap (x1)'],
          notes: ['Requested instant UPI link during AI voice call.'],
          customMessages: [],
          steps: [
            {
              label: '1. Incoming WhatsApp message received',
              stage: 'New Inquiry',
              orderStatus: 'Confirmed',
              type: 'customer',
              text: 'Hi, can you share the tracking & UPI payment link for my order?',
              time: '10:24 AM'
            },
            {
              label: '2. AI order & UPI card dispatched',
              stage: 'Qualified',
              orderStatus: 'Dispatched',
              type: 'rich-template',
              greeting: 'Hello Aarav!',
              badge: 'Order #WI-4820',
              body: 'Your package has been dispatched via Express Delivery and is on the way! You can also complete UPI payment below.',
              courier: 'BlueDart Express',
              eta: 'Today, 3:30 PM',
              upiTitle: 'UPI Payment Link · ₹12,400',
              upiStatus: 'Ready to Pay',
              primaryBtn: 'Track Order',
              secondaryBtn: 'Pay ₹12,400 via UPI',
              time: '10:24 AM'
            },
            {
              label: '3. Customer tapped Track Order',
              stage: 'Qualified',
              orderStatus: 'In Transit',
              type: 'action-reply',
              text: 'Track Order',
              time: '10:24 AM'
            },
            {
              label: '4. Instant auto-reply delivered',
              stage: 'High Intent',
              orderStatus: '2 Stops Away',
              type: 'auto-reply',
              trackingLead: 'BlueDart Express:',
              trackingText: 'Courier Ramesh is 2 stops away · Live ETA 3:30 PM.',
              voiceDuration: '01:42',
              voiceNote: 'AI Voice Call Summary: Address confirmed & UPI link requested.',
              time: '10:25 AM'
            }
          ]
        },
        priya: {
          id: 'priya',
          initials: 'PP',
          name: 'Priya Patel',
          city: 'Ahmedabad, India',
          lang: 'Gujarati',
          timeAgo: '12m ago',
          preview: 'મારા ઓર્ડર #WI-4821 ની ડિલિવરી...',
          agent: 'Riya Shah',
          stage: 'Qualified',
          stageLocked: false,
          leadValueNum: 8900,
          aiMode: true,
          dripOn: true,
          orderId: '#WI-4821',
          orderStatusOverride: null,
          orderItems: ['Silk Festive Kurta Set (x1)', 'Express Gift Wrap (x1)'],
          notes: ['Prefers Gujarati replies & morning delivery slot.'],
          customMessages: [],
          steps: [
            {
              label: '1. Gujarati inquiry received on WhatsApp',
              stage: 'New Inquiry',
              orderStatus: 'Processing',
              type: 'customer',
              text: 'નમસ્તે, મારા ઓર્ડર #WI-4821 ની ડિલિવરી ક્યારે થશે?',
              time: '10:12 AM'
            },
            {
              label: '2. Multilingual AI replied in Gujarati',
              stage: 'Qualified',
              orderStatus: 'Shipped',
              type: 'rich-template',
              greeting: 'નમસ્તે પ્રિયા!',
              badge: 'Order #WI-4821',
              body: 'તમારો ઓર્ડર મોકલી દેવામાં આવ્યો છે. લાઇવ ટ્રેકિંગ અથવા AI વૉઇસ કૉલ માટે નીચે ક્લિક કરો.',
              courier: 'Delhivery Air',
              eta: 'Tomorrow, 11:00 AM',
              upiTitle: 'Prepaid via UPI · ₹8,900',
              upiStatus: 'Paid',
              primaryBtn: 'Track Order',
              secondaryBtn: 'Request Voice Call',
              time: '10:12 AM'
            },
            {
              label: '3. Customer tapped Track Order',
              stage: 'Qualified',
              orderStatus: 'In Transit',
              type: 'action-reply',
              text: 'Track Order',
              time: '10:13 AM'
            },
            {
              label: '4. Instant auto-reply delivered',
              stage: 'Converted',
              orderStatus: 'On Schedule',
              type: 'auto-reply',
              trackingLead: 'Delhivery Air:',
              trackingText: 'Arrived at Ahmedabad Hub · Scheduled tomorrow 11:00 AM.',
              voiceDuration: '01:18',
              voiceNote: 'AI Voice Summary: Confirmed delivery slot in Gujarati.',
              time: '10:13 AM'
            }
          ]
        },
        rohan: {
          id: 'rohan',
          initials: 'RS',
          name: 'Rohan Sharma',
          city: 'New Delhi, India',
          lang: 'Hindi',
          timeAgo: '45m ago',
          preview: 'डिलीवरी एड्रेस अपडेट करना है।',
          agent: 'Dev Verma',
          stage: 'High Intent',
          stageLocked: false,
          leadValueNum: 18500,
          aiMode: true,
          dripOn: true,
          orderId: '#WI-4819',
          orderStatusOverride: null,
          orderItems: ['Ergonomic Office Chair (x1)'],
          notes: ['Updated Connaught Place landmark verified in Hindi.'],
          customMessages: [],
          steps: [
            {
              label: '1. Hindi message received on WhatsApp',
              stage: 'New Inquiry',
              orderStatus: 'Confirmed',
              type: 'customer',
              text: 'नमस्ते, मुझे अपने ऑर्डर का डिलीवरी एड्रेस अपडेट करना है।',
              time: '09:40 AM'
            },
            {
              label: '2. AI Assistant updated order instantly',
              stage: 'Qualified',
              orderStatus: 'Address Updated',
              type: 'rich-template',
              greeting: 'नमस्ते रोहन!',
              badge: 'Order #WI-4819',
              body: 'आपका नया दिल्ली ऑफिस पता सफलतापूर्वक अपडेट हो गया है और कूरियर पार्टनर को भेज दिया गया है।',
              courier: 'BlueDart Surface',
              eta: 'Today, 5:45 PM',
              upiTitle: 'UPI Balance · ₹18,500',
              upiStatus: 'Confirmed',
              primaryBtn: 'Track Order',
              secondaryBtn: 'Contact Support',
              time: '09:40 AM'
            },
            {
              label: '3. Customer tapped Track Order',
              stage: 'Qualified',
              orderStatus: 'Out for Delivery',
              type: 'action-reply',
              text: 'Track Order',
              time: '09:41 AM'
            },
            {
              label: '4. Instant auto-reply delivered',
              stage: 'High Intent',
              orderStatus: 'Out for Delivery',
              type: 'auto-reply',
              trackingLead: 'BlueDart Surface:',
              trackingText: 'Dispatched to Connaught Place hub · ETA 5:45 PM today.',
              voiceDuration: '02:05',
              voiceNote: 'AI Voice Summary: Landmark verified in Hindi.',
              time: '09:41 AM'
            }
          ]
        },
        ananya: {
          id: 'ananya',
          initials: 'AV',
          name: 'Ananya Verma',
          city: 'Bengaluru, India',
          lang: 'English',
          timeAgo: '1h ago',
          preview: 'Received the catalog! Can I order 2...',
          agent: 'Maya Kapoor',
          stage: 'Won',
          stageLocked: false,
          leadValueNum: 6200,
          aiMode: true,
          dripOn: true,
          orderId: '#WI-4824',
          orderStatusOverride: null,
          orderItems: ['Organic Skincare Bundle (x2)'],
          notes: ['Converted via WhatsApp catalog + instant UPI link.'],
          customMessages: [],
          steps: [
            {
              label: '1. Incoming product catalog reply',
              stage: 'Warm Lead',
              orderStatus: 'Cart Ready',
              type: 'customer',
              text: 'Received the catalog! Can I order 2 Organic Skincare Bundles?',
              time: '09:15 AM'
            },
            {
              label: '2. AI generated order & UPI checkout',
              stage: 'Qualified',
              orderStatus: 'Awaiting UPI',
              type: 'rich-template',
              greeting: 'Hello Ananya!',
              badge: 'Order #WI-4824',
              body: '2x Organic Skincare Bundles are reserved for you with free Express Delivery.',
              courier: 'XpressBees Express',
              eta: 'Today, 6:00 PM',
              upiTitle: 'UPI Payment Link · ₹6,200',
              upiStatus: 'Instant Checkout',
              primaryBtn: 'Pay ₹6,200 via UPI',
              secondaryBtn: 'Contact Support',
              time: '09:15 AM'
            },
            {
              label: '3. Customer completed quick action',
              stage: 'Converted',
              orderStatus: 'Paid',
              type: 'action-reply',
              text: 'Pay ₹6,200 via UPI',
              time: '09:16 AM'
            },
            {
              label: '4. Instant confirmation auto-reply delivered',
              stage: 'Won',
              orderStatus: 'Paid · Confirmed',
              type: 'auto-reply',
              trackingLead: 'Payment Received:',
              trackingText: '₹6,200 confirmed via UPI. Dispatching from Bengaluru today!',
              voiceDuration: '00:54',
              voiceNote: 'AI Assistant tagged order in Shopify & started post-purchase drip.',
              time: '09:16 AM'
            }
          ]
        }
      },
      chatbot: {
        languages: { Hindi: true, Hinglish: true, Gujarati: true, English: true },
        activeLang: 'Hinglish',
        tone: 'Warm & Friendly',
        kb: [
          { id: 'catalog', name: 'Product Catalog & Pricing', meta: '148 SKUs · Synced', enabled: true },
          { id: 'shipping', name: 'Shipping, Returns & COD Rules', meta: '18 policies · Active', enabled: true },
          { id: 'upi', name: 'Instant UPI & Shopify Checkout', meta: 'Verified · Live', enabled: true }
        ],
        customFaqs: [
          { q: 'Do you offer Cash on Delivery?', a: 'Yes! Cash on Delivery is available across India, or pay via instant UPI link for priority express dispatch.' }
        ],
        messages: [
          { side: 'in', text: 'Namaste! I am your trained WA IGNITE AI assistant. Ask me anything about pricing, UPI checkout, Hindi/Gujarati support, or add your own custom FAQ on the left to test it live.', source: 'Knowledge Base' }
        ]
      },
      campaigns: {
        totalSent: 14820,
        deliveredPct: 98.4,
        readPct: 84.2,
        upiConversions: 618,
        sending: false,
        progress: 0,
        templates: {
          festive: {
            label: 'Festive Offer + UPI Link',
            body: 'Hi {{name}}! Exclusive 15% festive savings on your favorite collection. Tap below to order instantly via UPI with free express shipping!'
          },
          cart: {
            label: 'Abandoned Cart Recovery',
            body: 'Hey {{name}}, you left items waiting in your cart! Complete your order in 1 tap with our verified UPI link and get same-day dispatch.'
          },
          catalog: {
            label: 'New Catalog Drop',
            body: 'Hello {{name}}! Our latest collection is live on WhatsApp. Reply "CATALOG" to browse products or speak with our AI assistant anytime.'
          }
        },
        selectedTemplate: 'festive',
        list: [
          { name: 'Festive VIP Broadcast', audience: 'VIP Repeat Buyers (640)', sent: 640, read: '89%', conversions: '54 UPI Orders', status: 'Delivered' },
          { name: 'Abandoned Cart 2h Drip', audience: 'Abandoned Carts (312)', sent: 312, read: '86%', conversions: '41 Recovered', status: 'Active Drip' },
          { name: 'Click-to-WhatsApp Ad Leads', audience: 'Meta Ad Leads (495)', sent: 495, read: '81%', conversions: '38 Qualified', status: 'Delivered' }
        ]
      },
      voice: {
        selectedContactId: 'aarav',
        selectedLang: 'Hinglish',
        inCall: false,
        seconds: 0,
        transcript: [],
        logs: [
          {
            contactId: 'aarav',
            contact: 'Aarav Mehta',
            lang: 'Hinglish',
            duration: '01:42',
            intent: 'High Intent · UPI Link Sent',
            summary: 'Confirmed Mumbai shipping address and dispatched ₹12,400 UPI payment link to WhatsApp.'
          },
          {
            contactId: 'priya',
            contact: 'Priya Patel',
            lang: 'Gujarati',
            duration: '01:18',
            intent: 'Delivery Confirmed',
            summary: 'Answered size exchange policy in Gujarati and locked tomorrow 11 AM Ahmedabad delivery slot.'
          },
          {
            contactId: 'rohan',
            contact: 'Rohan Sharma',
            lang: 'Hindi',
            duration: '02:05',
            intent: 'Address Updated',
            summary: 'Verified Connaught Place landmark in Hindi and updated courier instructions automatically.'
          }
        ]
      }
    };

    /* ------------------------------------------------------------------
       DOM References
       ------------------------------------------------------------------ */
    const urlPill = root.querySelector('[data-wad-url]');
    const toastEl = root.querySelector('[data-wad-toast]');
    const tabBtns = Array.from(root.querySelectorAll('[data-wad-view]'));
    const panels = Array.from(root.querySelectorAll('[data-wad-panel]'));

    // Shared Inbox refs
    const inboxCountEl = root.querySelector('[data-wad-inbox-count]');
    const threadListEl = root.querySelector('[data-wad-thread-list]');
    const mobileThreadsEl = root.querySelector('[data-wad-mobile-threads]');
    const searchInput = root.querySelector('[data-wad-search]');
    const chatAvatar = root.querySelector('[data-wad-avatar]');
    const chatName = root.querySelector('[data-wad-name]');
    const chatSub = root.querySelector('[data-wad-sub]');
    const modeToggleBtn = root.querySelector('[data-wad-mode-toggle]');
    const statusTextEl = root.querySelector('[data-wad-status-text]');
    const dotEls = Array.from(root.querySelectorAll('[data-wad-dot]'));
    const playPauseBtn = root.querySelector('[data-wad-toggle-play]');
    const chatStream = root.querySelector('[data-wad-chat-stream]');
    const promptBtns = Array.from(root.querySelectorAll('[data-wad-suggest]'));
    const composerForm = root.querySelector('[data-wad-composer]');
    const composerInput = root.querySelector('[data-wad-input]');
    const crmName = root.querySelector('[data-wad-crm-name]');
    const stageSelect = root.querySelector('[data-wad-stage-select]');
    const agentSelect = root.querySelector('[data-wad-agent-select]');
    const crmValue = root.querySelector('[data-wad-crm-value]');
    const dripToggle = root.querySelector('[data-wad-drip-toggle]');
    const dripCaption = root.querySelector('[data-wad-drip-caption]');
    const orderIdEl = root.querySelector('[data-wad-order-id]');
    const orderStatusEl = root.querySelector('[data-wad-order-status]');
    const orderItemsEl = root.querySelector('[data-wad-order-items]');
    const notesListEl = root.querySelector('[data-wad-notes-list]');
    const noteForm = root.querySelector('[data-wad-note-form]');
    const noteInput = root.querySelector('[data-wad-note-input]');

    // Other 4 module mounts
    const chatbotMount = root.querySelector('[data-wad-chatbot-mount]');
    const campaignsMount = root.querySelector('[data-wad-campaigns-mount]');
    const voiceMount = root.querySelector('[data-wad-voice-mount]');
    const crmMount = root.querySelector('[data-wad-crm-mount]');

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let currentStep = reducedMotion ? 3 : 0;
    let isPlaying = !reducedMotion;
    let loopTimerId = null;
    let typingTimerId = null;
    let toastTimerId = null;
    let voiceTickId = null;
    let voiceScriptTimers = [];

    function showToast(msg) {
      if (!toastEl) return;
      toastEl.textContent = msg;
      toastEl.classList.add('is-visible');
      clearTimeout(toastTimerId);
      toastTimerId = setTimeout(() => {
        toastEl.classList.remove('is-visible');
      }, 2600);
    }

    function clearLoopTimers() {
      if (loopTimerId) { clearTimeout(loopTimerId); loopTimerId = null; }
      if (typingTimerId) { clearTimeout(typingTimerId); typingTimerId = null; }
    }

    function stopVoiceSimulation() {
      if (voiceTickId) { clearInterval(voiceTickId); voiceTickId = null; }
      voiceScriptTimers.forEach((t) => clearTimeout(t));
      voiceScriptTimers = [];
    }

    /* ------------------------------------------------------------------
       Smart Multilingual AI Response Engine
       ------------------------------------------------------------------ */
    function generateSmartReply(inputText, thread, overrideLang) {
      const lower = String(inputText || '').toLowerCase();
      const lang = overrideLang || (thread && thread.lang) || 'Hinglish';

      // 1. Check custom FAQs added by visitor in AI Chatbot tab first!
      for (const faq of state.chatbot.customFaqs) {
        const keywords = faq.q.toLowerCase().split(/\W+/).filter((w) => w.length >= 3);
        if (keywords.length && keywords.some((kw) => lower.includes(kw))) {
          return { text: faq.a, source: 'Custom FAQ' };
        }
      }

      // 2. Language-specific triggers
      if (lower.includes('gujarati') || /[\u0A80-\u0AFF]/.test(inputText)) {
        return {
          text: 'નમસ્તે! WA IGNITE તમારી દરેક WhatsApp પૂછપરછનો ગુજરાતીમાં તરત જવાબ આપે છે — ઓર્ડર ટ્રેકિંગ, UPI લિંક અને ટીમ હેન્ડઓફ સાથે.',
          source: 'Gujarati AI'
        };
      }
      if (lower.includes('hindi') || /[\u0900-\u097F]/.test(inputText)) {
        return {
          text: 'नमस्ते! WA IGNITE AI आपके ग्राहकों से हिंदी और हिंग्लिश में 24/7 बात करता है — ऑर्डर अपडेट, UPI पेमेंट लिंक और AI वॉइस कॉल के साथ।',
          source: 'Hindi AI'
        };
      }

      // 3. Domain intents
      if (lower.includes('upi') || lower.includes('pay') || lower.includes('link')) {
        const val = thread ? formatINR(thread.leadValueNum) : '₹12,400';
        const oid = thread ? thread.orderId : '#WI-4820';
        return {
          text: `Verified UPI payment link generated for ${oid} (${val}). As soon as payment completes, Shopify order status and CRM stage update automatically.`,
          source: 'UPI Integration'
        };
      }
      if (lower.includes('price') || lower.includes('plan') || lower.includes('cost')) {
        return {
          text: 'WA IGNITE plans start at ₹2,499/mo (Starter), ₹5,999/mo (Growth — Recommended, with instant Meta Cloud activation), and ₹14,999/mo (Enterprise, with custom high-throughput billing). Click "Book a Free Demo" to get started!',
          source: 'Pricing & Plans'
        };
      }
      if (lower.includes('track') || lower.includes('delivery') || lower.includes('order') || lower.includes('ship')) {
        const oid = thread ? thread.orderId : '#WI-4820';
        return {
          text: `Live update for ${oid}: Your shipment is in transit via Express Delivery. Tap "Track Order" or ask for a live AI Voice Call update anytime.`,
          source: 'Shopify Sync'
        };
      }
      if (lower.includes('voice') || lower.includes('call')) {
        return {
          text: 'AI Voice Calling is ready! Switch to the "Voice AI" tab above to launch a live multilingual AI call with real-time transcript and CRM summary.',
          source: 'Voice AI'
        };
      }
      if (lower.includes('cod') || lower.includes('cash') || lower.includes('return') || lower.includes('refund')) {
        return {
          text: 'Cash on Delivery and 7-day easy exchanges are supported. Prepaid UPI orders receive priority express dispatch automatically.',
          source: 'Shipping Policy'
        };
      }
      if (lang === 'Gujarati') {
        return {
          text: 'આભાર! WA IGNITE AI એ તમારો સંદેશ સમજી લીધો છે અને CRM લીડ અપડેટ કરી દીધો છે. અમારી ટીમ તરત જ મદદ માટે ઉપલબ્ધ છે.',
          source: 'Gujarati AI'
        };
      }
      if (lang === 'Hindi') {
        return {
          text: 'धन्यवाद! WA IGNITE AI ने आपका संदेश पढ़ लिया है और CRM में अपडेट कर दिया है। हमारी टीम और AI असिस्टेंट 24/7 आपकी सहायता के लिए तैयार हैं।',
          source: 'Hindi AI'
        };
      }
      return {
        text: `Got it! WA IGNITE AI processed "${inputText.slice(0, 48)}", synced CRM context for ${thread ? thread.name : 'this customer'}, and kept your team inbox updated.`,
        source: 'AI Assistant'
      };
    }

    /* ------------------------------------------------------------------
       1. View Switcher (All 5 Real Tabs)
       ------------------------------------------------------------------ */
    const URL_MAP = {
      inbox: 'app.waignite.com/inbox',
      chatbot: 'app.waignite.com/ai-chatbot',
      campaigns: 'app.waignite.com/campaigns',
      voice: 'app.waignite.com/voice-ai',
      crm: 'app.waignite.com/crm-leads'
    };

    function switchView(viewId) {
      if (!URL_MAP[viewId]) return;
      state.activeView = viewId;
      if (urlPill) urlPill.textContent = URL_MAP[viewId];

      tabBtns.forEach((btn) => {
        const active = btn.getAttribute('data-wad-view') === viewId;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });

      panels.forEach((panel) => {
        const active = panel.getAttribute('data-wad-panel') === viewId;
        panel.hidden = !active;
        panel.classList.toggle('is-active', active);
      });

      if (viewId === 'inbox') {
        renderInboxAll(false);
        if (isPlaying) scheduleNextStep();
      } else {
        clearLoopTimers();
        if (viewId === 'chatbot') renderChatbotModule();
        if (viewId === 'campaigns') renderCampaignsModule();
        if (viewId === 'voice') renderVoiceModule();
        if (viewId === 'crm') renderCrmModule();
      }
    }

    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        switchView(btn.getAttribute('data-wad-view'));
      });
    });

    /* ------------------------------------------------------------------
       2. Shared Inbox Rendering & Live Interactions
       ------------------------------------------------------------------ */
    function renderThreadSidebar() {
      const q = state.searchQuery.trim().toLowerCase();
      const allThreads = Object.values(state.threads);
      const filtered = allThreads.filter((t) => {
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.lang.toLowerCase().includes(q) ||
          t.preview.toLowerCase().includes(q) ||
          t.orderId.toLowerCase().includes(q) ||
          t.stage.toLowerCase().includes(q)
        );
      });

      if (inboxCountEl) {
        inboxCountEl.textContent = q ? `(${filtered.length}/${allThreads.length})` : `(${allThreads.length})`;
      }

      if (threadListEl) {
        if (!filtered.length) {
          threadListEl.innerHTML = `
            <div class="wad-empty-search">
              No chats match "${escapeHtml(state.searchQuery)}".
              <div><button type="button" class="wad-empty-reset" data-wad-clear-search="">Clear Search</button></div>
            </div>
          `;
        } else {
          threadListEl.innerHTML = filtered
            .map((t) => {
              const active = t.id === state.activeThreadId;
              const modeTag = t.aiMode
                ? ''
                : '<span class="wad-tag-human">Human Mode</span>';
              return `
                <button type="button" class="wad-thread-btn${active ? ' is-active' : ''}" role="option"
                  aria-selected="${active}" data-wad-thread="${escapeHtml(t.id)}">
                  <span class="wad-thread-avatar">${escapeHtml(t.initials)}</span>
                  <span class="wad-thread-info">
                    <span class="wad-thread-top">
                      <span class="wad-thread-name">${escapeHtml(t.name)}</span>
                      <span class="wad-thread-time">${escapeHtml(t.timeAgo)}</span>
                    </span>
                    <span class="wad-thread-preview">${escapeHtml(t.preview)}</span>
                    <span class="wad-thread-tags">
                      <span class="wad-tag-lang">${escapeHtml(t.lang)}</span>
                      ${modeTag}
                    </span>
                  </span>
                </button>
              `;
            })
            .join('');
        }
      }

      if (mobileThreadsEl) {
        mobileThreadsEl.innerHTML = allThreads
          .map((t) => {
            const active = t.id === state.activeThreadId;
            return `<button type="button" class="wad-mobile-chip${active ? ' is-active' : ''}" data-wad-thread="${escapeHtml(t.id)}">${escapeHtml(t.name.split(' ')[0])} · ${escapeHtml(t.lang)}</button>`;
          })
          .join('');
      }
    }

    function renderStepMarkup(step, activeStepIndex, thread) {
      if (step.type === 'customer') {
        return `
          <div class="wad-msg wad-msg-in wad-anim-in">
            <div class="wad-bubble wad-bubble-in">
              <div class="wad-bubble-text">${escapeHtml(step.text)}</div>
              <div class="wad-meta">${escapeHtml(step.time)}</div>
            </div>
          </div>
        `;
      }

      if (step.type === 'rich-template') {
        const primaryPulse = activeStepIndex >= 2 ? ' is-triggered' : '';
        const upiStatus = thread.orderStatusOverride === 'Paid · UPI Verified' ? 'Paid ✓' : step.upiStatus;
        return `
          <div class="wad-msg wad-msg-in wad-anim-in">
            <div class="wad-rich-card">
              <div class="wad-rich-head">
                <strong class="wad-rich-greeting">${escapeHtml(step.greeting)}</strong>
                <span class="wad-order-pill">${escapeHtml(step.badge)}</span>
              </div>
              <p class="wad-rich-body">${escapeHtml(step.body)}</p>
              <div class="wad-courier-row">
                <span class="wad-courier-left">${TRUCK_ICON_SVG}<span>${escapeHtml(step.courier)}</span></span>
                <span class="wad-courier-eta">${escapeHtml(step.eta)}</span>
              </div>
              <div class="wad-upi-mini">
                <span>${escapeHtml(step.upiTitle)}</span>
                <span class="wad-upi-pill">${escapeHtml(upiStatus)}</span>
              </div>
              <div class="wad-meta wad-meta-right">${escapeHtml(step.time)} ${DOUBLE_TICK_SVG}</div>
              <div class="wad-quick-actions">
                <button type="button" class="wad-quick-btn is-primary${primaryPulse}" data-wad-quick="${escapeHtml(step.primaryBtn)}">
                  ${getActionIcon(step.primaryBtn)}<span>${escapeHtml(step.primaryBtn)}</span>
                </button>
                <button type="button" class="wad-quick-btn" data-wad-quick="${escapeHtml(step.secondaryBtn)}">
                  ${getActionIcon(step.secondaryBtn)}<span>${escapeHtml(step.secondaryBtn)}</span>
                </button>
              </div>
            </div>
          </div>
        `;
      }

      if (step.type === 'action-reply') {
        return `
          <div class="wad-msg wad-msg-out wad-anim-in">
            <div class="wad-bubble wad-bubble-out">
              <div class="wad-bubble-out-row">${getActionIcon(step.text)}<span>${escapeHtml(step.text)}</span></div>
              <div class="wad-meta wad-meta-right">${escapeHtml(step.time)} ${DOUBLE_TICK_SVG}</div>
            </div>
          </div>
        `;
      }

      if (step.type === 'auto-reply') {
        return `
          <div class="wad-msg wad-msg-in wad-anim-in">
            <div class="wad-auto-card">
              <div class="wad-auto-row">
                ${TRUCK_ICON_SVG}
                <div><strong>${escapeHtml(step.trackingLead)}</strong> ${escapeHtml(step.trackingText)}</div>
              </div>
              <div class="wad-voice-mini">
                <div class="wad-voice-top">
                  <span class="wad-voice-badge">${WAVE_ICON_SVG} <strong>AI Voice Call Summary</strong></span>
                  <span class="wad-voice-time">${escapeHtml(step.voiceDuration)}</span>
                </div>
                <p class="wad-voice-note">${escapeHtml(step.voiceNote)}</p>
              </div>
              <div class="wad-meta wad-meta-right">${escapeHtml(step.time)} ${DOUBLE_TICK_SVG}</div>
            </div>
          </div>
        `;
      }
      return '';
    }

    function renderInboxAll(showTyping) {
      const thread = state.threads[state.activeThreadId];
      if (!thread) return;

      const stepObj = thread.steps[Math.min(currentStep, thread.steps.length - 1)] || thread.steps[0];
      const activeStage = thread.stageLocked ? thread.stage : stepObj.stage;
      const activeOrderStatus = thread.orderStatusOverride || stepObj.orderStatus;

      renderThreadSidebar();

      // Header
      if (chatAvatar) chatAvatar.textContent = thread.initials;
      if (chatName) chatName.textContent = thread.name;
      if (chatSub) {
        chatSub.textContent = thread.aiMode ? thread.city : `Agent: ${thread.agent} · ${thread.city}`;
      }
      if (modeToggleBtn) {
        modeToggleBtn.classList.toggle('is-ai', thread.aiMode);
        modeToggleBtn.setAttribute('aria-pressed', String(thread.aiMode));
        modeToggleBtn.textContent = thread.aiMode ? 'AI Mode: ON' : 'Human Takeover';
      }

      // CRM Right Sidebar
      if (crmName) crmName.textContent = thread.name;
      if (stageSelect) stageSelect.value = activeStage;
      if (agentSelect) agentSelect.value = thread.agent;
      if (crmValue) crmValue.textContent = formatINR(thread.leadValueNum);
      if (dripToggle) {
        dripToggle.setAttribute('aria-checked', String(thread.dripOn));
        dripToggle.classList.toggle('is-on', thread.dripOn);
      }
      if (dripCaption) {
        dripCaption.textContent = thread.dripOn ? 'Post-call follow-up active' : 'Drip sequence paused';
      }
      if (orderIdEl) orderIdEl.textContent = thread.orderId;
      if (orderStatusEl) orderStatusEl.textContent = activeOrderStatus;
      if (orderItemsEl) {
        orderItemsEl.innerHTML = thread.orderItems.map((i) => `<div>${escapeHtml(i)}</div>`).join('');
      }
      if (notesListEl) {
        notesListEl.innerHTML = thread.notes.length
          ? thread.notes.map((n) => `<div class="wad-note-item">${escapeHtml(n)}</div>`).join('')
          : '<div class="wad-kb-meta">No internal notes yet.</div>';
      }

      // Live status bar
      if (statusTextEl) statusTextEl.textContent = stepObj.label;
      dotEls.forEach((dot, idx) => {
        dot.classList.toggle('is-active', idx <= currentStep);
        dot.classList.toggle('is-current', idx === currentStep);
        dot.setAttribute('aria-pressed', String(idx === currentStep));
      });

      // Message Stream
      let html = `
        <div class="wad-e2e-pill">
          <span aria-hidden="true">🔒</span> Messages end-to-end protected with Official WhatsApp Business
        </div>
      `;

      const maxIdx = Math.min(currentStep, thread.steps.length - 1);
      for (let i = 0; i <= maxIdx; i += 1) {
        html += renderStepMarkup(thread.steps[i], maxIdx, thread);
      }

      for (const msg of thread.customMessages) {
        if (msg.side === 'out') {
          html += `
            <div class="wad-msg wad-msg-out wad-anim-in">
              <div class="wad-bubble wad-bubble-out">
                <div class="wad-bubble-text">${escapeHtml(msg.text)}</div>
                <div class="wad-meta wad-meta-right">${escapeHtml(msg.time || 'Just now')} ${DOUBLE_TICK_SVG}</div>
              </div>
            </div>
          `;
        } else if (msg.side === 'voice-summary') {
          html += `
            <div class="wad-msg wad-msg-in wad-anim-in">
              <div class="wad-auto-card">
                <div class="wad-voice-mini" style="margin-top:0;">
                  <div class="wad-voice-top">
                    <span class="wad-voice-badge">${WAVE_ICON_SVG} <strong>Live AI Voice Call Logged</strong></span>
                    <span class="wad-voice-time">${escapeHtml(msg.duration || '00:25')}</span>
                  </div>
                  <p class="wad-voice-note">${escapeHtml(msg.text)}</p>
                </div>
                <div class="wad-meta wad-meta-right">${escapeHtml(msg.time || 'Just now')} ${DOUBLE_TICK_SVG}</div>
              </div>
            </div>
          `;
        } else {
          html += `
            <div class="wad-msg wad-msg-in wad-anim-in">
              <div class="wad-auto-card">
                <div class="wad-auto-row">
                  <span class="wad-ai-chip">${escapeHtml(msg.badge || 'AI Auto-Reply')}</span>
                  <div>${escapeHtml(msg.text)}</div>
                </div>
                <div class="wad-meta wad-meta-right">${escapeHtml(msg.meta || 'Just now')} ${DOUBLE_TICK_SVG}</div>
              </div>
            </div>
          `;
        }
      }

      if (showTyping) {
        html += `
          <div class="wad-msg wad-msg-in wad-anim-in">
            <div class="wad-typing-pill" aria-label="AI Assistant typing">
              <span></span><span></span><span></span>
            </div>
          </div>
        `;
      }

      if (chatStream) {
        chatStream.innerHTML = html;
        chatStream.scrollTop = chatStream.scrollHeight;
      }
    }

    function scheduleNextStep() {
      clearLoopTimers();
      if (!isPlaying || state.activeView !== 'inbox') return;

      const thread = state.threads[state.activeThreadId];
      if (!thread || thread.steps.length <= 1) return;

      const nextStep = (currentStep + 1) % thread.steps.length;
      const delayMs = currentStep === thread.steps.length - 1 ? 4200 : 2600;

      loopTimerId = setTimeout(() => {
        if (nextStep === 1 || nextStep === 3) {
          renderInboxAll(true);
          typingTimerId = setTimeout(() => {
            currentStep = nextStep;
            renderInboxAll(false);
            scheduleNextStep();
          }, 560);
        } else {
          currentStep = nextStep;
          renderInboxAll(false);
          scheduleNextStep();
        }
      }, delayMs);
    }

    function updatePlayPauseUI() {
      if (!playPauseBtn) return;
      playPauseBtn.textContent = isPlaying ? 'Pause' : 'Play';
      playPauseBtn.setAttribute('aria-pressed', String(isPlaying));
    }

    function sendUserMessageToInbox(text) {
      const thread = state.threads[state.activeThreadId];
      if (!thread || !text) return;

      clearLoopTimers();
      isPlaying = false;
      updatePlayPauseUI();

      const stamp = nowTimeLabel();
      thread.customMessages.push({ side: 'out', text, time: stamp });
      thread.preview = text;
      thread.timeAgo = 'Just now';

      if (!thread.aiMode) {
        // Human Agent takeover mode: message sends cleanly as Maya / assigned agent
        thread.customMessages.push({
          side: 'in',
          badge: `Agent · ${thread.agent}`,
          meta: stamp,
          text: `Sent directly from Shared Inbox by ${thread.agent} (AI paused for this thread).`
        });
        renderInboxAll(false);
        showToast(`Human reply sent as ${thread.agent}`);
        return;
      }

      renderInboxAll(true);
      typingTimerId = setTimeout(() => {
        const res = generateSmartReply(text, thread);
        thread.customMessages.push({
          side: 'in',
          badge: res.source,
          meta: nowTimeLabel(),
          text: res.text
        });
        if (text.toLowerCase().includes('upi') || text.toLowerCase().includes('pay')) {
          thread.stage = 'High Intent';
          thread.stageLocked = true;
        }
        renderInboxAll(false);
      }, 420);
    }

    // Delegated thread clicks & clear search
    function handleThreadClick(event) {
      const clearBtn = event.target.closest('[data-wad-clear-search]');
      if (clearBtn) {
        state.searchQuery = '';
        if (searchInput) searchInput.value = '';
        renderThreadSidebar();
        return;
      }
      const btn = event.target.closest('[data-wad-thread]');
      if (!btn) return;
      const id = btn.getAttribute('data-wad-thread');
      if (!id || !state.threads[id]) return;
      state.activeThreadId = id;
      currentStep = Math.min(1, state.threads[id].steps.length - 1);
      renderInboxAll(false);
      if (isPlaying) scheduleNextStep();
    }

    if (threadListEl) threadListEl.addEventListener('click', handleThreadClick);
    if (mobileThreadsEl) mobileThreadsEl.addEventListener('click', handleThreadClick);

    // Search input
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        state.searchQuery = searchInput.value;
        renderThreadSidebar();
      });
    }

    // AI / Human Mode Toggle
    if (modeToggleBtn) {
      modeToggleBtn.addEventListener('click', () => {
        const thread = state.threads[state.activeThreadId];
        if (!thread) return;
        thread.aiMode = !thread.aiMode;
        renderInboxAll(false);
        showToast(thread.aiMode ? `AI Assistant resumed for ${thread.name}` : `Human Takeover active (${thread.agent})`);
      });
    }

    // Step dots & Play/Pause
    dotEls.forEach((dot, idx) => {
      dot.addEventListener('click', () => {
        clearLoopTimers();
        currentStep = idx;
        renderInboxAll(false);
        if (isPlaying) scheduleNextStep();
      });
    });

    if (playPauseBtn) {
      playPauseBtn.addEventListener('click', () => {
        isPlaying = !isPlaying;
        updatePlayPauseUI();
        if (isPlaying) scheduleNextStep();
        else clearLoopTimers();
      });
    }

    // Quick-reply actions inside chat bubbles (mutates live CRM + Order state!)
    if (chatStream) {
      chatStream.addEventListener('click', (event) => {
        const quickBtn = event.target.closest('[data-wad-quick]');
        if (!quickBtn) return;
        const label = quickBtn.getAttribute('data-wad-quick');
        const thread = state.threads[state.activeThreadId];
        if (!thread) return;

        clearLoopTimers();
        isPlaying = false;
        updatePlayPauseUI();

        if (label === 'Track Order') {
          currentStep = Math.min(3, thread.steps.length - 1);
          thread.orderStatusOverride = '2 Stops Away';
          renderInboxAll(false);
          showToast(`Live tracking dispatched for ${thread.orderId}`);
          return;
        }

        const stamp = nowTimeLabel();
        thread.customMessages.push({ side: 'out', text: label, time: stamp });
        renderInboxAll(true);

        typingTimerId = setTimeout(() => {
          const low = label.toLowerCase();
          if (low.includes('upi') || low.includes('pay')) {
            thread.stage = 'Won';
            thread.stageLocked = true;
            thread.orderStatusOverride = 'Paid · UPI Verified';
            thread.customMessages.push({
              side: 'in',
              badge: 'UPI Verified',
              meta: nowTimeLabel(),
              text: `Payment of ${formatINR(thread.leadValueNum)} confirmed via UPI! Order ${thread.orderId} marked Paid & CRM updated to Won.`
            });
            showToast(`${thread.orderId} marked Paid · Stage → Won`);
          } else if (low.includes('voice') || low.includes('call')) {
            thread.customMessages.push({
              side: 'in',
              badge: 'Voice AI',
              meta: nowTimeLabel(),
              text: `AI Voice Call queued in ${thread.lang} for ${thread.name}. Open the "Voice AI" tab above to watch the live call simulator!`
            });
            showToast(`AI Voice Call queued for ${thread.name}`);
          } else {
            thread.aiMode = false;
            thread.customMessages.push({
              side: 'in',
              badge: 'Shared Inbox',
              meta: nowTimeLabel(),
              text: `Conversation handed off to ${thread.agent} with full order & chat context attached.`
            });
            showToast(`Handed off to ${thread.agent}`);
          }
          renderInboxAll(false);
        }, 420);
      });
    }

    // 1-Tap Prompt Chips & Composer
    promptBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const msg = btn.getAttribute('data-wad-suggest');
        if (msg) sendUserMessageToInbox(msg);
      });
    });

    if (composerForm && composerInput) {
      composerForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const text = composerInput.value.trim();
        if (!text) return;
        composerInput.value = '';
        sendUserMessageToInbox(text);
      });
    }

    // Editable CRM Sidebar controls (synced with CRM Leads tab!)
    if (stageSelect) {
      stageSelect.addEventListener('change', () => {
        const thread = state.threads[state.activeThreadId];
        if (!thread) return;
        thread.stage = stageSelect.value;
        thread.stageLocked = true;
        showToast(`${thread.name} moved to ${thread.stage}`);
      });
    }

    if (agentSelect) {
      agentSelect.addEventListener('change', () => {
        const thread = state.threads[state.activeThreadId];
        if (!thread) return;
        thread.agent = agentSelect.value;
        renderInboxAll(false);
        showToast(`Assigned ${thread.name} to ${thread.agent}`);
      });
    }

    if (dripToggle) {
      dripToggle.addEventListener('click', () => {
        const thread = state.threads[state.activeThreadId];
        if (!thread) return;
        thread.dripOn = !thread.dripOn;
        renderInboxAll(false);
        showToast(thread.dripOn ? 'Drip sequence activated' : 'Drip sequence paused');
      });
    }

    if (noteForm && noteInput) {
      noteForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const note = noteInput.value.trim();
        const thread = state.threads[state.activeThreadId];
        if (!note || !thread) return;
        thread.notes.unshift(`${note} (${nowTimeLabel()})`);
        noteInput.value = '';
        renderInboxAll(false);
        showToast('Internal team note saved');
      });
    }

    /* ------------------------------------------------------------------
       3. VIEW 2: AI CHATBOT TRAINER & LIVE PLAYGROUND
       ------------------------------------------------------------------ */
    function renderChatbotModule() {
      if (!chatbotMount) return;
      const cb = state.chatbot;

      const langChips = Object.keys(cb.languages)
        .map((lang) => {
          const active = cb.activeLang === lang;
          return `<button type="button" class="wad-toggle-chip${active ? ' is-active' : ''}" data-cb-lang="${escapeHtml(lang)}">${escapeHtml(lang)}</button>`;
        })
        .join('');

      const toneChips = ['Warm & Friendly', 'Sales Focused', 'Concise']
        .map((tone) => {
          const active = cb.tone === tone;
          return `<button type="button" class="wad-toggle-chip${active ? ' is-active' : ''}" data-cb-tone="${escapeHtml(tone)}">${escapeHtml(tone)}</button>`;
        })
        .join('');

      const kbRows = cb.kb
        .map((item) => `
          <div class="wad-kb-item">
            <div>
              <div class="wad-kb-name">${escapeHtml(item.name)}</div>
              <div class="wad-kb-meta">${escapeHtml(item.meta)}</div>
            </div>
            <button type="button" role="switch" aria-checked="${item.enabled}" class="wad-switch${item.enabled ? ' is-on' : ''}"
              data-cb-kb="${escapeHtml(item.id)}" aria-label="Toggle ${escapeHtml(item.name)}"></button>
          </div>
        `)
        .join('');

      const faqChips = cb.customFaqs
        .map((f) => `<button type="button" class="wad-prompt-chip" data-cb-test="${escapeHtml(f.q)}">Test: ${escapeHtml(f.q)}</button>`)
        .join('');

      const msgHtml = cb.messages
        .map((m) => {
          if (m.side === 'out') {
            return `
              <div class="wad-msg wad-msg-out wad-anim-in">
                <div class="wad-bubble wad-bubble-out">${escapeHtml(m.text)}</div>
              </div>
            `;
          }
          return `
            <div class="wad-msg wad-msg-in wad-anim-in">
              <div class="wad-auto-card" style="max-width:100%;">
                <div class="wad-auto-row">
                  <span class="wad-ai-chip">${escapeHtml(m.source || 'AI')}</span>
                  <div>${escapeHtml(m.text)}</div>
                </div>
              </div>
            </div>
          `;
        })
        .join('');

      chatbotMount.innerHTML = `
        <div class="wad-mod-col">
          <div class="wad-mod-head">
            <div>
              <h3 class="wad-mod-title">Business Knowledge &amp; Languages</h3>
              <p class="wad-mod-sub">Train your AI assistant and test live responses on the right.</p>
            </div>
          </div>

          <div>
            <div class="wad-crm-heading" style="margin-bottom:7px;">Active Reply Language</div>
            <div class="wad-chip-group">${langChips}</div>
          </div>

          <div>
            <div class="wad-crm-heading" style="margin-bottom:7px;">Conversation Tone</div>
            <div class="wad-chip-group">${toneChips}</div>
          </div>

          <div>
            <div class="wad-crm-heading" style="margin-bottom:7px;">Connected Knowledge Sources</div>
            <div class="wad-kb-list">${kbRows}</div>
          </div>

          <form class="wad-inline-form" data-cb-faq-form="">
            <div class="wad-crm-heading" style="margin-bottom:0;">+ Train Custom FAQ (Instant)</div>
            <input id="cbFaqQ" name="faqQuestion" type="text" class="wad-input" data-cb-faq-q=""
              placeholder="Customer question (e.g. Do you ship to Pune?)" required>
            <input id="cbFaqA" name="faqAnswer" type="text" class="wad-input" data-cb-faq-a=""
              placeholder="AI answer (e.g. Yes, next-day delivery across Pune!)" required>
            <button type="submit" class="wad-btn-primary">Add to AI Knowledge Base</button>
          </form>
        </div>

        <div class="wad-mod-col is-tinted">
          <div class="wad-mod-head">
            <div>
              <h3 class="wad-mod-title">Live AI Chatbot Sandbox</h3>
              <p class="wad-mod-sub">Replying in <strong>${escapeHtml(cb.activeLang)}</strong> · ${escapeHtml(cb.tone)} tone</p>
            </div>
            <button type="button" class="wad-btn-ghost" data-cb-reset="">Clear Chat</button>
          </div>

          <div class="wad-playground-log" data-cb-log="">${msgHtml}</div>

          <div class="wad-chip-group">
            ${faqChips}
            <button type="button" class="wad-prompt-chip" data-cb-test="Share pricing plans">Test: Pricing</button>
            <button type="button" class="wad-prompt-chip" data-cb-test="Send UPI link">Test: UPI Checkout</button>
          </div>

          <form class="wad-composer" style="padding:0; background:transparent;" data-cb-test-form="">
            <input id="cbTestInput" name="cbMessage" type="text" class="wad-composer-input" data-cb-test-input=""
              placeholder="Ask your trained AI assistant anything..." aria-label="Test AI Chatbot">
            <button type="submit" class="wad-composer-send">Test AI</button>
          </form>
        </div>
      `;

      const logEl = chatbotMount.querySelector('[data-cb-log]');
      if (logEl) logEl.scrollTop = logEl.scrollHeight;
    }

    function sendChatbotTest(question) {
      const q = String(question || '').trim();
      if (!q) return;
      state.chatbot.messages.push({ side: 'out', text: q });
      const res = generateSmartReply(q, state.threads[state.activeThreadId], state.chatbot.activeLang);
      const toneSuffix =
        state.chatbot.tone === 'Sales Focused'
          ? ' Ready to confirm your order right now?'
          : state.chatbot.tone === 'Concise'
          ? ''
          : ' Happy to help anytime!';
      state.chatbot.messages.push({ side: 'in', text: res.text + toneSuffix, source: res.source });
      renderChatbotModule();
    }

    if (chatbotMount) {
      chatbotMount.addEventListener('click', (event) => {
        const langBtn = event.target.closest('[data-cb-lang]');
        if (langBtn) {
          state.chatbot.activeLang = langBtn.getAttribute('data-cb-lang');
          renderChatbotModule();
          showToast(`Chatbot language switched to ${state.chatbot.activeLang}`);
          return;
        }
        const toneBtn = event.target.closest('[data-cb-tone]');
        if (toneBtn) {
          state.chatbot.tone = toneBtn.getAttribute('data-cb-tone');
          renderChatbotModule();
          return;
        }
        const kbBtn = event.target.closest('[data-cb-kb]');
        if (kbBtn) {
          const id = kbBtn.getAttribute('data-cb-kb');
          const found = state.chatbot.kb.find((k) => k.id === id);
          if (found) {
            found.enabled = !found.enabled;
            renderChatbotModule();
            showToast(`${found.name} ${found.enabled ? 'enabled' : 'paused'}`);
          }
          return;
        }
        const testBtn = event.target.closest('[data-cb-test]');
        if (testBtn) {
          sendChatbotTest(testBtn.getAttribute('data-cb-test'));
          return;
        }
        if (event.target.closest('[data-cb-reset]')) {
          state.chatbot.messages = [state.chatbot.messages[0]];
          renderChatbotModule();
        }
      });

      chatbotMount.addEventListener('submit', (event) => {
        if (event.target.matches('[data-cb-faq-form]')) {
          event.preventDefault();
          const qEl = chatbotMount.querySelector('[data-cb-faq-q]');
          const aEl = chatbotMount.querySelector('[data-cb-faq-a]');
          const q = qEl ? qEl.value.trim() : '';
          const a = aEl ? aEl.value.trim() : '';
          if (!q || !a) return;
          state.chatbot.customFaqs.unshift({ q, a });
          renderChatbotModule();
          showToast('New FAQ trained! Click "Test" on the right.');
          return;
        }
        if (event.target.matches('[data-cb-test-form]')) {
          event.preventDefault();
          const inp = chatbotMount.querySelector('[data-cb-test-input]');
          if (inp && inp.value.trim()) sendChatbotTest(inp.value.trim());
        }
      });
    }

    /* ------------------------------------------------------------------
       4. VIEW 3: BULK WHATSAPP BROADCAST CAMPAIGNS
       ------------------------------------------------------------------ */
    function renderCampaignsModule() {
      if (!campaignsMount) return;
      const cmp = state.campaigns;
      const tpl = cmp.templates[cmp.selectedTemplate] || cmp.templates.festive;

      const campRows = cmp.list
        .map((c) => `
          <div class="wad-camp-row">
            <div class="wad-camp-top">
              <span class="wad-camp-name">${escapeHtml(c.name)}</span>
              <span class="wad-order-status">${escapeHtml(c.status)}</span>
            </div>
            <div class="wad-camp-metrics">
              <span><strong>Audience:</strong> ${escapeHtml(c.audience)}</span>
              <span><strong>Sent:</strong> ${c.sent.toLocaleString('en-IN')}</span>
              <span><strong>Read:</strong> ${escapeHtml(c.read)}</span>
              <span><strong>Result:</strong> ${escapeHtml(c.conversions)}</span>
            </div>
          </div>
        `)
        .join('');

      campaignsMount.innerHTML = `
        <div class="wad-kpi-strip">
          <div class="wad-kpi-card">
            <div class="wad-kpi-label">Messages Sent</div>
            <div class="wad-kpi-val">${cmp.totalSent.toLocaleString('en-IN')}</div>
          </div>
          <div class="wad-kpi-card">
            <div class="wad-kpi-label">Delivery Rate</div>
            <div class="wad-kpi-val">${cmp.deliveredPct}%</div>
          </div>
          <div class="wad-kpi-card">
            <div class="wad-kpi-label">Avg. Read Rate</div>
            <div class="wad-kpi-val">${cmp.readPct}%</div>
          </div>
          <div class="wad-kpi-card">
            <div class="wad-kpi-label">UPI Orders Triggered</div>
            <div class="wad-kpi-val">${cmp.upiConversions.toLocaleString('en-IN')}</div>
          </div>
        </div>

        <div class="wad-campaigns-split">
          <form class="wad-panel-box" data-camp-form="">
            <div class="wad-mod-head">
              <div>
                <h3 class="wad-mod-title">Launch Bulk WhatsApp Broadcast</h3>
                <p class="wad-mod-sub">Pick an opted-in segment &amp; approved template to test live delivery.</p>
              </div>
            </div>

            <div class="wad-inline-row">
              <div>
                <label for="campNameInput" class="wad-kb-meta" style="display:block;margin-bottom:4px;">Campaign Name</label>
                <input id="campNameInput" name="campName" type="text" class="wad-input" data-camp-name=""
                  value="Weekend Flash Offer" required>
              </div>
              <div>
                <label for="campAudienceSelect" class="wad-kb-meta" style="display:block;margin-bottom:4px;">Target Segment</label>
                <select id="campAudienceSelect" name="campAudience" class="wad-select" data-camp-audience="">
                  <option value="All Opted-In Contacts|1250">All Opted-In Contacts (1,250)</option>
                  <option value="Abandoned Carts|312">Abandoned Carts (312)</option>
                  <option value="VIP Repeat Buyers|640">VIP Repeat Buyers (640)</option>
                  <option value="Click-to-WhatsApp Ad Leads|495">Click-to-WhatsApp Ad Leads (495)</option>
                </select>
              </div>
            </div>

            <div>
              <div class="wad-kb-meta" style="margin-bottom:6px;">Approved WhatsApp Template</div>
              <div class="wad-chip-group">
                ${Object.entries(cmp.templates)
                  .map(([k, t]) => `<button type="button" class="wad-toggle-chip${k === cmp.selectedTemplate ? ' is-active' : ''}" data-camp-tpl="${k}">${escapeHtml(t.label)}</button>`)
                  .join('')}
              </div>
            </div>

            <div class="wad-wa-preview-bubble">
              <strong style="display:block;margin-bottom:4px;">Live WhatsApp Preview</strong>
              ${escapeHtml(tpl.body.replace('{{name}}', 'Aarav'))}
            </div>

            ${cmp.sending ? `
              <div>
                <div class="wad-kb-meta" style="margin-bottom:5px;">Sending personalized messages... ${cmp.progress}%</div>
                <div class="wad-progress-wrap"><div class="wad-progress-fill" style="width:${cmp.progress}%;"></div></div>
              </div>
            ` : ''}

            <button type="submit" class="wad-btn-primary" ${cmp.sending ? 'disabled' : ''}>
              ${cmp.sending ? 'Delivering Broadcast...' : 'Send Broadcast Now'}
            </button>
          </form>

          <div class="wad-panel-box">
            <div class="wad-mod-head">
              <div>
                <h3 class="wad-mod-title">Recent Broadcasts &amp; Drips</h3>
                <p class="wad-mod-sub">Live performance across campaigns</p>
              </div>
            </div>
            <div class="wad-camp-list">${campRows}</div>
          </div>
        </div>
      `;
    }

    if (campaignsMount) {
      campaignsMount.addEventListener('click', (event) => {
        const tplBtn = event.target.closest('[data-camp-tpl]');
        if (tplBtn) {
          state.campaigns.selectedTemplate = tplBtn.getAttribute('data-camp-tpl');
          renderCampaignsModule();
        }
      });

      campaignsMount.addEventListener('submit', (event) => {
        if (!event.target.matches('[data-camp-form]') || state.campaigns.sending) return;
        event.preventDefault();
        const nameEl = campaignsMount.querySelector('[data-camp-name]');
        const audEl = campaignsMount.querySelector('[data-camp-audience]');
        const campName = (nameEl && nameEl.value.trim()) || 'New WhatsApp Broadcast';
        const [audLabel, countStr] = ((audEl && audEl.value) || 'All Opted-In Contacts|1250').split('|');
        const count = Number(countStr) || 500;

        state.campaigns.sending = true;
        state.campaigns.progress = 18;
        renderCampaignsModule();

        const steps = [48, 79, 100];
        steps.forEach((pct, i) => {
          setTimeout(() => {
            state.campaigns.progress = pct;
            if (pct === 100) {
              const estConv = Math.max(12, Math.round(count * 0.08));
              state.campaigns.sending = false;
              state.campaigns.totalSent += count;
              state.campaigns.upiConversions += estConv;
              state.campaigns.list.unshift({
                name: campName,
                audience: `${audLabel} (${count.toLocaleString('en-IN')})`,
                sent: count,
                read: '87%',
                conversions: `${estConv} UPI Orders`,
                status: 'Delivered · Just now'
              });
              showToast(`Broadcast "${campName}" delivered to ${count.toLocaleString('en-IN')} contacts!`);
            }
            if (state.activeView === 'campaigns') renderCampaignsModule();
          }, (i + 1) * 340);
        });
      });
    }

    /* ------------------------------------------------------------------
       5. VIEW 4: AI VOICE CALLING STUDIO
       ------------------------------------------------------------------ */
    const VOICE_SCRIPTS = {
      Hinglish: [
        { who: 'AI Voice Agent', line: 'Hello! Main WA IGNITE AI assistant bol rahi hoon — aapke order aur UPI payment link ke confirmation ke liye call kiya hai.' },
        { who: 'Customer', line: 'Haan ji, order aaj 3:30 PM tak mil jayega na? Aur UPI link WhatsApp pe bhej dijiye.' },
        { who: 'AI Voice Agent', line: 'Bilkul! BlueDart courier 2 stops door hai, aur verified UPI link maine aapke WhatsApp par abhi bhej diya hai.' }
      ],
      Gujarati: [
        { who: 'AI Voice Agent', line: 'નમસ્તે! હું WA IGNITE AI આસિસ્ટન્ટ બોલું છું — તમારા ઓર્ડરની ડિલિવરી સ્લોટ કન્ફર્મ કરવા માટે કૉલ કર્યો છે.' },
        { who: 'Customer', line: 'હા, આવતીકાલે સવારે 11 વાગ્યે ડિલિવરી બરાબર રહેશે.' },
        { who: 'AI Voice Agent', line: 'સરસ! તમારો સ્લોટ કન્ફર્મ થઈ ગયો છે અને WhatsApp પર લાઇવ ટ્રેકિંગ મોકલી દીધું છે.' }
      ],
      Hindi: [
        { who: 'AI Voice Agent', line: 'नमस्ते! मैं WA IGNITE AI असिस्टेंट बोल रही हूँ — आपके नए दिल्ली ऑफिस एड्रेस को कन्फर्म करने के लिए कॉल किया है।' },
        { who: 'Customer', line: 'जी हाँ, कनॉट प्लेस ब्लॉक B सेकंड फ्लोर पर डिलीवर करना है।' },
        { who: 'AI Voice Agent', line: 'धन्यवाद! नया लैंडमार्क अपडेट हो गया है और आज शाम 5:45 PM तक डिलीवरी हो जाएगी।' }
      ],
      English: [
        { who: 'AI Voice Agent', line: 'Hi there! This is your WA IGNITE AI assistant calling to confirm your express order and share instant UPI checkout.' },
        { who: 'Customer', line: 'Awesome, please send the payment link on WhatsApp and ship it today.' },
        { who: 'AI Voice Agent', line: 'Done! Your verified UPI link is live in WhatsApp and your order is scheduled for express dispatch.' }
      ]
    };

    function formatTimer(sec) {
      const m = String(Math.floor(sec / 60)).padStart(2, '0');
      const s = String(sec % 60).padStart(2, '0');
      return `${m}:${s}`;
    }

    function renderVoiceModule() {
      if (!voiceMount) return;
      const v = state.voice;
      const contactOpts = Object.values(state.threads)
        .map((t) => `<option value="${escapeHtml(t.id)}"${t.id === v.selectedContactId ? ' selected' : ''}>${escapeHtml(t.name)} (${escapeHtml(t.lang)})</option>`)
        .join('');

      const langOpts = ['Hinglish', 'Gujarati', 'Hindi', 'English']
        .map((l) => `<button type="button" class="wad-toggle-chip${l === v.selectedLang ? ' is-active' : ''}" data-voice-lang="${l}" ${v.inCall ? 'disabled' : ''}>${l}</button>`)
        .join('');

      const transcriptHtml = v.transcript.length
        ? v.transcript
            .map((line) => `<div><strong style="color:#b7f578;">${escapeHtml(line.who)}:</strong> ${escapeHtml(line.line)}</div>`)
            .join('')
        : '<div style="opacity:0.75;">Click "Start AI Voice Call" to hear and watch a live multilingual AI voice call transcript stream in real time.</div>';

      const logsHtml = v.logs
        .map((log) => `
          <div class="wad-call-log-card">
            <div class="wad-camp-top">
              <strong style="font-size:13.5px;color:var(--wa-forest);">${escapeHtml(log.contact)}</strong>
              <span class="wad-order-status">${escapeHtml(log.lang)} · ${escapeHtml(log.duration)}</span>
            </div>
            <div style="font-size:12px;font-weight:600;color:var(--wa-emerald);">${escapeHtml(log.intent)}</div>
            <div style="font-size:12.5px;line-height:1.48;color:var(--grey-700);">${escapeHtml(log.summary)}</div>
            <div>
              <button type="button" class="wad-btn-ghost" data-voice-open-thread="${escapeHtml(log.contactId)}">Open in Shared Inbox →</button>
            </div>
          </div>
        `)
        .join('');

      voiceMount.innerHTML = `
        <div class="wad-mod-col">
          <div class="wad-mod-head">
            <div>
              <h3 class="wad-mod-title">AI Voice Call Simulator</h3>
              <p class="wad-mod-sub">Trigger an automated multilingual call &amp; sync the summary to Inbox.</p>
            </div>
          </div>

          <div class="wad-inline-row">
            <div>
              <label for="voiceContactSel" class="wad-kb-meta" style="display:block;margin-bottom:4px;">Select Customer</label>
              <select id="voiceContactSel" name="voiceContact" class="wad-select" data-voice-contact="" ${v.inCall ? 'disabled' : ''}>
                ${contactOpts}
              </select>
            </div>
            <div>
              <div class="wad-kb-meta" style="margin-bottom:4px;">Call Language</div>
              <div class="wad-chip-group">${langOpts}</div>
            </div>
          </div>

          <div class="wad-voice-console">
            <div class="wad-voice-stage-top">
              <div>
                <div style="font-size:11.5px;color:#b7f578;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;">
                  ${v.inCall ? '● Live AI Call Connected' : '○ Ready to Dial'}
                </div>
                <div style="font-size:16px;font-weight:700;margin-top:2px;">
                  ${escapeHtml((state.threads[v.selectedContactId] || {}).name || 'Customer')} · ${escapeHtml(v.selectedLang)}
                </div>
              </div>
              <div class="wad-voice-timer" data-voice-timer="">${formatTimer(v.seconds)}</div>
            </div>

            <div class="wad-eq-bars${v.inCall ? ' is-live' : ''}" aria-hidden="true">
              <span></span><span></span><span></span><span></span>
              <span></span><span></span><span></span><span></span>
            </div>

            <div class="wad-transcript-box" data-voice-transcript="">${transcriptHtml}</div>

            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              ${v.inCall
                ? '<button type="button" class="wad-btn-danger" data-voice-end="">End Call &amp; Save AI Summary</button>'
                : `<button type="button" class="wad-btn-primary" data-voice-start="">${PHONE_ICON_SVG}<span>Start AI Voice Call</span></button>`}
            </div>
          </div>
        </div>

        <div class="wad-mod-col is-tinted">
          <div class="wad-mod-head">
            <div>
              <h3 class="wad-mod-title">Recent AI Call Summaries</h3>
              <p class="wad-mod-sub">Automatically logged to Shared Inbox &amp; CRM</p>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;max-height:440px;overflow-y:auto;">
            ${logsHtml}
          </div>
        </div>
      `;
    }

    function finishVoiceCall() {
      const v = state.voice;
      if (!v.inCall) return;
      stopVoiceSimulation();
      v.inCall = false;
      const thread = state.threads[v.selectedContactId];
      const dur = formatTimer(Math.max(v.seconds, 18));
      const summary = `AI Voice Call (${v.selectedLang}) confirmed delivery slot, answered questions, and sent instant UPI link on WhatsApp.`;
      v.logs.unshift({
        contactId: v.selectedContactId,
        contact: thread ? thread.name : 'Customer',
        lang: v.selectedLang,
        duration: dur,
        intent: 'Qualified · Call Logged',
        summary
      });
      if (thread) {
        thread.customMessages.push({
          side: 'voice-summary',
          duration: dur,
          text: summary,
          time: nowTimeLabel()
        });
        thread.preview = `AI Voice Call (${dur}) summary saved`;
        thread.timeAgo = 'Just now';
      }
      renderVoiceModule();
      showToast(`AI Call (${dur}) summarized & synced to ${thread ? thread.name : 'Inbox'}!`);
    }

    if (voiceMount) {
      voiceMount.addEventListener('change', (event) => {
        if (event.target.matches('[data-voice-contact]')) {
          state.voice.selectedContactId = event.target.value;
          const t = state.threads[state.voice.selectedContactId];
          if (t && VOICE_SCRIPTS[t.lang]) state.voice.selectedLang = t.lang;
          renderVoiceModule();
        }
      });

      voiceMount.addEventListener('click', (event) => {
        const langBtn = event.target.closest('[data-voice-lang]');
        if (langBtn && !state.voice.inCall) {
          state.voice.selectedLang = langBtn.getAttribute('data-voice-lang');
          renderVoiceModule();
          return;
        }
        if (event.target.closest('[data-voice-start]')) {
          stopVoiceSimulation();
          state.voice.inCall = true;
          state.voice.seconds = 0;
          state.voice.transcript = [];
          renderVoiceModule();

          const lines = VOICE_SCRIPTS[state.voice.selectedLang] || VOICE_SCRIPTS.Hinglish;
          voiceTickId = setInterval(() => {
            state.voice.seconds += 1;
            const tEl = voiceMount.querySelector('[data-voice-timer]');
            if (tEl) tEl.textContent = formatTimer(state.voice.seconds);
          }, 1000);

          lines.forEach((line, idx) => {
            const tm = setTimeout(() => {
              state.voice.transcript.push(line);
              const box = voiceMount.querySelector('[data-voice-transcript]');
              if (box) {
                box.innerHTML = state.voice.transcript
                  .map((l) => `<div><strong style="color:#b7f578;">${escapeHtml(l.who)}:</strong> ${escapeHtml(l.line)}</div>`)
                  .join('');
                box.scrollTop = box.scrollHeight;
              }
            }, idx * 1400 + 400);
            voiceScriptTimers.push(tm);
          });
          return;
        }
        if (event.target.closest('[data-voice-end]')) {
          finishVoiceCall();
          return;
        }
        const openBtn = event.target.closest('[data-voice-open-thread]');
        if (openBtn) {
          const tid = openBtn.getAttribute('data-voice-open-thread');
          if (tid && state.threads[tid]) {
            state.activeThreadId = tid;
            currentStep = Math.min(3, state.threads[tid].steps.length - 1);
            switchView('inbox');
          }
        }
      });
    }

    /* ------------------------------------------------------------------
       6. VIEW 5: LIVE SYNCED CRM LEADS PIPELINE
       ------------------------------------------------------------------ */
    function renderCrmModule() {
      if (!crmMount) return;
      const stages = ['All', 'New Inquiry', 'Qualified', 'High Intent', 'Won'];
      const allLeads = Object.values(state.threads);
      const filtered = allLeads.filter((t) => state.crmFilter === 'All' || t.stage === state.crmFilter);
      const totalVal = filtered.reduce((acc, t) => acc + Number(t.leadValueNum || 0), 0);

      const filterBtns = stages
        .map((st) => `<button type="button" class="wad-toggle-chip${state.crmFilter === st ? ' is-active' : ''}" data-crm-filter="${st}">${st}</button>`)
        .join('');

      const rowsHtml = filtered
        .map((t) => `
          <tr>
            <td>
              <div style="font-weight:700;">${escapeHtml(t.name)}</div>
              <div class="wad-kb-meta">${escapeHtml(t.city)} · ${escapeHtml(t.lang)}</div>
            </td>
            <td>
              <select class="wad-crm-select" data-crm-row-stage="${escapeHtml(t.id)}" aria-label="Stage for ${escapeHtml(t.name)}">
                ${['New Inquiry', 'Warm Lead', 'Qualified', 'High Intent', 'Converted', 'Won']
                  .map((s) => `<option value="${s}"${t.stage === s ? ' selected' : ''}>${s}</option>`)
                  .join('')}
              </select>
            </td>
            <td>
              <select class="wad-crm-select" data-crm-row-agent="${escapeHtml(t.id)}" aria-label="Agent for ${escapeHtml(t.name)}">
                ${['Maya Kapoor', 'Riya Shah', 'Dev Verma']
                  .map((a) => `<option value="${a}"${t.agent === a ? ' selected' : ''}>${a}</option>`)
                  .join('')}
              </select>
            </td>
            <td>
              <div style="font-weight:700;">${escapeHtml(t.orderId)}</div>
              <span class="wad-order-status">${escapeHtml(t.orderStatusOverride || t.steps[t.steps.length - 1].orderStatus)}</span>
            </td>
            <td style="font-weight:700;">${formatINR(t.leadValueNum)}</td>
            <td>
              <button type="button" class="wad-btn-ghost" data-crm-open="${escapeHtml(t.id)}">Open Chat →</button>
            </td>
          </tr>
        `)
        .join('');

      crmMount.innerHTML = `
        <div class="wad-crm-toolbar">
          <div>
            <h3 class="wad-mod-title">CRM Leads &amp; Sales Pipeline</h3>
            <p class="wad-mod-sub">Showing ${filtered.length} leads · Pipeline Value: <strong style="color:var(--wa-emerald);">${formatINR(totalVal)}</strong></p>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <div class="wad-chip-group">${filterBtns}</div>
            <button type="button" class="wad-btn-primary" data-crm-toggle-add="">${state.showAddLeadForm ? 'Cancel' : '+ Add Lead'}</button>
          </div>
        </div>

        ${state.showAddLeadForm ? `
          <form class="wad-inline-form" data-crm-add-form="">
            <div class="wad-inline-row">
              <input id="crmNewName" name="leadName" type="text" class="wad-input" data-crm-new-name="" placeholder="Customer Name (e.g. Kabir Joshi)" required>
              <input id="crmNewCity" name="leadCity" type="text" class="wad-input" data-crm-new-city="" placeholder="City (e.g. Surat, India)" required>
            </div>
            <div class="wad-inline-row">
              <input id="crmNewVal" name="leadVal" type="number" min="500" step="100" class="wad-input" data-crm-new-val="" placeholder="Lead Value in ₹ (e.g. 15000)" required>
              <select id="crmNewLang" name="leadLang" class="wad-select" data-crm-new-lang="">
                <option value="Hinglish">Hinglish</option>
                <option value="Gujarati">Gujarati</option>
                <option value="Hindi">Hindi</option>
                <option value="English">English</option>
              </select>
            </div>
            <div><button type="submit" class="wad-btn-primary">Create Lead &amp; Open in Inbox</button></div>
          </form>
        ` : ''}

        <div class="wad-crm-table-wrap">
          <table class="wad-crm-table">
            <thead>
              <tr>
                <th>Lead</th>
                <th>Stage</th>
                <th>Assigned Agent</th>
                <th>Order</th>
                <th>Value</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || '<tr><td colspan="6" style="text-align:center;color:var(--grey-600);padding:24px;">No leads in this stage yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      `;
    }

    if (crmMount) {
      crmMount.addEventListener('click', (event) => {
        const filterBtn = event.target.closest('[data-crm-filter]');
        if (filterBtn) {
          state.crmFilter = filterBtn.getAttribute('data-crm-filter');
          renderCrmModule();
          return;
        }
        if (event.target.closest('[data-crm-toggle-add]')) {
          state.showAddLeadForm = !state.showAddLeadForm;
          renderCrmModule();
          return;
        }
        const openBtn = event.target.closest('[data-crm-open]');
        if (openBtn) {
          const id = openBtn.getAttribute('data-crm-open');
          if (id && state.threads[id]) {
            state.activeThreadId = id;
            currentStep = Math.min(3, state.threads[id].steps.length - 1);
            switchView('inbox');
          }
        }
      });

      crmMount.addEventListener('change', (event) => {
        if (event.target.matches('[data-crm-row-stage]')) {
          const id = event.target.getAttribute('data-crm-row-stage');
          const t = state.threads[id];
          if (t) {
            t.stage = event.target.value;
            t.stageLocked = true;
            renderCrmModule();
            showToast(`${t.name} updated to ${t.stage}`);
          }
          return;
        }
        if (event.target.matches('[data-crm-row-agent]')) {
          const id = event.target.getAttribute('data-crm-row-agent');
          const t = state.threads[id];
          if (t) {
            t.agent = event.target.value;
            showToast(`Reassigned ${t.name} to ${t.agent}`);
          }
        }
      });

      crmMount.addEventListener('submit', (event) => {
        if (!event.target.matches('[data-crm-add-form]')) return;
        event.preventDefault();
        const name = (crmMount.querySelector('[data-crm-new-name]')?.value || '').trim();
        const city = (crmMount.querySelector('[data-crm-new-city]')?.value || '').trim() || 'India';
        const val = Number(crmMount.querySelector('[data-crm-new-val]')?.value || 9500);
        const lang = crmMount.querySelector('[data-crm-new-lang]')?.value || 'Hinglish';
        if (!name) return;

        const id = 'lead_' + Date.now();
        const parts = name.split(/\s+/);
        const initials = ((parts[0]?.[0] || 'L') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase();
        const orderNum = '#WI-' + (4825 + Object.keys(state.threads).length);

        state.threads[id] = {
          id,
          initials,
          name,
          city,
          lang,
          timeAgo: 'Just now',
          preview: 'New WhatsApp inquiry created via CRM',
          agent: 'Maya Kapoor',
          stage: 'New Inquiry',
          stageLocked: true,
          leadValueNum: val,
          aiMode: true,
          dripOn: true,
          orderId: orderNum,
          orderStatusOverride: 'Inquiry Open',
          orderItems: ['Custom WhatsApp Order Inquiry'],
          notes: [`Added from CRM Pipeline (${nowTimeLabel()}).`],
          customMessages: [],
          steps: [
            {
              label: '1. New lead synced from CRM to Shared Inbox',
              stage: 'New Inquiry',
              orderStatus: 'Inquiry Open',
              type: 'customer',
              text: `Hi! I'm ${name} from ${city}. Can you share product details and a UPI link?`,
              time: nowTimeLabel()
            }
          ]
        };

        state.showAddLeadForm = false;
        state.activeThreadId = id;
        currentStep = 0;
        switchView('inbox');
        showToast(`${name} added to CRM & opened in Shared Inbox!`);
      });
    }

    /* ------------------------------------------------------------------
       Boot Initial State
       ------------------------------------------------------------------ */
    updatePlayPauseUI();
    renderInboxAll(false);
    if (isPlaying) scheduleNextStep();
  }

  document.addEventListener('DOMContentLoaded', initLiveDashboard);
})();
