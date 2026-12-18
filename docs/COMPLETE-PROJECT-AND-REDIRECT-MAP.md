# CONVOZA — Complete Project Documentation & Every-Page Redirect Map

> **Project:** CONVOZA (Official Meta WhatsApp Business Cloud API Automation, AI Chatbot, Shared Team Inbox & Native WhatsApp AI Voice Calling SaaS)  
> **Owner:** Emperor Smart Solutions (`Meta Business ID: 1015715961606549` • Approved Meta App `CONVOZA`, App ID `4558736907726599`)  
> **Production Base URL:** `https://convoza.emperorsmartsolutions.com`  
> **Companion AI Brain & Voice Engine:** TalkNex (`https://talknex.emperorsmartsolutions.com`)  
> **Last Verified Against Codebase:** `2026-12-17`

---

## 1. Project Architecture Overview

**CONVOZA** is a multi-tenant TypeScript monorepo composed of **4 web/API applications**, **3 standalone background workers**, **4 shared workspace packages**, and an **Nginx Edge Reverse Proxy** unifying all portals cleanly under one domain (`https://convoza.emperorsmartsolutions.com`).

```mermaid
flowchart TB
    Browser["Visitor / Customer / Super Admin Browser"] --> Edge["Nginx Reverse Proxy (:80 / :443)<br/>Real-IP Unwrap • Security Headers • Edge Rate Limits"]

    Edge -->|"/" (default)| Website["apps/website (:3000)<br/>Marketing Site, Free Tools, SEO & /login"]
    Edge -->|"/dashboard & /dashboard/*"| Dashboard["apps/dashboard (:3001)<br/>Customer Workspace Portal"]
    Edge -->|"/dashboard-assets/*"| Dashboard
    Edge -->|"/admin & /admin/*"| Admin["apps/admin (:3002)<br/>Isolated Super Admin Control Plane"]
    Edge -->|"/admin-assets/*"| Admin
    Edge -->|"/api/* & /socket.io/* & /inbox"| API["apps/api (:4000)<br/>NestJS 10 REST API + Socket.IO Gateway"]

    API <--> PG["PostgreSQL 16<br/>Multi-Tenant Data + Transactional Outbox"]
    API <--> Redis["Redis 7.4<br/>Rate Limits, Nonces, Sessions & Cache"]
    PG <--> Workers["workers/*<br/>message-worker • campaign-worker • webhook-worker"]
    API <-->|"Official Graph API + WebRTC"| Meta["Meta WhatsApp Cloud API"]
    API <-->|"HMAC-SHA256 Signed Bridge"| TalkNex["TalkNex Unified AI Brain & 48kHz Voice Engine"]
```

### Core Platform Capabilities (Summary)
- **Official WhatsApp Onboarding & Coexistence:** Meta Embedded Signup (QR Coexistence keeping the WhatsApp Business mobile app active simultaneously, or Dedicated Cloud API) + multi-number switcher across Inbox, Campaigns, and Single Message.
- **Real-Time Shared Team Inbox:** 3-column Socket.IO inbox, `ROUND_ROBIN` / `LEAST_BUSY` assignment, Business Hours out-of-office, `/quick-replies`, internal notes, 24-hour window guardrails, 1-tap CSAT, Catalog Cart ingestion, In-Chat Razorpay UPI Payment Links, and server-side Agent Phone Masking (`+91 •••• ••1080`).
- **TalkNex Unified AI Brain (`TALKNEX_BRAIN`):** 1-click auto-provisioning, single ON/OFF autopilot toggle, shared Chat + Voice business training docs (`pgvector` Hybrid RAG + Redis cache), Live Reply Playground, and real-time Shopify/WooCommerce/REST order lookups.
- **Native Meta WhatsApp AI & Human Voice Calling:** Browser WebRTC softphone + autonomous multilingual TalkNex AI caller (Hindi, Hinglish, Gujarati, English) with 5-stage ₹0/min Neural Voice Isolation (`RNNoise 48kHz` + `Silero VAD v5 ONNX` + `Soft AGC` + `DCT-II MFCC` caller voiceprint lock), `<1–2s` instant dual Meta+TalkNex hangup, full call summary/transcript drawer, and auto-CRM lead enrichment.
- **Bulk Campaigns, Smart Retargeting & Drip Sequences:** PostgreSQL transactional outbox (`FOR UPDATE SKIP LOCKED`, up to 50 msg/sec/number), 1-click Broadcast Retargeting (`READ_NOT_REPLIED`, `DELIVERED_NOT_READ`, `CLICKED_BUTTON`, `FAILED_RETRYABLE`), Meta `#131049` `+24h` retry, Multi-Step Drip Sequences (`stopOnReply`), and Interactive Bot Flows.
- **Security Fortress & Billing:** Dual-surface `HttpOnly` cookie sessions (`SameSite=Lax` workspace vs. `SameSite=Strict` admin) + CSRF, Argon2id, RFC 6238 TOTP 2FA, Redis rate limits, `AES-256-GCM` secret encryption, DNS-rebinding SSRF guard, integer-paise prepaid wallet ledger, and 6-hourly encrypted DR backups.

