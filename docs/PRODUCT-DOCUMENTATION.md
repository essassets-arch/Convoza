# CONVOZA — Complete Product Documentation & Capability Guide

> **Official Meta WhatsApp Cloud API Automation, AI Chatbot, Shared Team Inbox & Native WhatsApp AI Voice Calling Platform**  
> **Built by:** Emperor Smart Solutions (`Meta Business ID: 1015715961606549` • Official Approved Meta App `CONVOZA`, App ID `4558736907726599`)  
> **Live Production Portal:** `https://convoza.emperorsmartsolutions.com`  
> **Companion AI Brain & Voice Engine:** **TalkNex** (`https://talknex.emperorsmartsolutions.com`)  
> **Last Updated:** `2026-12-16`

---

## 1. What Is CONVOZA?

**CONVOZA** is a multi-tenant, enterprise-grade **WhatsApp Business Automation, AI Chatbot, CRM & Native WhatsApp Voice Calling SaaS platform** built on the official **Meta WhatsApp Business Cloud API**.

Unlike legacy WhatsApp tools that only send bulk broadcasts or charge steep per-message markups and separate AI add-ons, **CONVOZA + TalkNex** operates as a **single unified ecosystem**:

- **Zero Browser Scraping / 100% Official Meta API:** Uses Meta's official Graph API & Embedded Signup (`whatsapp_business_messaging` & `whatsapp_business_management` approved & published live).
- **WhatsApp Business App Coexistence:** Businesses can connect their **existing WhatsApp Business mobile number** via QR scan and keep replying from their phone *while* CONVOZA runs AI replies, campaigns, shared inbox, and calling simultaneously.
- **Train Once → Works on Chat AND Voice Calls:** Powered by **TalkNex AI** out of the box. Upload pricing, FAQs, or policies once — the same AI assistant answers **WhatsApp text chats** *and* makes/receives **natural multilingual WhatsApp Voice Calls** (Hindi, Hinglish, Gujarati, Indian English).
- **Real-Time Live Order & CRM Lookups:** Connect Shopify, WooCommerce, Miracle ERP, IndiaMART, or any custom REST API so the AI can check live order status, invoices, or delivery dates during a chat or phone call.
- **Multi-Tenant Security Fortress:** Built with `HttpOnly` cookie sessions, CSRF protection, Argon2id password hashing, TOTP 2FA, strict database tenant isolation, server-side agent phone masking, and Redis distributed rate limiting.

### High-Level Ecosystem Architecture

```mermaid
flowchart LR
    Customer["WhatsApp Customer<br/>(Chat + WhatsApp Voice Call)"] <--> Meta["Official Meta Cloud API<br/>(Messaging + WebRTC Calling + Coexistence)"]
    Meta <--> ConvozaAPI["CONVOZA Core API & Workers<br/>(NestJS 10 + PostgreSQL 16 + Redis 7.4 + Socket.IO)"]

    ConvozaAPI <--> Dash["Customer Dashboard<br/>(/dashboard/*)"]
    ConvozaAPI <--> Admin["Super Admin Console<br/>(/admin/*)"]
    ConvozaAPI <--> Web["Marketing Site & Free Tools<br/>(/*)"]

    ConvozaAPI <-->|"HMAC-SHA256 Signed Bridge<br/>(5m Drift + Redis Nonce Lock)"| TalkNex["TalkNex Unified AI Brain<br/>(Hybrid pgvector RAG + Redis Cache + Tool Engine)"]
    TalkNex <--> VoiceEngine["TalkNex 48kHz Voice Engine<br/>(aiortc WebRTC + RNNoise + Silero VAD v5 ONNX + Soft AGC + MFCC Speaker Lock)"]

    TalkNex <--> ExternalAPIs["Live Business APIs<br/>(Shopify / WooCommerce / Custom REST)"]
    ConvozaAPI <--> Payments["Razorpay + Meta CAPI + Connectors<br/>(Miracle ERP / IndiaMART / Webhooks)"]
```

---

## 2. Everything CONVOZA Can Do (Complete Module-by-Module Guide)

