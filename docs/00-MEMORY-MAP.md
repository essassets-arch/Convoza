# Project Memory Map — CONVOZA

- **Project Type:** `SAAS_APP` + `WEBSITE`
- **Primary Stack:** NestJS 10 + Prisma + PostgreSQL 16 + Redis 7.4 + Socket.IO + Next.js 14 + Tailwind CSS
- **Hosting Target:** Contabo Ubuntu VPS (`95.111.242.173`) — Primary Live Domain **`https://waignite.com`** (+ `www.waignite.com`, Let's Encrypt SSL via Hostinger DNS) & Dual-Domain Meta/TalkNex Alias **`https://convoza.emperorsmartsolutions.com`** (Meta App Review **APPROVED** on `2026-12-08` for `whatsapp_business_messaging` & `whatsapp_business_management` on App ID `4558736907726599`)
- **Last Updated:** `2026-12-22`

## 1. Authoritative Directory Ownership
| Directory | Owns | Strictly Forbidden Here |
| :--- | :--- | :--- |
| `packages/shared-types/` | Shared TS enums (`ApiKeyScope`, `SecurityAuditAction`, `RetargetFilterType`, `InboxAssignmentMode`, `DripTriggerType`, `ChatbotFlowNode`), DTO interfaces, Socket contracts | Node `fs`/`crypto`, React DOM, Prisma client |
| `packages/configuration/` | `META_CONFIG`, versioned `v1:` HKDF+`AES-256-GCM` crypto + legacy 3-part fallback, RFC 6238 TOTP 2FA, signed PoW challenges, DNS-resolving SSRF guard `assertSafeExternalUrlResolved`, `maskPhoneNumber`, `buildMetaMessagePayload` | UI components, DB queries |
| `packages/validation/` | Template/phone/input validators | DB clients |
| `packages/ui/` | Shared React brand icons & primitives | Server secrets |
| `apps/api/` | NestJS REST v1 API, 8-Layer Security Fortress (`RedisSecurityService`, `BotShieldService`, `CsrfGuard`, `SecurityAuditService`), Socket.IO `/inbox` gateway, Prisma schema/seed, SpamShield, AI Agent, Calling, Connectors, Wave-3 Growth, Admin | Frontend JSX |
| `workers/` | Outbox workers (`message-worker`, `campaign-worker` + `131049` retries + Drip Sequences, `webhook-worker`) | HTTP controllers |
| `apps/dashboard/` | Customer Multi-Tenant Workspace UI (`/dashboard/*`, `HttpOnly` cookie session + `X-CSRF-Token`) | Direct DB access, `localStorage` JWTs |
| `apps/admin/` | Super Admin Control Plane UI (`/admin/*`, `SameSite=Strict` `HttpOnly` cookie session) | Tenant-facing public routes, `localStorage` JWTs |
| `apps/website/` | Public Marketing Site, `CookieConsentBanner`, SEO Sitemap/Robots/JSON-LD, Free Tools (`/tools/*`), Comparisons (`/compare/*`), Integrations (`/integrations/*`) | Unindexed private app state |

## 2. Critical Source-of-Truth Files
- **Complete Project & Every-Page Redirect Map:** `docs/COMPLETE-PROJECT-AND-REDIRECT-MAP.md` (single master reference of all 4 apps, Nginx rules, all 40+ website/tool/compare/integration URLs, all 15 dashboard routes, all 10 admin routes, API prefixes & every programmatic redirect)
- **Website UI Replacement & Integration Guide:** `docs/WEBSITE-UI-SWAP-AND-INTEGRATION-GUIDE.md` (step-by-step drop-in swap blueprint for replacing only `apps/website` without touching API, Customer Dashboard, Super Admin, Meta compliance URLs, or redirects)
- **Master Product & Capability Guide:** `docs/PRODUCT-DOCUMENTATION.md` (complete module-by-module product & ecosystem overview, workflows, security & live readiness status)
- **Portals, Login Redirects & Shortcuts Guide:** `docs/PORTALS-LOGIN-AND-REDIRECTS.md` (all CONVOZA portals, direct workspace/admin shortcuts, CWE-601 safe `?next=` redirect flow & dual-surface session isolation)
- **Database Schema:** `apps/api/prisma/schema.prisma` (+ synced copy `infrastructure/database/schema.prisma`)
- **Crypto, TOTP, PoW, DNS-SSRF, Masking & Meta Payload Builder:** `packages/configuration/src/index.ts`
- **8-Layer Security Fortress:** `apps/api/src/common/security/redis-security.service.ts`, `bot-shield.service.ts`, `cookie-auth.util.ts`, `security-audit.service.ts`, `apps/api/src/common/guards/csrf.guard.ts`, `jwt-auth.guard.ts`
- **Wave-3 Growth Engine (Drip, Retargeting, BotFlows, Routing, Quick-Replies, Razorpay Links, Segments):** `apps/api/src/modules/wave3-growth/wave3-growth.service.ts`
- **Anti-Spam & Quality Circuit Breaker:** `apps/api/src/common/services/spam-shield.service.ts`
- **Meta & Razorpay Webhooks:** `apps/api/src/modules/webhooks/webhooks.service.ts`
- **Role-Split & Hardened Socket.IO Gateway:** `apps/api/src/modules/inbox/inbox.gateway.ts`
- **Website SEO & Cookie Consent:** `apps/website/src/lib/seo.ts`, `apps/website/src/components/CookieConsentBanner.tsx`
- **Universal Meta Error Translator & Programmatic Calling Guardrails:** `apps/api/src/common/security/meta-error-translator.ts`, `apps/api/src/modules/calls/calls.service.ts` (`getCallingReadiness`)
- **Bidirectional CONVOZA ↔ TalkNex AI Voice Bridge:** `apps/api/src/modules/talknex-bridge/` (`TalkNexBridgeService`, `TalkNexBridgeController`, `TalkNexWebhookController` `/api/v1/webhooks/talknex`)
- **Multi-Number Active Sender State & Friendly Status Formatting:** `apps/dashboard/src/lib/active-phone.ts` (`ACTIVE_PHONE_EVENT`, `formatQualityLabel`, `formatTierLabel`, `formatConnectionStatus`)
- **Automated Security & Red-Team Suites (`73/73` Green):** `tests/unit/security-and-validation.test.ts`, `tests/unit/wave2-security-and-modules.test.ts`, `tests/unit/security-fortress-redteam.test.ts`, `tests/unit/whatsapp-call-crm-and-hangup.test.ts`, `tests/unit/ai-agent-talknex-brain.test.ts`, `tests/unit/dashboard-ui-fixes.test.ts`

## 3. Active Modules & Routes Index
- **API Modules (`/api/v1/*`):** `auth` (`HttpOnly` cookies, Refresh family theft revocation, Argon2id, TOTP 2FA, active sessions, security logs, forgot/reset password, Turnstile/PoW challenge), `organizations` (+ `requireTwoFactor`, `inboxAssignmentMode`, `businessHoursConfig`, `csatEnabled`), `whatsapp`, `templates`, `contacts` (+ `customFields` & `/contacts/segments`), `messages`, `campaigns` (+ `/campaigns/retarget` & `segmentId`), `sequences` (`/sequences`, `/sequences/:id/enroll`), `bot-flows` (`/bot-flows`), `inbox` (+ server-side `?phoneNumberId=` filter, `/inbox/quick-replies` & `/inbox/payment-links`), `calls` (+ `/calls/readiness/:conversationId`, `/calls/export` CWE-1236-safe CSV, `/calls/:id` detail + transcript, `/calls/:id/hangup` dual Meta+TalkNex terminate), `talknex-bridge` (`/talknex/{config,test,agents,auto-provision,default-agent,agent-studio,trigger-call}` + signed `/webhooks/talknex` supporting `call.terminate_meta`, enriched `call.completed`, `tool.send_whatsapp`), `ai-agent` (default `TALKNEX_BRAIN`), `connectors`, `analytics`, `billing`, `api-keys` (scoped + CIDR IP allowlist + per-key rate limits), `webhooks`, `admin`.
- **Dashboard Routes:** `/dashboard`, `/dashboard/inbox`, `/dashboard/campaigns`, `/dashboard/sequences`, `/dashboard/messages`, `/dashboard/templates`, `/dashboard/contacts`, `/dashboard/whatsapp`, `/dashboard/calls`, `/dashboard/analytics`, `/dashboard/automations`, `/dashboard/billing`, `/dashboard/settings` (`?tab=security` for 2FA/Devices); legacy `/dashboard/login` forwards cleanly to `/login`.
- **Admin Routes:** `/admin`, `/admin/login`, `/admin/organizations`, `/admin/users`, `/admin/whatsapp`, `/admin/templates`, `/admin/billing`, `/admin/system`, `/admin/audit-logs`.
- **Website Routes:** `/`, `/login` (single canonical customer login), `/register`, `/wa-ignite/runtime-config.js`, `/features`, `/pricing`, `/whatsapp-automation`, `/bulk-messaging`, `/shared-inbox`, `/templates`, `/api-docs`, `/about`, `/contact`, `/privacy`, `/terms`, `/tools`, `/tools/[slug]`, `/compare`, `/compare/[slug]`, `/integrations`, `/integrations/[slug]`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`.

## 4. Non-Negotiable Local Invariants
1. Zero JWTs in `localStorage`: Browser auth uses `HttpOnly`, `Secure` (prod), `SameSite=Lax`/`Strict` cookies + signed double-submit `X-CSRF-Token`.
2. Wallet, Razorpay links & Meta billing calculations ALWAYS use integer `Paise` (`100 paise = ₹1.00`) with atomic Prisma `$transaction`.
3. `maskAgentPhones` masks phone numbers server-side in REST and via `org_<id>_masked` Socket.IO rooms—never frontend-only CSS hiding.
4. Unverified trial orgs cap bulk dispatches at `100/day` until paid plan/GSTIN or Super Admin `isVerifiedSender = true`.
5. All outbound user-configured URLs pass `assertSafeExternalUrl()` / `assertSafeExternalUrlResolved()` DNS-rebinding-proof SSRF validation.
6. CONVOZA ↔ TalkNex Bridge strictly requires mutual HMAC-SHA256 (`X-ESS-Bridge-Org`, `X-ESS-Timestamp` ±5m, `X-ESS-Nonce` single-use lock, `X-ESS-Bridge-Signature`) + `AES-256-GCM` secret storage at rest, and NEVER bridges WhatsApp VoIP audio onto PSTN lines. Native WhatsApp AI Voice Calling (`channel: 'WHATSAPP'`) runs 100% over Meta's official Graph API WebRTC calling endpoints + TalkNex `aiortc` peer (`PhoneNumber.inboundCallMode`: `AI_INSTANT` | `HUMAN_THEN_AI_15S` | `HUMAN_ONLY`).