---

## 2. Edge Nginx Routing & Asset Rewrite Rules (`infrastructure/nginx/nginx.conf`)

All traffic enters through a single domain and is routed by path prefix:

| Incoming Path Pattern | Upstream Target | Rewrite / Special Behavior |
| :--- | :--- | :--- |
| `/health` | Edge Nginx | Direct `200 OK` (`CONVOZA Edge Nginx Healthy`) |
| `^/api/v1/auth/(login\|register\|forgot-password\|reset-password\|2fa/verify-login)$` | `convoza_api` (`api:4000`) | Strict auth rate limit (`12r/m`, `burst=10`, HTTP `429`) |
| `/api/v1/webhooks/` | `convoza_api` (`api:4000`) | High-burst webhook limit (`250r/s`, `burst=200`) for Meta/TalkNex/Razorpay |
| `/api/` | `convoza_api` (`api:4000`) | Standard API limit (`100r/s`, `burst=50`, `60s` timeout) |
| `/socket.io/` and `/inbox` | `convoza_api` (`api:4000`) | WebSocket `Upgrade` / `Connection: upgrade` (`86400s` keepalive) |
| `/dashboard-assets/*` | `convoza_dashboard` (`dashboard:3001`) | Rewrites `/dashboard-assets(/.*)` → `$1` (serves Dashboard Next.js `_next/static/*`) |
| `/dashboard` and `/dashboard/*` | `convoza_dashboard` (`dashboard:3001`) | Customer Multi-Tenant Workspace Portal |
| `/admin-assets/*` | `convoza_admin` (`admin:3002`) | Rewrites `/admin-assets(/.*)` → `$1` (serves Admin Next.js `_next/static/*`) |
| `/admin` and `/admin/*` | `convoza_admin` (`admin:3002`) | Isolated Super Admin Control Plane |
| `/` *(all other paths)* | `convoza_website` (`website:3000`) | Public Marketing Website, Free Tools, Comparisons, Integration Guides & `/login` |

---

## 3. Public Marketing Website (`apps/website` — Port `3000`)

### 3.1 Core Static & Auth Pages (18 Routes + 3 SEO Feeds)