### 2.1 Official WhatsApp Onboarding & Multi-Number Management (`/dashboard/whatsapp`)
- **2 Guided Onboarding Modes (Zero-Jargon Setup):**
  1. **Keep Your Existing WhatsApp Business App (Coexistence Mode — Recommended):** Sign in via official Facebook Login for Business, pick your Business Portfolio, scan the QR code inside your WhatsApp Business mobile app, optionally sync up to 6 months of history, and run mobile app + CONVOZA together (`smb_message_echoes` real-time sync).
  2. **Connect a New Dedicated Cloud API Number:** Provision a dedicated business number directly via Meta Embedded Signup.
  3. **Advanced / Agency Manual Setup:** Collapsible drawer for linking pre-configured WABA / Phone Number ID / System User Token credentials (encrypted immediately via `AES-256-GCM`).
- **Live Global Multi-Number Switcher:** Switch between multiple connected WhatsApp numbers directly from the top navigation bar or inline Inbox pills — automatically filtering Shared Inbox chats, Single Message senders, and Campaign senders per number.
- **Clear Status & Troubleshooting Guidance:** Human-friendly status labels (`Connected`, `New • Warming Up`, `250 / day`, `1,000 / day`+), plus built-in plain-English translation of Meta errors (such as `#3441067` already-registered portfolio, `#3441106` WhatsApp Auto Lists conflict, `#130000` Calling API disabled, and `#131047` 24-hour window closed).

---

### 2.2 Shared Team Inbox & Multi-Agent Operations (`/dashboard/inbox`)
- **Real-Time 3-Column Workspace:** Live Socket.IO conversation updates without refreshing — showing conversation list (left), live message/call timeline (center), and Contact CRM + Internal Notes panel (right).
- **Multi-Number Inbox Filtering:** Filter across `All Numbers` or any specific connected WhatsApp Business number, plus `All`, `Unread`, `24h Open`, and `Resolved` tabs and instant contact/message search.
- **Automatic Agent Assignment:** Configure workspace routing in Settings between **Manual**, **Round-Robin**, or **Least-Busy** automatic assignment across active agents.
- **Business Hours & Out-of-Office Auto-Replies:** Set weekly working hours so after-hours customer messages automatically receive a polite away message or route straight to TalkNex AI.
- **Canned Quick Replies (`/shortcuts`):** Agents type `/` inside the reply box to insert pre-saved responses in one click.
- **24-Hour Customer Care Window Guardrail:** Displays exact window status (`24h Open` vs. `24h Closed`) and provides a 1-click **`Re-engage with Template`** action when outside the free 24-hour service window.
- **In-Chat Razorpay Payment Links:** Generate and send UPI/Card/Netbanking Razorpay payment links directly inside a WhatsApp chat (`POST /api/v1/inbox/payment-links`) with integer-paise precision and automatic paid status updates.
- **Native WhatsApp Catalog Order Ingestion:** Receives WhatsApp Cart / Order webhook payloads directly into conversations so sales agents see ordered items immediately.
- **1-Tap CSAT Ratings:** Automatically send a customer satisfaction rating prompt when an agent resolves a conversation.
- **Internal Team Notes:** Private agent-to-agent notes pinned in the contact sidebar (never visible to the customer), automatically populated with TalkNex AI call summaries and lead scores.
- **Role-Based Server-Side Phone Masking:** When enabled (`maskAgentPhones`), `AGENT` and `VIEWER` roles receive masked phone numbers (`+91 •••• ••1080`) in both REST API responses and dedicated Socket.IO rooms (`org_<id>_masked`) to prevent contact list theft.

---

### 2.3 TalkNex AI Chatbot & Unified Knowledge Brain (`/dashboard/automations`)
- **Zero-Setup Default AI Chatbot (`TALKNEX_BRAIN`):** Promoted directly into the top **`CORE`** sidebar under `Shared Team Inbox`. New workspaces connect automatically with **1-click Auto-Provisioning** (creates an isolated TalkNex workspace, default AI assistant, and encrypted HMAC bridge pair with zero manual keys).
- **Single ON/OFF Autopilot Switch:** Turn automatic AI WhatsApp replies ON or OFF anytime, or pause AI on an individual chat when a human agent steps in.
- **Shared Business Training Docs (Chat + Voice):** Add pricing sheets, service packages, FAQs, and office policies in one place — indexed automatically via TalkNex's `pgvector` Hybrid RAG + 2-layer Redis cache so both **WhatsApp text replies** and **AI phone calls** immediately cite accurate business facts.
- **Live AI Reply Playground:** Test any customer question right inside the dashboard and inspect the real AI response and response latency before customers ever see it.
- **Live Order & Store Lookups (`Agent API Tools`):** Configure real-time API lookup tools (Shopify, WooCommerce, or Custom REST with AES-256-GCM encrypted headers/tokens, DNS-rebinding SSRF protection, and mandatory 10-digit caller phone ownership verification to prevent cross-customer IDOR leaks) so the AI answers live queries like *"Where is my order #1042?"*.
- **Advanced Handoff & BYOK Engine Controls:** Collapsed cleanly under `Advanced Settings` — configure human handoff keywords (e.g., `"talk to human"`, `"manager"`, `"refund"`), custom fallback messages, or optionally switch to an OpenAI-compatible BYOK LLM or HMAC-signed Custom Webhook AI.

