# CONVOZA Wave-2 & Website SEO — Security, Architecture & Readiness Audit

- **Audit Date:** `2026-11-29`
- **Git Branch:** `feat/wave2-and-seo` (100% Local — Production VPS `95.111.242.173` untouched during active Meta App Review `4558736907726599`)
- **Auditor:** ESS AI Engineering & Security Protocol

## 1. Scope Audited
1. **Wave-2 Backend (`apps/api`, `packages/configuration`, `packages/shared-types`):**
   - Dual-Mode Custom LLM AI Agent (`ai-agent/*`) + Knowledge Base grounding + Human handoff.
   - Official WhatsApp Business WebRTC Calling, 7-day Call Permission tracker, SIP routing & missed-call auto-reply (`calls/*` + `webhooks/*`).
   - Rich Interactive Messages, Carousel & Limited-Time Offer templates, Pre-Approved Meta Template Library (`templates/*`, `messages/*`).
   - Coexistence onboarding (`isCoexistence`), Official Business Profile sync, Trackable QR Links (`whatsapp/*`).
   - Store & ERP Connectors (`connectors/*`: Shopify, WooCommerce, Miracle ERP, IndiaMART, Razorpay, Custom Webhook) + COD interactive reply auto-tagging.
   - Click-to-WhatsApp Ads (`ctwa_clid`) attribution + Meta Conversions API (`analytics/*`).
   - Real Meta `pricing_analytics` Graph API + webhook ledger fallback + 18% India GST reconciliation (`admin/*`).
   - Anti-Spam Firewall, `100/day` unverified trial cap, Quality Circuit-Breaker (`spam-shield.service.ts`), and Server-Side Agent Phone Masking (`+91 •••• ••1080`).
2. **Customer Dashboard (`apps/dashboard`) & Super Admin (`apps/admin`):**
   - 4-Zone Sidebar IA (`CORE`, `MANAGEMENT`, `INSIGHTS`, `SYSTEM`), WebRTC `SoftphoneBar`, Voice Calls desk, 4-tab AI/Connectors studio, Template Library/Carousel/LTO studio, Business Profile & QR/Widget drawers, Real Meta Bill sync, and Anti-Spam Firewall controls.
3. **Public Website Technical SEO & 22 Growth Pages (`apps/website`):**
   - `sitemap.ts`, `robots.ts`, `opengraph-image.tsx`, `llms.txt`, `llms-full.txt`, server `layout.tsx` metadata across all 14 existing routes, progressive `ScrollReveal`, 4 interactive Free Tools (`/tools/*`), 8 Competitor Battlecards (`/compare/*`), and 10 ERP/CRM Integration Guides (`/integrations/*`).

## 2. OWASP / CWE Security Verification
- **SSRF (OWASP A10 / CWE-918):** All outbound user-supplied URLs (`AiAgentConfig.endpointUrl`, `PhoneNumber.offHoursVoiceWebhookUrl`, `PLATFORM_LLM_ENDPOINT_URL`) pass `assertSafeExternalUrl()` with strict HTTPS default-deny, blocking `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.169.254` cloud metadata, IPv6 loopback/ULA/link-local, and `.local`/`.internal` hostnames.
- **Broken Access Control & IDOR (OWASP A01 / CWE-639):** Every tenant endpoint enforces `JwtAuthGuard` + `TenantGuard` scoping queries by `organizationId`. Mutating admin/connector/profile endpoints enforce `@Roles(ORG_OWNER, ORG_ADMIN, MANAGER)` or `SuperAdminGuard`.
- **Sensitive Data Exposure / India DPDP (OWASP A02):**
  - Secrets (`encryptedApiKey`, `encryptedWebhookSecret`, `encryptedMetaCapiToken`, `IntegrationConnector.encryptedSecret`, `PLATFORM_LLM_API_KEY`) are encrypted at rest with `AES-256-GCM` (`encryptSecret`) and never returned in plaintext GET responses.
  - When `organization.maskAgentPhones === true`, `AGENT` and `VIEWER` roles receive masked phone numbers (`+91 •••• ••1080`) in REST responses AND isolated `org_<id>_masked` Socket.IO broadcasts, and are blocked from `/contacts/export`.
- **Cryptographic Webhook Verification (CWE-345):** Meta (`X-Hub-Signature-256`), Shopify (`X-Shopify-Hmac-Sha256`), Razorpay (`X-Razorpay-Signature`), and Custom LLM (`X-Convoza-AI-Signature`) use HMAC-SHA256 verification.
- **Financial Precision:** All Meta wholesale costs, 18% GST calculations, and wallet balances are stored and computed in integer **INR Paise** (`MetaCostSnapshot`, `Organization.walletBalancePaise`).

## 3. Residual Notes & Post-Review Rollout Checklist
- **Production Freeze Status:** Contabo VPS (`95.111.242.173`) was **NOT** touched.
- **Post-Approval Deployment Steps (ONLY after Meta approves App ID `4558736907726599`):**
  1. Take a pre-migration PostgreSQL backup (`pg_dump`) on `95.111.242.173`.
  2. Merge `feat/wave2-and-seo` -> `main`, run `npx prisma migrate deploy`, rebuild containers, and subscribe `calls` + `smb_message_echoes` fields on the Meta WABA webhook dashboard.