| Page Route | Live URL | Access | Purpose & Redirect Behavior |
| :--- | :--- | :--- | :--- |
| `/` | `https://convoza.emperorsmartsolutions.com/` | Public | Homepage (`Get Started` → `/register`, `Login` → `/login`; signed-in users see `Open Dashboard` → `/dashboard` and Super Admins see `Admin Console` → `/admin`) |
| `/features` | `https://convoza.emperorsmartsolutions.com/features` | Public | Complete platform feature overview |
| `/pricing` | `https://convoza.emperorsmartsolutions.com/pricing` | Public | Interactive volume calculator, Starter/Growth/Enterprise tiers (`Yearly` / `Monthly`) & FAQ |
| `/whatsapp-automation` | `https://convoza.emperorsmartsolutions.com/whatsapp-automation` | Public | Automation & AI Chatbot solution page |
| `/bulk-messaging` | `https://convoza.emperorsmartsolutions.com/bulk-messaging` | Public | High-throughput bulk broadcast & retargeting page |
| `/shared-inbox` | `https://convoza.emperorsmartsolutions.com/shared-inbox` | Public | Multi-agent Shared Team Inbox & routing showcase |
| `/templates` | `https://convoza.emperorsmartsolutions.com/templates` | Public | Meta WhatsApp Template library & approval guide |
| `/tools` | `https://convoza.emperorsmartsolutions.com/tools` | Public | Directory of all 4 free WhatsApp business tools |
| `/compare` | `https://convoza.emperorsmartsolutions.com/compare` | Public | Directory of all 8 competitor comparison pages |
| `/integrations` | `https://convoza.emperorsmartsolutions.com/integrations` | Public | Directory of all 10 ERP/CRM/store integration guides |
| `/api-docs` | `https://convoza.emperorsmartsolutions.com/api-docs` | Public | Public REST API & webhook developer documentation |
| `/about` | `https://convoza.emperorsmartsolutions.com/about` | Public | About CONVOZA & Emperor Smart Solutions |
| `/contact` | `https://convoza.emperorsmartsolutions.com/contact` | Public | Contact form (protected by Turnstile/PoW), phone `tel:+916354351080`, WhatsApp `wa.me/916354351080`, Google Maps link |
| `/login` | `https://convoza.emperorsmartsolutions.com/login` | Public | **Website Workspace Sign-In:** Supports optional `?next=/dashboard/...`. On password login (or 2FA verify), redirects via `buildDashboardRedirectUrl()` to **`/dashboard` (or safe `?next=`) with `?orgId=...&orgName=...` handoff** (local port `3000` automatically routes to `:3001/dashboard`). |
| `/register` | `https://convoza.emperorsmartsolutions.com/register` | Public | **New Workspace Sign-Up:** Creates account + organization, sets `HttpOnly` session cookie, and redirects via `buildDashboardRedirectUrl()` straight to **`/dashboard?orgId=...&orgName=...`**. |
| `/privacy` | `https://convoza.emperorsmartsolutions.com/privacy` | Public | Privacy Policy (Cookies, Razorpay, Meta, India DPDP) |
| `/terms` | `https://convoza.emperorsmartsolutions.com/terms` | Public | Terms & Conditions |
| `/acceptable-use` | `https://convoza.emperorsmartsolutions.com/acceptable-use` | Public | Anti-Spam & WhatsApp Acceptable Use Policy |
| `/sitemap.xml`, `/robots.txt`, `/llms.txt` | `https://convoza.emperorsmartsolutions.com/sitemap.xml` | Public | Auto-generated SEO sitemap, crawler rules & AI discovery file |

### 3.2 All 4 Free Interactive Tool Pages (`/tools/[slug]`)

| Slug | Live URL | Tool Name |
| :--- | :--- | :--- |
| `whatsapp-pricing-calculator` | `https://convoza.emperorsmartsolutions.com/tools/whatsapp-pricing-calculator` | WhatsApp Business API Pricing Calculator (2026) |
| `whatsapp-link-generator` | `https://convoza.emperorsmartsolutions.com/tools/whatsapp-link-generator` | Free WhatsApp Click-to-Chat (`wa.me`) Link Generator |
| `whatsapp-qr-code-generator` | `https://convoza.emperorsmartsolutions.com/tools/whatsapp-qr-code-generator` | Free WhatsApp QR Code & Printable Poster Generator |
| `whatsapp-chat-widget-generator` | `https://convoza.emperorsmartsolutions.com/tools/whatsapp-chat-widget-generator` | Free WhatsApp Website Chat Widget Generator |

### 3.3 All 8 Competitor Comparison Pages (`/compare/[slug]`)

| Slug | Live URL | Comparison |
| :--- | :--- | :--- |
| `wati-alternative` | `https://convoza.emperorsmartsolutions.com/compare/wati-alternative` | CONVOZA vs. Wati |
| `aisensy-alternative` | `https://convoza.emperorsmartsolutions.com/compare/aisensy-alternative` | CONVOZA vs. AiSensy |
| `interakt-alternative` | `https://convoza.emperorsmartsolutions.com/compare/interakt-alternative` | CONVOZA vs. Interakt |
| `gallabox-alternative` | `https://convoza.emperorsmartsolutions.com/compare/gallabox-alternative` | CONVOZA vs. Gallabox |
| `doubletick-alternative` | `https://convoza.emperorsmartsolutions.com/compare/doubletick-alternative` | CONVOZA vs. DoubleTick |
| `gupshup-alternative` | `https://convoza.emperorsmartsolutions.com/compare/gupshup-alternative` | CONVOZA vs. Gupshup |
| `respond-io-alternative` | `https://convoza.emperorsmartsolutions.com/compare/respond-io-alternative` | CONVOZA vs. Respond.io |
| `sleekflow-alternative` | `https://convoza.emperorsmartsolutions.com/compare/sleekflow-alternative` | CONVOZA vs. SleekFlow |

