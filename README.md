# CONVOZA — Conversations. Connected.
### Official Meta WhatsApp Cloud API Automation, AI Chatbot, Shared Team Inbox & Native WhatsApp Voice Calling Platform

[![Node.js](https://img.shields.io/badge/Node.js-v20%2B-green.svg)](https://nodejs.org/)
[![NestJS](https://img.shields.io/badge/Backend-NestJS%2010-E0234E.svg)](https://nestjs.com/)
[![Next.js](https://img.shields.io/badge/Frontend-Next.js%2014-black.svg)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL%2016-336791.svg)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Cache%20%26%20Security-Redis%207.4-DC382D.svg)](https://redis.io/)
[![Meta Cloud API](https://img.shields.io/badge/Integration-Official%20Meta%20Cloud%20API-008069.svg)](https://developers.facebook.com/)

> **Looking for the complete guide, every page/redirect URL, or swapping the public website UI?**  
> Read the **[Complete Project & Every-Page Redirect Map (`docs/COMPLETE-PROJECT-AND-REDIRECT-MAP.md`)](./docs/COMPLETE-PROJECT-AND-REDIRECT-MAP.md)**, the **[Website UI Replacement & Integration Guide (`docs/WEBSITE-UI-SWAP-AND-INTEGRATION-GUIDE.md`)](./docs/WEBSITE-UI-SWAP-AND-INTEGRATION-GUIDE.md)**, and the **[Product Documentation & Capability Guide (`docs/PRODUCT-DOCUMENTATION.md`)](./docs/PRODUCT-DOCUMENTATION.md)**.

---

## 1. What CONVOZA Does

**CONVOZA** (built by **Emperor Smart Solutions**) is a multi-tenant WhatsApp Business Automation & AI Communications SaaS built on the official, approved **Meta WhatsApp Business Platform Cloud API** (Meta App ID `4558736907726599`) and paired natively with the **TalkNex Unified AI Brain**.

### Core Capabilities
- **Official WhatsApp Onboarding & Coexistence (`/dashboard/whatsapp`):** Connect existing WhatsApp Business mobile numbers via Meta Embedded Signup + QR Coexistence (keep using the mobile app simultaneously) or provision dedicated Cloud API numbers, with a live multi-number switcher across the entire dashboard.
- **Real-Time Shared Team Inbox (`/dashboard/inbox`):** 3-column Socket.IO team inbox with `ROUND_ROBIN` / `LEAST_BUSY` routing, business hours out-of-office, canned `/quick-replies`, internal notes, 24-hour window guardrails, 1-tap CSAT, native WhatsApp Catalog cart ingestion, in-chat Razorpay payment links, and server-side agent phone masking.
- **TalkNex AI Chatbot & Unified Brain (`/dashboard/automations`):** Train your business docs once (`pgvector` Hybrid RAG + 2-layer Redis cache) to power **both** 24/7 WhatsApp AI chat replies and AI voice calls, with 1-click auto-provisioning, Live Reply Playground, and real-time Shopify/WooCommerce/REST order lookups.
- **Native Meta WhatsApp AI & Human Voice Calling (`/dashboard/calls`):** Place and receive native WhatsApp WebRTC calls directly from the browser softphone or autonomously via TalkNex AI (Hindi, Hinglish, Gujarati, English) backed by a **5-stage ₹0/min Neural Voice Isolation engine** (`RNNoise 48kHz` + `Silero VAD v5 ONNX` + `Soft AGC` + `DCT-II MFCC` caller voiceprint lock), instant `<1–2s` dual Meta+TalkNex hangup, full call transcript drawer, auto-CRM lead enrichment, and CSV export.
- **Bulk Campaigns, Smart Retargeting & Drip Sequences (`/dashboard/campaigns`, `/dashboard/sequences`):** Transactional PostgreSQL outbox workers (`FOR UPDATE SKIP LOCKED`, up to 50 msg/sec/number), 1-click broadcast retargeting (`READ_NOT_REPLIED`, `DELIVERED_NOT_READ`, `CLICKED_BUTTON`, `FAILED_RETRYABLE`), automatic Meta `#131049` `+24h` retry, multi-step Drip Sequences (`stopOnReply`), and Interactive Bot Flows.
- **CRM, Templates, CTWA & Meta CAPI (`/dashboard/contacts`, `/dashboard/templates`, `/dashboard/analytics`):** E.164 Contact CRM, Saved Smart Segments, official Meta Template Builder, Click-to-WhatsApp Ads attribution, and Meta Conversions API (`Lead` / `Purchase`) event firing.
- **Enterprise Security Fortress & Multi-Tenant Billing (`/dashboard/billing`, `/dashboard/settings`, `/admin`):** Isolated `HttpOnly` cookie auth + CSRF, Argon2id, RFC 6238 TOTP 2FA, Redis distributed rate limiting, `AES-256-GCM` secret encryption, DNS-rebinding SSRF protection, integer-paise prepaid wallet ledger, isolated Super Admin console, and 6-hourly encrypted DR backups.

---

## 2. Technology Stack

- **Frontends:** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Lucide Icons, Recharts, Socket.IO Client
- **Backend API:** NestJS 10 (Modular Monolith), Prisma ORM, Swagger/OpenAPI, Socket.IO Gateway, Helmet, Argon2id
- **Data & Queues:** PostgreSQL 16 (Transactional Outbox `FOR UPDATE SKIP LOCKED`), Redis 7.4 (Distributed Rate Limiting, Nonce Replay Locks, Session Security)
- **AI & Voice Bridge:** Mutual `HMAC-SHA256` bridge to **TalkNex** (NestJS + Python 3.12 `aiortc` / LiveKit + `RNNoise` + `Silero VAD v5 ONNX` + `pgvector` Hybrid RAG)
- **Infrastructure:** Docker Compose, Nginx Reverse Proxy (SSL + WebSockets), Automated Encrypted Backups (`AES-256-CBC` + Cloudflare R2 support)

---

## 3. Monorepo Structure

```text
convoza/
├── apps/
│   ├── website/              # Public marketing site, free SEO tools, comparisons & guides [:3000]
│   ├── dashboard/            # Customer multi-tenant workspace portal (/dashboard/*) [:3001]
│   ├── admin/                # Isolated Super Admin control plane (/admin/*) [:3002]
│   └── api/                  # NestJS REST v1 API & Socket.IO gateway [:4000]
├── workers/
│   ├── message-worker/       # High-priority single message outbox dispatcher
│   ├── campaign-worker/      # Bulk campaign slicer, #131049 retries & drip sequences
│   └── webhook-worker/       # Meta delivery statuses, echoes, CTWA & automation triggers
├── packages/
│   ├── shared-types/         # Shared TS enums, DTO contracts & socket models
│   ├── configuration/        # AES-256-GCM crypto, TOTP 2FA, PoW, DNS-SSRF & Meta builders
│   ├── validation/           # E.164 phone normalization, contact & template validators
│   └── ui/                   # Shared React brand icons & UI primitives
├── infrastructure/
│   ├── docker/               # Multi-stage production Dockerfiles
│   ├── nginx/                # Production Nginx reverse proxy configuration
│   ├── database/             # Synced Prisma schema mirror & migrations
│   └── scripts/              # Backup & restore utilities
├── docs/
│   ├── PRODUCT-DOCUMENTATION.md  # Complete product & capability guide (start here!)
│   ├── 00-MEMORY-MAP.md          # Authoritative module, route & invariant map
│   ├── 04-DECISIONS-AND-FIX-LOG.md # ADRs & regression fix ledger
│   ├── 06-DISASTER-RECOVERY-RUNBOOK.md # Encrypted backup & restore runbook
│   ├── architecture.md           # System topology & data flow
│   ├── database.md               # Schema, indexes & pooling
│   ├── api-reference.md          # REST API catalog
│   ├── meta-integration.md       # Meta Embedded Signup, Coexistence & Calling guide
│   ├── security.md               # 8-Layer Security Fortress & threat model
│   └── deployment.md             # Production deployment runbook
└── tests/
    ├── unit/                 # 73+ unit, security, CRM & TalkNex bridge tests
    └── k6/                   # Load-testing scripts (1,000 concurrent VUs)
```

---

## 4. Local Development Quickstart

### Prerequisites
- Node.js `v20+`, npm `v10+`, Docker & Docker Compose, PostgreSQL `16`, Redis `7.4`

### Setup Steps
1. Install dependencies & configure environment:
   ```bash
   npm install
   cp .env.example .env
   ```
2. Build shared workspace packages:
   ```bash
   npm run build -w @convoza/shared-types
   npm run build -w @convoza/configuration
   npm run build -w @convoza/validation
   npm run build -w @convoza/ui
   ```
3. Validate, generate Prisma client, run migrations, and seed base plans & settings:
   ```bash
   npx prisma validate --schema=apps/api/prisma/schema.prisma
   npx prisma generate --schema=apps/api/prisma/schema.prisma
   npm run prisma:migrate
   npm run prisma:seed
   ```
   *(Configure initial Super Admin bootstrap via `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` in `.env` — never commit real credentials.)*
4. Run development servers:
   ```bash
   npm run dev:api
   npm run dev:dashboard
   npm run dev:website
   npm run dev:message-worker
   ```

---

## 5. Production Deployment & Verification

- **Production stack:**
  ```bash
  docker compose -f docker-compose.production.yml --env-file .env.production up -d --build
  ```
  *(When building `apps/dashboard` standalone, always pass `--build-arg NEXT_PUBLIC_ASSET_PREFIX=/dashboard-assets` and run `docker exec convoza-nginx nginx -s reload` after recreating upstream containers.)*
- **Run API unit & security regression tests (`6` suites / `73` tests):**
  ```bash
  npm test -w @convoza/api
  ```
- **Typecheck & build all workspaces:**
  ```bash
  npm run build --workspaces --if-present
  ```

---

## 6. Commercial Support

**CONVOZA** is proprietary commercial software owned by **Emperor Smart Solutions**.  
Live Portal: `https://convoza.emperorsmartsolutions.com` • Support: `support@emperorsmartsolutions.com`
