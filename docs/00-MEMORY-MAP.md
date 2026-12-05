# Project Memory Map — CONVOZA

- **Project Type:** `SAAS_APP` + `WEBSITE`
- **Primary Stack:** NestJS 10 + Prisma + PostgreSQL + Socket.IO + Next.js 14 + Tailwind CSS
- **Hosting Target:** Contabo Ubuntu VPS (`95.111.242.173` — **FROZEN during Meta App Review**; active dev on local branch `feat/wave2-and-seo`)
- **Last Updated:** `2026-12-04`

## 1. Authoritative Directory Ownership
| Directory | Owns | Strictly Forbidden Here |
| :--- | :--- | :--- |
| `packages/shared-types/` | Shared TS enums, DTO interfaces, Socket event contracts | Node `fs`/`crypto`, React DOM, Prisma client |
| `packages/configuration/` | `META_CONFIG`, `AES-256-GCM` crypto, HMAC verifiers, `maskPhoneNumber`, `assertSafeExternalUrl`, `buildMetaMessagePayload` | UI components, DB queries |
| `packages/validation/` | Template/phone/input validators | DB clients |
| `packages/ui/` | Shared React brand icons & primitives | Server secrets |
| `apps/api/` | NestJS REST v1 API, Socket.IO `/inbox` gateway, Prisma schema/seed, SpamShield, AI Agent, Calling, Connectors, Admin | Frontend JSX |
| `workers/` | Outbox workers (`message-worker`, `campaign-worker`, `webhook-worker`) | HTTP controllers |
| `apps/dashboard/` | Customer Multi-Tenant Workspace UI (`/dashboard/*`) | Direct DB access, unmasked raw secrets |
| `apps/admin/` | Super Admin Control Plane UI (`/admin/*`) | Tenant-facing public routes |
| `apps/website/` | Public Marketing Site, SEO Sitemap/Robots/JSON-LD, Free Tools (`/tools/*`), Comparisons (`/compare/*`), Integrations (`/integrations/*`) | Unindexed private app state |

## 2. Critical Source-of-Truth Files
- **Database Schema:** `apps/api/prisma/schema.prisma`
- **Crypto, SSRF, Masking & Meta Payload Builder:** `packages/configuration/src/index.ts`
- **Anti-Spam & Quality Circuit Breaker:** `apps/api/src/common/services/spam-shield.service.ts`
- **Meta Webhooks (Messages, Statuses, Echoes, Calls, CTWA):** `apps/api/src/modules/webhooks/webhooks.service.ts`
- **Role-Split Socket.IO Gateway:** `apps/api/src/modules/inbox/inbox.gateway.ts`
- **Website SEO & Metadata Engine:** `apps/website/src/lib/seo.ts`
- **Website ISO QR Encoder & Free Widget:** `apps/website/src/lib/qr-encoder.ts`, `apps/website/public/widget/convoza-whatsapp.js`
- **Programmatic Growth Data Catalogs:** `apps/website/src/data/tools.ts` (4), `comparisons.ts` (8), `integrations.ts` (10)
- **Automated Security & Unit Suites:** `tests/unit/security-and-validation.test.ts`, `tests/unit/wave2-security-and-modules.test.ts`

## 3. Active Modules & Routes Index
- **API Modules (`/api/v1/*`):** `auth`, `organizations`, `whatsapp` (+ profile, coexistence, QR/widget), `templates` (+ Meta Library, Carousel, LTO), `contacts`, `messages` (+ Interactive/Flows), `campaigns`, `inbox`, `calls` (WebRTC + Consent + SIP), `ai-agent` (Dual-Mode LLM + Knowledge Base), `connectors` (Shopify, Woo, Miracle ERP, IndiaMART, Razorpay), `analytics` (+ CTWA & CAPI), `billing`, `api-keys`, `webhooks`, `admin` (+ Live Meta `pricing_analytics` sync & Spam Shield).
- **Dashboard Routes:** `/dashboard`, `/dashboard/inbox`, `/dashboard/campaigns`, `/dashboard/messages`, `/dashboard/templates`, `/dashboard/contacts`, `/dashboard/whatsapp`, `/dashboard/calls`, `/dashboard/analytics`, `/dashboard/automations`, `/dashboard/billing`, `/dashboard/settings`.
- **Admin Routes:** `/admin`, `/admin/organizations`, `/admin/users`, `/admin/whatsapp`, `/admin/templates`, `/admin/billing`, `/admin/system`, `/admin/audit-logs`.
- **Website Routes:** `/`, `/features`, `/pricing`, `/whatsapp-automation`, `/bulk-messaging`, `/shared-inbox`, `/templates`, `/api-docs`, `/about`, `/contact`, `/tools`, `/tools/[slug]`, `/compare`, `/compare/[slug]`, `/integrations`, `/integrations/[slug]`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`.

## 4. Non-Negotiable Local Invariants
1. Wallet & Meta billing calculations ALWAYS use integer `Paise` with atomic Prisma `$transaction`.
2. `maskAgentPhones` masks phone numbers server-side in REST and via `org_<id>_masked` Socket.IO rooms—never frontend-only CSS hiding.
3. Unverified trial orgs cap bulk dispatches at `100/day` until paid plan/GSTIN or Super Admin `isVerifiedSender = true`.
4. All outbound user-configured URLs (Custom LLM, Voice-AI, Webhooks) pass `assertSafeExternalUrl()` SSRF validation.