### 3.4 All 10 Integration Landing Guides (`/integrations/[slug]`)

| Slug | Live URL | Integration Guide |
| :--- | :--- | :--- |
| `miracle-erp` | `https://convoza.emperorsmartsolutions.com/integrations/miracle-erp` | Miracle Accounting ERP |
| `indiamart` | `https://convoza.emperorsmartsolutions.com/integrations/indiamart` | IndiaMART Lead Sync |
| `shopify` | `https://convoza.emperorsmartsolutions.com/integrations/shopify` | Shopify Store |
| `woocommerce` | `https://convoza.emperorsmartsolutions.com/integrations/woocommerce` | WooCommerce (WordPress) |
| `razorpay` | `https://convoza.emperorsmartsolutions.com/integrations/razorpay` | Razorpay Payments |
| `tally-prime` | `https://convoza.emperorsmartsolutions.com/integrations/tally-prime` | TallyPrime GST & Ledger |
| `zoho-crm` | `https://convoza.emperorsmartsolutions.com/integrations/zoho-crm` | Zoho CRM |
| `leadsquared` | `https://convoza.emperorsmartsolutions.com/integrations/leadsquared` | LeadSquared CRM |
| `hubspot` | `https://convoza.emperorsmartsolutions.com/integrations/hubspot` | HubSpot CRM |
| `google-sheets` | `https://convoza.emperorsmartsolutions.com/integrations/google-sheets` | Google Sheets Automation |

---

## 4. Customer Workspace Dashboard (`apps/dashboard` — Port `3001`)

### 4.1 Root & Authentication Redirects

| Route | Live URL | Exact Redirect / Behavior |
| :--- | :--- | :--- |
| `/` *(Dashboard app root)* | `http://localhost:3001/` | **Server Redirect (`307`):** Both `apps/dashboard/next.config.js` and `apps/dashboard/src/app/page.tsx` redirect `/` → **`/dashboard`**. |
| `/dashboard/login` | `https://convoza.emperorsmartsolutions.com/dashboard/login` | **Workspace Sign-In:** Accepts optional `?next=/dashboard/...`. After password login (and optional 2FA TOTP verification), validates `?next=` via `resolveSafePostLoginPath(rawNext, 'dashboard')` and redirects to the **exact requested shortcut** (or **`/dashboard`** by default). `"Create account →"` links to `${getWebsiteUrl()}/register`. |
| *Any `/dashboard/*` while logged out or `401/403`* | e.g., `/dashboard/inbox?filter=unread` | **Guard Redirect:** `DashboardLayout` and `apiFetch` preserve the full path + query string via `buildLoginRedirectWithNext()` → **`/dashboard/login?next=%2Fdashboard%2Finbox%3Ffilter%3Dunread`**. |
| *User clicks Sign Out (`TopNav`)* | Any `/dashboard/*` page | Revokes server session via `POST /api/v1/auth/logout`, clears local UI state, and redirects to **`/dashboard/login`**. |

### 4.2 Every Authenticated Workspace Page (Ordered by Sidebar Hierarchy)

