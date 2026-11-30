# 04 — Architecture Decisions & Anti-Loophole Fix Log

## Active Architecture Decisions (ADRs)
- **ADR-001 (`2026-11-18`):** Disabled `enableImplicitConversion: true` in NestJS `ValidationPipe` because `class-transformer` mangled untyped nested `@IsArray()` objects (such as Meta template `components`) into empty arrays `[]`.
- **ADR-002 (`2026-11-29`):** Enforced server-side phone masking in REST services AND split Socket.IO rooms into `org_<id>_full` vs `org_<id>_masked` so `AGENT`/`VIEWER` roles cannot inspect raw phone numbers in browser DevTools frames.
- **ADR-003 (`2026-11-29`):** Implemented Dual-Mode AI Adapter (`OPENAI_COMPATIBLE` + `CUSTOM_WEBHOOK` signed with `X-Convoza-AI-Signature`) guarded by `assertSafeExternalUrl()` SSRF validation so Emperor Smart Solutions' custom LLM and enterprise BYOK endpoints work securely without code changes.
- **ADR-004 (`2026-11-29`):** Centralized Website SEO metadata, `sitemap.ts`, `robots.ts`, and JSON-LD around `NEXT_PUBLIC_SITE_URL` so migrating from `convoza.emperorsmartsolutions.com` to a standalone root domain requires zero code edits.

## Resolved Tricky Bugs (Regression Ledger)
| Date | Symptom | Root Cause | Single Source Fix | Verification |
| :--- | :--- | :--- | :--- | :--- |
| `2026-11-18` | `PrismaClientValidationError: Argument skip is missing` on Inbox | `Math.max(1, NaN)` when `page` query omitted | `Math.max(1, Number(page) \|\| 1)` in `inbox.service.ts` | Live HTTP `200` + unit test |
| `2026-11-18` | Meta `(#100) components[0]['type'] is required` | `enableImplicitConversion: true` stripped untyped array objects | Removed `enableImplicitConversion` in `main.ts` | Live Meta Template ID `1505660938296133` |
| `2026-11-29` | Duplicate `<title>` across all 14 marketing pages | Every `page.tsx` used `'use client'` with no server route metadata | Added server `layout.tsx` metadata wrappers + `seo.ts` | `next build` + rendered head check |
| `2026-11-29` | `assertSafeExternalUrl` permitted `http://` when `NODE_ENV !== 'production'` | Defaulted `allowHttp` to `process.env.NODE_ENV !== 'production'` | Hardened default to `options?.allowHttp === true` (strict HTTPS default-deny) | `wave2-security-and-modules.test.ts` (`16/16` green) |
| `2026-11-29` | Duplicate `<Navbar />` & `<Footer />` on `/tools`, `/compare`, `/integrations` | Root `apps/website/src/app/layout.tsx` already mounts `<Navbar />` & `<Footer />` | Removed redundant page-level `<Navbar />`/`<Footer />` in all 6 growth route files | Live Chrome `1440px` + `375px` screenshots |
