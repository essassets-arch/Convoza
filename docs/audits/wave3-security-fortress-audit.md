# CONVOZA — Wave-3 & ESS Level-5 Security Fortress Audit (`2026-12-08`)

## 1. Scope Audited
- **8-Layer ESS Level-5 Security Fortress:** `packages/configuration`, `apps/api/src/common/security/*`, `apps/api/src/common/guards/*`, `apps/api/src/modules/auth/*`, `apps/api/src/modules/api-keys/*`, `apps/api/src/modules/inbox/inbox.gateway.ts`, `infrastructure/nginx/*`, `docker-compose.production.yml`.
- **Wave-3 AiSensy/Wati Feature Parity:** `apps/api/src/modules/wave3-growth/*`, `apps/api/src/modules/webhooks/webhooks.service.ts`, `workers/campaign-worker/src/index.ts`, `apps/dashboard/src/app/dashboard/*`, `apps/website/*`, `apps/admin/*`.

## 2. OWASP ASVS / API Security Top 10 Verification Matrix

| Security Control / Threat Vector | Standard / CWE | Implementation Verified | Red-Team Test Vector |
| :--- | :--- | :--- | :--- |
| **Spoofed Proxy IP Bypass (`X-Forwarded-For`)** | OWASP API4 / CWE-290 | Host Nginx overwrites `X-Forwarded-For $remote_addr` after Cloudflare CIDR unwrap; Express `trust proxy = 2`; `RedisSecurityService.getTrustedClientIp` ignores raw client headers | Vector 1 (`PASS`) |
| **Distributed Brute-Force & Credential Stuffing** | OWASP ASVS V2.2 / CWE-307 | Composite Redis limiters (`ip_email`, `email_global`, `ip_spray`, `/24` subnet) + `15m -> 1h -> 24h` penalty box + Fail-Closed memory insurance + `429` & `Retry-After` | Vectors 1 & 2 (`PASS`) |
| **Password Storage & Timing Enumeration** | OWASP ASVS V2.4 / CWE-916 | Argon2id (`64MB` memoryCost, `3` iterations) + seamless legacy `bcrypt` auto-upgrade on login + constant-time dummy Argon2id verification on unknown email | Vector 3 (`PASS`) |
| **XSS Token Theft (`localStorage` JWTs)** | OWASP ASVS V3.4 / CWE-522 | Zero tokens in `localStorage`; isolated `HttpOnly`, `Secure` (prod) cookies (`SameSite=Lax` workspace vs `SameSite=Strict` admin) + `15m` Access JWT | Vector 4 (`PASS`) |
| **Refresh Token Replay / Session Hijack** | OWASP ASVS V3.3 / CWE-384 | SHA-256 hashed `refreshToken` + `previousTokenHash` + `familyId`; presenting a rotated token revokes the entire `familyId` chain immediately | Vector 4 (`PASS`) |
| **Cross-Site Request Forgery (CSRF)** | OWASP Top 10 A01 / CWE-352 | Global `CsrfGuard` validates `ALLOWED_ORIGINS` + HMAC-signed double-submit `cvz_csrf` cookie vs `X-CSRF-Token` header on all state-changing cookie requests | Vector 5 (`PASS`) |
| **2FA Bypass & TOTP Code Replay** | RFC 6238 / CWE-294 | Encrypted TOTP secret + atomic 95s single-use `(userId, timeStep)` Redis lock + 8 SHA-256 hashed single-use recovery codes + org `requireTwoFactor` enforcement | Vector 6 (`PASS`) |
| **Over-Privileged / Leaked API Keys** | OWASP API5 / CWE-269 | Scoped `cvz_live_...` keys (`messages:send`, `contacts:read`, etc.), CIDR/IP allowlists, per-key `rateLimitPerMin`, and hard blocks on `/auth`, `/admin`, `/billing`, `/api-keys` | Vector 7 (`PASS`) |
| **DNS-Rebinding SSRF on Custom LLM / Webhooks** | OWASP Top 10 A10 / CWE-918 | `assertSafeExternalUrlResolved` resolves A/AAAA records prior to dispatch, blocks loopback/RFC1918/link-local `169.254.169.254`, and sets `maxRedirects: 0` | Vector 8 (`PASS`) |
| **Encryption Key Rotation & Legacy Compatibility** | NIST SP 800-57 / CWE-320 | Versioned `v1:k1:<salt>:<iv>:<tag>:<ciphertext>` HKDF+`AES-256-GCM` with `CREDENTIALS_ENCRYPTION_KEY_PREVIOUS` rotation + legacy 3-part `scrypt` WABA fallback | Vector 9 (`PASS`) |
| **Mass-Assignment Privilege Escalation** | OWASP API3 / CWE-915 | Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })` rejects `isSuperAdmin`, `role`, `walletBalancePaise`, and unknown properties with `400` | Vector 10 (`PASS`) |
| **Automated Bot Signups & Challenge Replay** | OWASP Automated Threats | Cloudflare Turnstile `siteverify` checking `success`, `hostname`, `action` + single-use token hash lock; automatic signed WebCrypto Proof-of-Work fallback | Vector 11 (`PASS`) |
| **Financial Floating-Point Drift** | ESS Financial Rule | All Razorpay In-Chat Payment Links, Meta costs, and wallet transactions computed & stored strictly in integer `Paise` (`Math.round(Number(dto.amountInr) * 100)`) | Vector 12 (`PASS`) |

## 3. Database, Query Performance & Concurrency Review
- **Pagination & Payload Bounds:** All Wave-3 list endpoints (`listDripSequences`, `listBotFlows`, `listQuickReplies`, `listChatPaymentLinks`, `listSavedSegments`, `getSecurityLogs`) enforce explicit `take` bounds (`30`–`200`). Bulk retargeting recipient creation batches inserts in chunks of `1000` inside `prisma.$transaction`.
- **Indexes Verified in `schema.prisma`:**
  - `Session`: `@@index([userId])`, `@@index([familyId])`, `@@index([previousTokenHash])`
  - `DripSequence`: `@@index([organizationId, isActive])`
  - `DripEnrollment`: `@@unique([dripSequenceId, contactId])`, `@@index([status, nextStepAt])`
  - `ChatbotFlowSession`: `@@index([organizationId, contactId, status])`
  - `ChatPaymentLink`: `@@index([organizationId, conversationId])`, `@@unique([razorpayLinkId])`
- **Zero Technical Jargon in UI:** Scrubbed user-facing UI across `apps/website`, `apps/dashboard`, and `apps/admin` to present clear product copy (`Protected`, `Encrypted Workspace Vault`, `Team Role`) while keeping cipher/database specifications inside code and `docs/`.

## 4. Automated Test Execution Summary
- Command: `npm test -w @convoza/api`
- Suites Passed: **`3 / 3`** (`security-and-validation.test.ts`, `wave2-security-and-modules.test.ts`, `security-fortress-redteam.test.ts`)
- Total Assertions/Tests Passed: **`28 / 28` (`0` failed)**