| Sidebar Group | Page Name | Route & Live URL | Key In-Page Links & Redirects |
| :--- | :--- | :--- | :--- |
| **CORE** | **Dashboard Overview** | `/dashboard` (`https://convoza.emperorsmartsolutions.com/dashboard`) | Clickable KPI cards & shortcuts → `/dashboard/inbox`, `/dashboard/campaigns`, `/dashboard/contacts`, `/dashboard/whatsapp`, `/dashboard/automations` |
| **CORE** | **Shared Team Inbox** | `/dashboard/inbox` (`https://convoza.emperorsmartsolutions.com/dashboard/inbox`) | Live multi-number filter pills (`?phoneNumberId=`), 1-click Human WhatsApp Call & TalkNex AI Call, Send Approved Template, Request Payment Link |
| **CORE** | **AI Chatbot** | `/dashboard/automations` (`https://convoza.emperorsmartsolutions.com/dashboard/automations`) | Tab #1 default (`AI Chatbot` powered by TalkNex AI), embedded `Voice & Prompt Settings` drawer, `Business Training Docs`, `Live AI Playground`, `Live Order Lookups`, `Rule Flows`, `Interactive Bot Flows` |
| **CORE** | **Bulk Campaigns** | `/dashboard/campaigns` (`https://convoza.emperorsmartsolutions.com/dashboard/campaigns`) | Supports `?new=true` (triggered from TopNav `+ New Broadcast` button), 1-click Broadcast Retargeting, links to `/dashboard/templates` & `/dashboard/contacts` |
| **CORE** | **Drip Sequences** | `/dashboard/sequences` (`https://convoza.emperorsmartsolutions.com/dashboard/sequences`) | Multi-step WhatsApp nurture builder (`stopOnReply`), contact/segment enrollment |
| **CORE** | **Single Message** | `/dashboard/messages` (`https://convoza.emperorsmartsolutions.com/dashboard/messages`) | Fast individual template/session message sender synced with active WhatsApp number |
| **CORE** | **Template Builder** | `/dashboard/templates` (`https://convoza.emperorsmartsolutions.com/dashboard/templates`) | Create, preview & sync official Meta templates |
| **MANAGEMENT** | **Contacts & Lists** | `/dashboard/contacts` (`https://convoza.emperorsmartsolutions.com/dashboard/contacts`) | Verified E.164 CRM, CSV import/export, Tags, Custom Attributes & Saved Smart Segments |
| **MANAGEMENT** | **WhatsApp Numbers** | `/dashboard/whatsapp` (`https://convoza.emperorsmartsolutions.com/dashboard/whatsapp`) | Connected Numbers tab, Official Meta Embedded Signup (+ Coexistence QR) popup, Manual Credentials drawer |
| **MANAGEMENT** | **Voice Calls** | `/dashboard/calls` (`https://convoza.emperorsmartsolutions.com/dashboard/calls`) | Inbound/outbound call history, Lead Temperature filter, Call Details & Full Transcript Drawer, CSV Export (`/api/v1/calls/export`), `AI Pitch & Training` drawer |
| **INSIGHTS** | **Analytics & CTWA** | `/dashboard/analytics` (`https://convoza.emperorsmartsolutions.com/dashboard/analytics`) | 7d/30d delivery trends, campaign metrics, CTWA attribution & Meta CAPI conversion firing |
| **SYSTEM** | **Billing & Quota** | `/dashboard/billing` (`https://convoza.emperorsmartsolutions.com/dashboard/billing`) | Prepaid INR Paise wallet ledger, Razorpay top-up & subscription upgrades, usage bars & GST invoices |
| **SYSTEM** | **Team & Security** | `/dashboard/settings` (`https://convoza.emperorsmartsolutions.com/dashboard/settings`) | Supports `?tab=security` (2FA TOTP, Recovery Codes, Active Sessions, Security Logs), Team RBAC, Agent Phone Masking, Business Hours, Store/ERP Connectors & API Keys |

### 4.3 Global TopNav & Sidebar Utility Links (`apps/dashboard`)

| UI Element | Redirect Destination |
| :--- | :--- |
| Brand Logo (`Sidebar`) | `/dashboard` |
| Active WhatsApp Number Pill (`TopNav`) | Inline live switcher across all connected numbers (plus `Manage Numbers` → `/dashboard/whatsapp`) |
| `API Docs` button (`TopNav`) | `${getWebsiteUrl()}/api-docs` |
| `+ New Broadcast` CTA (`TopNav`) | `/dashboard/campaigns?new=true` |
| Notification Bell items (`TopNav`) | `/dashboard/inbox` |
| Profile Menu items (`TopNav`) | `/dashboard/settings` • `/dashboard/billing` • `/dashboard/whatsapp` • Sign Out → `/dashboard/login` |
| Bottom WhatsApp Status Card (`Sidebar`) | `/dashboard/whatsapp` |

---

## 5. Super Admin Control Plane (`apps/admin` — Port `3002`)

### 5.1 Root & Authentication Redirects