---

### 2.4 Native Meta WhatsApp AI & Human Voice Calling (`/dashboard/calls` & `/dashboard/inbox`)
- **100% Native Meta WhatsApp WebRTC Calling (Zero Telecom Trunk Required):** Both human agents and TalkNex AI place and receive calls natively over Meta's official WhatsApp Calling API on the same WhatsApp Business number.
- **Two Calling Modes in Shared Inbox:**
  - **`Call on WhatsApp` (Human Softphone):** Browser-based WebRTC softphone (`SoftphoneBar`) with full ICE candidate gathering, mute, hangup, and automatic fallback guidance if the computer lacks a microphone.
  - **`Call with TalkNex AI` (Autonomous AI Caller):** Dispatches your trained TalkNex AI assistant to call the customer on WhatsApp with full chat context, qualify the lead, answer questions, or book an appointment — plus a live **`End AI Call`** button that disconnects Meta + TalkNex in `<1–2s`.
- **Configurable Inbound Call Routing Per Number:**
  - `AI_INSTANT` (Default): TalkNex AI picks up incoming WhatsApp calls immediately 24/7.
  - `HUMAN_THEN_AI_15S`: Rings human agents in the browser first; if unanswered after 15 seconds, TalkNex AI answers seamlessly.
  - `HUMAN_ONLY`: Routes incoming calls strictly to logged-in human agents.
- **5-Stage ₹0/min Self-Hosted Neural Voice Isolation Engine (Metro & Whisper Ready):**
  - **RNNoise 48kHz Neural Denoiser** (strips metro rumble, traffic horns, fan noise) → **Silero VAD v5 ONNX** (detects soft whispers while ignoring 1400 RMS metro+horn noise) → **Post-Denoise Soft AGC** (gently lifts quiet speech for accurate STT) → **38-Dim DCT-II MFCC + Pitch Caller Voiceprint Lock** (blocks nearby coworkers/strangers talking right beside the caller) → **Echo-Aware Speaker-Locked Barge-In** (normal conversational volume interrupts AI without shouting).
  - Controlled via 3 plain-English presets inside CONVOZA's **`Voice & Prompt Settings`** drawer:
    1. `Smart Auto — Metro & Office Ready (Recommended)`
    2. `Whisper / Quiet Room Boost`
    3. `Heavy Crowd / Metro Shield`
  - Includes live **Voice Pitch**, **Speaking Speed**, **Voice Style** (`Priya`, `Ritu`, `Suhani`, `Shubh`, `Rohan`), **Listening Patience** (auto-holds for pauses & 10-digit mobile numbers), and **Script & AI Training** controls synced live with TalkNex.
- **Programmatic Meta Calling Readiness Guardrails:** Automatically checks the 24-hour window, Calling API enabled status (auto-enabling on Meta `#130000`), and Meta's `1/day` & `2/week` Call Permission request limits before sending a permission card so flows never break blindly.
- **Full Call Intelligence, CRM Enrichment & Export:**
  - Every completed AI call automatically syncs back to CONVOZA with **Lead Temperature (`HOT` / `WARM` / `COLD`)**, **Lead Score (`0–100`)**, **AI Summary**, **Next Action**, **Extracted Client Details** (Name, Company, Email, Service Interest, Budget), and **Full Turn-by-Turn Transcript**.
  - Automatically enriches the Contact record (`name`, `email`, custom fields, and `HOT_LEAD` / `WARM_LEAD` / `COLD_LEAD` tags), posts an idempotent summary note into Shared Inbox, displays a full **Call Details & Conversation Drawer**, and supports CWE-1236-safe **CSV Export** respecting agent phone masking.

