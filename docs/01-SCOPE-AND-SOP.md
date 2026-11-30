# 01 — Scope & Standard Operating Procedure (CONVOZA Wave-2 + SEO)

## 1. Goal & Target Audience
Deliver an enterprise-grade Official Meta WhatsApp Cloud API v20.0 SaaS platform (`CONVOZA`) for Indian, UAE, and global B2B/D2C brands—outperforming AiSensy, Wati, Interakt, and Respond.io with ₹0 Meta markup options, dual-mode Custom LLM chatbots, in-browser WebRTC WhatsApp voice calling, plug-and-play ERP/e-commerce connectors (including Miracle ERP & IndiaMART), anti-spam protection, and full programmatic SEO.

## 2. In-Scope Deliverables (`feat/wave2-and-seo` Local Build)
1. **Meta Pre-Approved Template Library & Rich Templates** (`CAROUSEL`, `LIMITED_TIME_OFFER`, `library_template_name` 1-click instant approval).
2. **3-Layer Anti-Spam Firewall + Server-Side Agent Phone Masking** (keyword/link scanner, `RED` quality auto-pause, 100/day unverified trial cap, masked `AGENT`/`VIEWER` phones).
3. **Super Admin Live Meta `pricing_analytics` Cost Sync** (+18% India GST & `PREPAID_WALLET` vs `DIRECT_META` liability separation).
4. **Dual-Mode Custom LLM Chatbot Engine** (OpenAI-compatible `/v1/chat/completions` + HMAC-signed custom JSON webhook, Super Admin default LLM, Enterprise BYOK, Knowledge Base snippets, human handoff).
5. **WhatsApp Voice Calling API** (Browser WebRTC Softphone in Shared Inbox, 1-tap Call Permission request & 7-day consent window, Call Logs, SIP & Off-Hours Voice-AI routing + missed-call auto-reply).
6. **CTWA Ad Attribution + Meta CAPI + Business Profile Editor + Trackable QR/Widget + 6 Store/ERP Connectors** (`Shopify`, `WooCommerce`, `COD Verification`, `Miracle ERP`, `IndiaMART`, `Razorpay`).
7. **Website Technical SEO + 22 Programmatic Growth Pages** (`sitemap.ts`, `robots.ts`, `llms.txt`, JSON-LD, unique per-route metadata, 4 Free Tools, 8 Competitor Battlecards, 10 Integration Pages).

## 3. Explicit Non-Goals (Current Phase)
- Deploying or mutating `95.111.242.173` before Meta App Review (`4558736907726599`) completes.
- Embedding heavy C++/Go RTP transcoding media servers inside `convoza-api` (WebRTC runs browser-to-Meta via SDP signaling + optional external SIP/Voice-AI bridge).

## 4. Roles & Permissions Matrix
- `SUPER_ADMIN`: Platform control plane (`/admin`), rate cards, `pricing_analytics` sync, spam rules, Verified Sender toggle, default LLM config.
- `ORG_OWNER` / `ORG_ADMIN`: Full workspace control, WABA connection, billing/wallet, API keys, connectors, unmasked customer phones.
- `MANAGER`: Campaigns, templates, analytics, unmasked phones, agent assignment.
- `AGENT`: Shared Inbox, Voice Softphone, single/session replies; receives **masked phone numbers** when `maskAgentPhones` is enabled.
- `VIEWER`: Read-only workspace analytics/chats (masked phones when enabled).