| Route | Live URL | Exact Redirect / Behavior |
| :--- | :--- | :--- |
| `/` *(Admin app root)* | `http://localhost:3002/` | **Server Redirect (`307`):** Both `apps/admin/next.config.js` and `apps/admin/src/app/page.tsx` redirect `/` → **`/admin`**. |
| `/admin/login` | `https://convoza.emperorsmartsolutions.com/admin/login` | **Super Admin Sign-In:** Sends `x-auth-surface: admin` and enforces `user.isSuperAdmin === true`. After password + optional 2FA verification, validates `?next=` via `resolveSafePostLoginPath(rawNext, 'admin')` and routes to the **exact requested admin route** (or **`/admin`** by default). |
| *Any `/admin/*` while logged out or non-SuperAdmin (`401/403`)* | e.g., `/admin/audit-logs` | **Guard Redirect:** `AdminLayout` and `adminFetch` preserve the full path + query via `buildLoginRedirectWithNext()` → **`/admin/login?next=%2Fadmin%2Faudit-logs`**. |
| *Admin clicks Sign Out (`AdminLayout`)* | Any `/admin/*` page | Calls `adminLogout()` (`POST /api/v1/auth/logout` with `x-auth-surface: admin`) and redirects to **`/admin/login`**. |
| *Admin clicks `Open User Dashboard` (`AdminLayout`)* | Header button | Routes to `/dashboard` (or `:3001/dashboard` on local dev). |

### 5.2 Every Authenticated Super Admin Page

| Page Name | Route & Live URL | Purpose & Redirect Notes |
| :--- | :--- | :--- |
| **Executive Overview** | `/admin` (`https://convoza.emperorsmartsolutions.com/admin`) | Platform-wide KPIs, MRR, Meta wholesale cost vs. margin & telemetry |
| **Organizations** | `/admin/organizations` (`https://convoza.emperorsmartsolutions.com/admin/organizations`) | Tenant search, drill-down, suspend/restore, custom billing rates, wallet credit/debit & verified sender toggles *(clears stale query filters via `router.replace('/admin/organizations')`)* |
| **Users** | `/admin/users` (`https://convoza.emperorsmartsolutions.com/admin/users`) | Global platform user directory, status, last login IP & role flags |
| **WhatsApp Accounts** | `/admin/whatsapp` (`https://convoza.emperorsmartsolutions.com/admin/whatsapp`) | Cross-tenant WABA & phone number oversight |
| **Templates** | `/admin/templates` (`https://convoza.emperorsmartsolutions.com/admin/templates`) | Cross-tenant Meta template status review |
| **Billing & Plans** | `/admin/billing` (`https://convoza.emperorsmartsolutions.com/admin/billing`) | Subscription plan editor, Meta rate card sync & platform billing |
| **System Health & Settings** | `/admin/system` (`https://convoza.emperorsmartsolutions.com/admin/system`) | Global platform settings, anti-spam lists & system diagnostics |
| **Audit Logs** | `/admin/audit-logs` (`https://convoza.emperorsmartsolutions.com/admin/audit-logs`) | Immutable security & administrative audit log viewer |

---

## 6. Backend API, Webhooks & Real-Time Channels (`apps/api` — Port `4000`)