---

### 2.5 High-Throughput Bulk Campaigns, Retargeting & Single Messages (`/dashboard/campaigns`, `/dashboard/messages`)
- **Transactional Outbox Engine:** Uses PostgreSQL row-level locking (`FOR UPDATE SKIP LOCKED`) via standalone `message-worker` and `campaign-worker` processes — capable of dispatching up to **50 messages/second per phone number** without slowing down the dashboard.
- **Smart Targeting:** Send approved Meta templates to Contact Tags, Saved Smart Segments, or freshly uploaded CSV lists with dynamic variable personalization (`{{1}}`, `{{2}}`, media headers).
- **1-Click Smart Broadcast Retargeting (`POST /api/v1/campaigns/retarget`):** After any broadcast, launch a targeted follow-up campaign in one click to:
  - `READ_NOT_REPLIED` (interested readers who haven't messaged back yet)
  - `DELIVERED_NOT_READ` (delivered but unopened)
  - `CLICKED_BUTTON` (high-intent CTA clickers)
  - `FAILED_RETRYABLE` (transient delivery failures)
- **Automatic Meta `#131049` Ecosystem Retry:** Automatically schedules a `+24h` retry when Meta temporarily throttles a marketing message under per-user frequency capping.
- **Anti-Spam & Quality Circuit Breaker (`SpamShieldService`):** Scans outbound copy against blocked scam/phishing keywords & domains, enforces trial daily caps (`100/day` for unverified senders), and protects WhatsApp number quality ratings.
- **Single Message Studio (`/dashboard/messages`):** Quickly dispatch individual template or session messages from any selected WhatsApp Business number.

---

### 2.6 Multi-Step Drip Sequences, Rule Automations & Interactive Bot Flows (`/dashboard/sequences`, `/dashboard/automations`)
- **WhatsApp Drip Sequences (`/dashboard/sequences`):** Build multi-day/multi-step follow-up sequences (e.g., Day 0 Welcome → Day 2 Case Study → Day 5 Offer) with automatic **`stopOnReply`** exit the moment a prospect replies.
- **Rule-Based Keyword Automations:** Trigger automatic replies, tags, or agent assignments based on exact/contains/regex customer keywords.
- **Multi-Step Interactive Bot Flows (`/api/v1/bot-flows`):** Create structured interactive journeys supporting:
  - `BUTTON_PROMPT` (interactive WhatsApp quick-reply buttons)
  - `CAPTURE_ATTRIBUTE` (saves customer answers straight into Contact CRM custom fields)
  - `RAZORPAY_LINK` (triggers automated payment link dispatch)
  - `ASSIGN_AGENT` (hands off directly to a human teammate)

---

### 2.7 Official Meta Template Builder (`/dashboard/templates`)
- **Direct Meta Graph API Sync:** Create, inspect, and sync `MARKETING`, `UTILITY`, and `AUTHENTICATION` templates directly with Meta (`APPROVED`, `PENDING`, `REJECTED`, `PAUSED` status synced live via webhooks and manual sync).
- **Live WhatsApp Preview:** Preview headers (text, image, video, document), body variables (`{{1}}`), footers, quick-reply buttons, and URL/phone CTA buttons before submitting to Meta.

---

### 2.8 Contact CRM & Smart Segments (`/dashboard/contacts`)
- **Unified Multi-Tenant CRM:** E.164 normalized mobile numbers (`Verified Phone Format`), names, emails, opt-in/opt-out flags, conversation history, tags, and dynamic JSON `customFields` (rendered with clean human labels & readable dates).
- **Bulk CSV Import & Export:** Fast bulk contact ingestion with validation and deduplication per organization.
- **Saved Smart Segments (`/api/v1/contacts/segments`):** Filter contacts by tags, opt-in state, source, custom attributes, or lead temperature (`HOT_LEAD`, `WARM_LEAD`) and save reusable audience segments for instant broadcasting and drip enrollment.

---

### 2.9 Analytics, Click-to-WhatsApp Ads (CTWA) & Meta CAPI (`/dashboard/analytics`)
- **Executive Messaging Analytics:** Real-time KPIs (sent, delivered, read, failed, reply rates), 7-day / 30-day interactive volume trend charts, and campaign-by-campaign conversion tables.
- **Click-to-WhatsApp Ads (CTWA) Attribution:** Tracks leads arriving from Facebook & Instagram Click-to-WhatsApp Ads (respecting agent phone masking).
- **Meta Conversions API (CAPI) Feedback Loop (`POST /api/v1/analytics/ctwa/conversion`):** Fire `Lead`, `QualifiedLead`, or `Purchase` conversion events (with INR value) back to Meta Ads so Meta's ad algorithm optimizes for actual buyers instead of raw clicks.

---

### 2.10 Store, ERP & Developer Integrations (`/dashboard/settings`, `/api-docs`)
- **Built-In Store & ERP Webhook Connectors (`/api/v1/connectors`):** Pre-structured connectors with live test dispatch for **Shopify**, **WooCommerce**, **Miracle Accounting ERP**, **IndiaMART**, and **Razorpay** (all external URLs verified via DNS-rebinding-proof SSRF checks).
- **Scoped REST API Keys (`/api/v1/api-keys`):** Issue `cvz_live_...` keys with fine-grained permission scopes (`ApiKeyScope`), CIDR IP allowlists, per-key rate limits, and instant revocation.
- **Interactive Swagger / OpenAPI Docs:** Available at `/api-docs` (website) and `/api/docs` (API) for developers integrating custom CRMs, ERPs, or billing systems.

---

### 2.11 Prepaid Wallet, Subscriptions, Team RBAC & Account Security (`/dashboard/billing`, `/dashboard/settings`)
- **Prepaid Messaging Wallet (Integer Paise Precision):** All balances, Meta conversation costs, and GST calculations use exact integer paise (`100 paise = ₹1.00`) inside atomic database transactions (`$transaction`) with full audit ledger history.
- **Transparent Meta Rate Card:** Tracks wholesale vs. sell rates across Meta's 4 categories (`Marketing`, `Utility`, `Authentication`, `Service` at ₹0 within 24h window).
- **Subscription Tiers & Usage Metering:** Supports `STARTER`, `GROWTH`, and `ENTERPRISE` plans with live monthly allowance bars (WhatsApp accounts, seats, contacts, monthly messages) and Razorpay checkout/wallet top-up verification flows.
- **5-Tier Workspace RBAC:** `ORG_OWNER`, `ORG_ADMIN`, `MANAGER`, `AGENT`, `VIEWER` — enforced independently on every backend endpoint.
- **Account Security Center (`/dashboard/settings?tab=security`):**
  - RFC 6238 **TOTP 2-Step Verification** (Google Authenticator / Authy) + 8 single-use hashed recovery codes + organization-wide `requireTwoFactor` enforcement.
  - **Active Sessions & Device Management** (view/revoke any logged-in browser/device).
  - **Security Audit Logs** (login, 2FA, API key, role, and password history).

---

### 2.12 Super Admin Control Plane (`/admin/*`)
Isolated on its own `SameSite=Strict` cookie session (`cvz_admin_access` / `cvz_admin_refresh`) for platform operators:
- **Executive Platform Dashboard (`/admin`):** Platform-wide MRR, tenant counts, Meta wholesale cost vs. margin, message throughput, and system telemetry.
- **Tenant & Organization Management (`/admin/organizations`):** Full drill-down per client (WABAs, templates, team members, wallet ledger, 30-day Meta cost), instant **Suspend / Restore** across API + workers + webhooks, **Custom Billing Rates**, **Manual Wallet Credit/Debit**, and **Verified Sender** cap management.
- **Global Governance:** Manage all **Users** (`/admin/users`), **WhatsApp Numbers** (`/admin/whatsapp`), **Templates** (`/admin/templates`), **Billing & Plans** (`/admin/billing`), **System Health & Settings** (`/admin/system`), and immutable **Audit Logs** (`/admin/audit-logs`).

---

### 2.13 Public Marketing Website & Free SEO Growth Tools (`/*`)
Built as a dedicated Next.js SEO engine (`apps/website`) with dynamic `sitemap.xml`, `robots.txt`, `llms.txt`, JSON-LD structured data, OpenGraph cards, and a GDPR/DPDP Cookie Consent banner:
- **Core Product Pages:** `/`, `/features`, `/pricing`, `/whatsapp-automation`, `/bulk-messaging`, `/shared-inbox`, `/templates`, `/api-docs`, `/about`, `/contact`, `/register`, `/login`.
- **Legal & Trust Pages:** `/privacy`, `/terms`, `/acceptable-use`.
- **Interactive Free Tools (`/tools/*`):**
  1. **WhatsApp Business API Pricing Calculator (2026)** (`/tools/whatsapp-pricing-calculator`)
  2. **Free WhatsApp Click-to-Chat (`wa.me`) Link Generator** (`/tools/whatsapp-link-generator`)
  3. **Free WhatsApp QR Code & Printable Poster Generator** (`/tools/whatsapp-qr-code-generator`)
- **Competitor Comparison Pages (`/compare/*`):** Wati, AiSensy, Interakt, and Gallabox alternatives.
- **Integration Landing Guides (`/integrations/*`):** Miracle ERP, IndiaMART, Shopify, WooCommerce, Razorpay, TallyPrime, and Zoho CRM.

---

## 3. End-to-End Business Workflow Example

1. **Lead Discovery:** A buyer clicks a Facebook/Instagram Click-to-WhatsApp Ad (CTWA) or scans a store QR poster and texts *"What is the price of your package?"*.
2. **Instant AI Qualification (Text):** CONVOZA's default **TalkNex AI Chatbot** answers in `<2s` in the customer's language (Hindi/Hinglish/Gujarati/English) grounded strictly in your uploaded **Business Training Docs** — and checks live Shopify/WooCommerce/ERP APIs if they ask about an order.
3. **Seamless Escalation to Voice Call:** If the buyer wants a detailed walkthrough or prefers speaking, an agent (or automation) requests WhatsApp Call Permission and clicks **`Call with TalkNex AI`** (or **`Call on WhatsApp`** for a human agent). TalkNex calls them directly on WhatsApp with **5-Stage Neural Voice Isolation** so they can speak softly even inside a noisy metro or office.
4. **Automatic CRM Sync & Payment:** The moment the call finishes (`<1–2s` instant Meta hangup), CONVOZA auto-tags the lead (`HOT_LEAD`), saves their extracted name/email/company & full call summary into Shared Inbox, lets the agent send a 1-click **Razorpay UPI Payment Link** right in chat, and fires a **`Purchase` event to Meta CAPI**.
5. **Lifecycle Retention:** Non-buyers are enrolled in an automated **Drip Sequence** (`stopOnReply`) or retargeted with 1-click **`READ_NOT_REPLIED`** broadcast follow-ups.

---

## 4. Security, Privacy & Reliability Architecture

| Layer | Implemented Safeguard |
|---|---|
| **Authentication & Sessions** | `HttpOnly`, `Secure`, `SameSite=Lax` (Workspace) / `SameSite=Strict` (Super Admin) cookies; zero JWTs in `localStorage`; `15m` access tokens + `7d` rotating refresh tokens with `familyId` theft-reuse revocation; signed double-submit `X-CSRF-Token`. |
| **Passwords & 2FA** | Argon2id password hashing (with automatic upgrade from legacy bcrypt) + RFC 6238 TOTP 2FA + 8 single-use hashed recovery codes. |
| **Bot & Abuse Defense** | Cloudflare Turnstile (with signed WebCrypto Proof-of-Work fallback), distributed Redis `7.4` composite rate limiters (anonymous public `120/min`, authenticated per-user `600/min`, login brute-force penalty boxes). |
| **Tenant & Data Isolation** | Mandatory `TenantGuard` scoping every query to verified `organizationId`; server-side `maskAgentPhones` on REST & Socket.IO (`org_<id>_masked`); CWE-1236 formula-injection protection on CSV exports. |
| **Secrets & Network Defense** | Versioned `v1:` HKDF + `AES-256-GCM` encryption at rest for Meta tokens, API keys, and bridge secrets; DNS-rebinding-proof `assertSafeExternalUrlResolved()` SSRF validation; mutual `HMAC-SHA256` + 5m timestamp + single-use Redis nonce verification on CONVOZA ↔ TalkNex bridge & Meta webhooks. |
| **Disaster Recovery** | Automated 6-hourly `AES-256-CBC` (PBKDF2-200k) encrypted PostgreSQL dumps (`/opt/ess-dr-backup/ess-backup-r2.sh` + tested restore script `ess-restore-r2.sh`) with zero-code Cloudflare R2 off-site sync support. |

---

## 5. Live Production Readiness Matrix (Honest Status)

| Capability Area | Code & Engine Status | Live Production Config Status |
|---|---|---|
| Official Meta WhatsApp Messaging, Templates, Coexistence & Webhooks | **100% Built & Verified** | **LIVE** (Meta App `4558736907726599` Approved & Published) |
| Shared Team Inbox, Routing, Quick Replies, CSAT, Drip, Retargeting, Bot Flows, Contacts, Analytics | **100% Built & Verified** | **LIVE** (`https://convoza.emperorsmartsolutions.com`) |
| TalkNex Unified AI Brain (Chat + 1-Click Auto-Provisioning + Shared Training Docs + Live API Lookups) | **100% Built & Verified** | **LIVE** (HMAC-signed bridge active) |
| Native Meta WhatsApp AI & Human Calling + 5-Stage ₹0/min Neural Voice Isolation | **100% Built & Verified** | **LIVE** (`81/81` pytest, `6/6` real-speech metro/whisper/crosstalk benchmarks passed) |
| Razorpay Live Wallet Top-Ups, Plan Subscriptions & In-Chat Payment Links | **100% Built in Code** | **Pending Live Keys** (paste `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` in `.env.production`) |
| Transactional Emails (Password Reset, Team Invites, Invoice Receipts) | **100% Built in Code** | **Pending Live SMTP** (paste `SMTP_*` / Resend / SES credentials) |
| Off-Site Cloudflare R2 Encrypted DR Backups | **100% Built & Tested Locally** | **Pending R2 Keys** (paste `R2_*` keys into `/root/backups/.dr-backup.env`) |
| Commercial SLA Voice TTS/STT & Indian `+91` PSTN SIP Calling | **100% Built in Code** | **Pending Credits / Trunk** (currently running free-tier Groq Whisper + Edge Neural TTS; top up Sarvam/Deepgram/Azure & connect Tata/Airtel SIP trunk for non-WhatsApp phone calls) |

---

## 6. Monorepo & Documentation Index

- **Applications (`apps/`):**
  - `apps/api` — NestJS 10 REST API, Socket.IO `/inbox` Gateway, Prisma ORM (`:4000`)
  - `apps/dashboard` — Multi-Tenant Customer Dashboard (`:3001`, routed at `/dashboard`)
  - `apps/admin` — Isolated Super Admin Control Plane (`:3002`, routed at `/admin`)
  - `apps/website` — Public Marketing Site, SEO Tools, Comparisons & Guides (`:3000`, routed at `/`)
- **Background Workers (`workers/`):** `message-worker`, `campaign-worker`, `webhook-worker`
- **Shared Packages (`packages/`):** `@convoza/shared-types`, `@convoza/configuration`, `@convoza/validation`, `@convoza/ui`
- **Additional Technical Docs (`docs/`):**
  - [PORTALS-LOGIN-AND-REDIRECTS.md](./PORTALS-LOGIN-AND-REDIRECTS.md) — Complete portal URLs, post-login workspace/admin shortcuts, safe `?next=` deep-link redirect flow & session isolation
  - [00-MEMORY-MAP.md](./00-MEMORY-MAP.md) — Authoritative module, route, and invariant map
  - [02-ARCHITECTURE-AND-DATA.md](./02-ARCHITECTURE-AND-DATA.md) & [architecture.md](./architecture.md) — System topology & data flows
  - [database.md](./database.md) — PostgreSQL schema, indexes & pooling
  - [api-reference.md](./api-reference.md) — REST API catalog
  - [meta-integration.md](./meta-integration.md) — Meta Embedded Signup, Coexistence & Cloud API details
  - [security.md](./security.md) — Threat model, crypto & RBAC design
  - [deployment.md](./deployment.md) & [06-DISASTER-RECOVERY-RUNBOOK.md](./06-DISASTER-RECOVERY-RUNBOOK.md) — Production rollout & encrypted DR restore procedures
  - [04-DECISIONS-AND-FIX-LOG.md](./04-DECISIONS-AND-FIX-LOG.md) — Architecture Decisions (ADRs) & regression fix ledger
