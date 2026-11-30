# 02 — Architecture & Data Model (CONVOZA)

## 1. Monorepo Layering
- `packages/shared-types`: Shared DTOs, enums, WebSocket event names.
- `packages/configuration`: Crypto (`AES-256-GCM`), HMAC verifiers, `maskPhoneNumber`, `assertSafeExternalUrl` SSRF guard, `buildMetaMessagePayload` (Templates, Carousel, LTO, Interactive Buttons/Lists/Flows/Call Permission).
- `apps/api`: NestJS v10 REST API (`/api/v1/*`) + Socket.IO `/inbox` gateway (`org_<id>_full` & `org_<id>_masked` rooms).
- `workers/*`: Transactional PostgreSQL `FOR UPDATE SKIP LOCKED` workers (`message-worker`, `campaign-worker`, `webhook-worker`).
- `apps/dashboard` / `apps/admin` / `apps/website`: Next.js 14 App Router frontends.

## 2. Wave-2 Normalized Prisma Models
- `Organization`: + `isVerifiedSender`, `maskAgentPhones`, `dailyUnverifiedCap`, `metaPixelId`, `encryptedMetaCapiToken`.
- `PhoneNumber`: + `isCoexistence`, `businessProfile`, `callingEnabled`, `sipConfig`, `offHoursVoiceWebhookUrl`, `missedCallAutoReply`.
- `Conversation`: + `aiBotPaused`, `aiPausedReason`, `ctwaClid`, `adSourceId`, `adHeadline`, `adSourceUrl`, `callPermissionStatus`, `callPermissionExpiresAt`.
- `AiAgentConfig` (1:1 per `Organization`): Dual-mode (`PLATFORM_DEFAULT`, `OPENAI_COMPATIBLE`, `CUSTOM_WEBHOOK`), encrypted credentials, system prompt, handoff keywords.
- `KnowledgeSnippet`: Tenant RAG/FAQ entries (`[organizationId, isActive]`).
- `WhatsAppCall`: Meta Calling API WebRTC/SIP call logs (`metaCallId @unique`, `[organizationId, startedAt]`).
- `QrCodeLink`: Official Meta `message_qrdls` + SVG QR & Website Widget configurations.
- `IntegrationConnector`: Inbound store/ERP webhooks (`SHOPIFY`, `WOOCOMMERCE`, `MIRACLE_ERP`, `INDIAMART`, `RAZORPAY`, `CUSTOM_WEBHOOK`) keyed by `webhookToken @unique`.
- `MetaCostSnapshot`: Reconciled `pricing_analytics` daily WABA cost rows + 18% India GST (`@@unique([wabaId, periodDate, category, countryCode])`).
- `SpamIncidentLog`: Audit ledger for blocked scam/gambling templates, broadcasts, and `RED` quality circuit-breaker pauses.