| Endpoint Prefix | Purpose | Auth / Protection |
| :--- | :--- | :--- |
| `GET /api/v1/health` | API, DB & Redis liveness check | Public |
| `/api/docs` | Interactive Swagger / OpenAPI specification | Public / Local |
| `/api/v1/auth/*` | Login, Register, Refresh, Logout, CSRF, Bot-Challenge, Forgot/Reset Password, TOTP 2FA, Active Sessions | `HttpOnly` Cookie + CSRF + Edge & Redis Rate Limits |
| `/api/v1/organizations/*` | Workspace settings, team members, roles, phone masking, business hours, routing mode | JWT + `TenantGuard` + `RolesGuard` |
| `/api/v1/whatsapp/*` | Embedded Signup callback, Coexistence, connected numbers, manual WABA linking | JWT + `TenantGuard` |
| `/api/v1/inbox/*` | Conversations (`?phoneNumberId=`), messages, notes, `/quick-replies`, `/payment-links` | JWT + `TenantGuard` + Server-side Phone Masking |
| `/api/v1/ai-agent/*` & `/api/v1/talknex/*` | Default `TALKNEX_BRAIN` autopilot config, 1-click auto-provision, Voice & Prompt Studio, Live Playground, Lookup Tools | JWT + `TenantGuard` (+ HMAC-SHA256 outbound bridge) |
| `/api/v1/calls/*` | Call logs, `/readiness/:conversationId`, `/:id` detail/transcript, `/export` CSV, `/routing/:phoneId`, outbound/answer/hangup | JWT + `TenantGuard` |
| `/api/v1/campaigns/*`, `/api/v1/messages/*`, `/api/v1/sequences/*`, `/api/v1/bot-flows/*`, `/api/v1/automations/*` | Bulk broadcasts, `/campaigns/retarget`, single messages, drip sequences, interactive flows & keyword rules | JWT + `TenantGuard` + `SpamShieldService` |
| `/api/v1/templates/*`, `/api/v1/contacts/*`, `/api/v1/analytics/*`, `/api/v1/connectors/*`, `/api/v1/billing/*`, `/api/v1/api-keys/*` | Meta templates, E.164 CRM & `/contacts/segments`, CTWA/Meta CAPI, store/ERP webhooks, Razorpay wallet/billing, scoped `cvz_live_...` keys | JWT + `TenantGuard` + SSRF Guard |
| `/api/v1/admin/*` | Super Admin control plane APIs | `x-auth-surface: admin` + `SuperAdminGuard` |
| `/api/v1/webhooks/meta`, `/api/v1/webhooks/razorpay`, `/api/v1/webhooks/talknex` | Inbound signed webhook receivers (Meta messages/echoes/calling, Razorpay payments, TalkNex `call.completed`/`call.terminate_meta`/`tool.send_whatsapp`) | Raw-body HMAC-SHA256 (+ 5m timestamp + Redis nonce on TalkNex) |
| `wss://.../socket.io` (namespace `/inbox`) | Live inbox updates, call ringing alerts & role-split rooms (`org_<id>_full` vs `org_<id>_masked`) | Verified `HttpOnly` cookie handshake |

---

## 7. Complete Code Index of Every Programmatic Redirect (CWE-601 Protected)

Every programmatic redirect across all 3 frontend applications is tracked below and guarded by `resolveSafePostLoginPath` / `buildLoginRedirectWithNext` in [`packages/shared-types/src/index.ts`](../packages/shared-types/src/index.ts) (verified by `36/36` unit tests in [`tests/unit/auth-login-redirects.test.ts`](../tests/unit/auth-login-redirects.test.ts)):

| File | Trigger | Redirect Target |
| :--- | :--- | :--- |
| `apps/website/src/app/login/page.tsx` | Password login / 2FA verify | `buildDashboardRedirectUrl({ orgId, orgName, nextPath })` → `/dashboard` or safe `?next=/dashboard/...` |
| `apps/website/src/app/register/page.tsx` | New account registration | `buildDashboardRedirectUrl({ orgId, orgName })` → `/dashboard?orgId=...&orgName=...` |
| `apps/dashboard/next.config.js` & `apps/dashboard/src/app/page.tsx` | Visit `/` on dashboard host | `307` redirect → `/dashboard` |
| `apps/dashboard/src/app/dashboard/layout.tsx` | Missing or `401/403` session | `buildLoginRedirectWithNext(path + search, 'dashboard')` → `/dashboard/login?next=...` |
| `apps/dashboard/src/lib/api.ts` | Unrecoverable `401` after refresh | `buildLoginRedirectWithNext(path + search, 'dashboard')` → `/dashboard/login?next=...` |
| `apps/dashboard/src/app/dashboard/login/page.tsx` | Password login / 2FA verify | `resolveSafePostLoginPath(next, 'dashboard')` → exact shortcut or `/dashboard` |
| `apps/dashboard/src/components/TopNav.tsx` | Click `Sign Out` | `/dashboard/login` |
| `apps/admin/next.config.js` & `apps/admin/src/app/page.tsx` | Visit `/` on admin host | `307` redirect → `/admin` |
| `apps/admin/src/app/admin/layout.tsx` | Non-admin or `401/403` session | `buildLoginRedirectWithNext(path + search, 'admin')` → `/admin/login?next=...` |
| `apps/admin/src/lib/api.ts` | `401/403` admin API response | `buildLoginRedirectWithNext(path + search, 'admin')` → `/admin/login?next=...` |
| `apps/admin/src/app/admin/login/page.tsx` | Super Admin login / 2FA verify | `resolveSafePostLoginPath(next, 'admin')` → exact shortcut or `/admin` |
| `apps/admin/src/app/admin/layout.tsx` | Click `Sign Out` | `/admin/login` |
| `apps/admin/src/app/admin/organizations/page.tsx` | Reset organization filters | `router.replace('/admin/organizations')` |
