# WA IGNITE (CONVOZA) Local Full-Stack Audit Report

- **Date:** `2026-12-18`
- **Environment:** Local Full Stack ONLY (Zero VPS deployment — Contabo production untouched)
  - Public Marketing Website (`apps/website`): `http://localhost:3000`
  - Customer Workspace Dashboard (`apps/dashboard`): `http://localhost:3011`
  - Super Admin Control Plane (`apps/admin`): `http://localhost:3002`
  - NestJS REST API v1 (`apps/api`): `http://localhost:4010`
  - Local Docker Postgres (`convoza-local-postgres`, `127.0.0.1:5442`) + Redis (`convoza-local-redis`, `127.0.0.1:6382`)
- **Scope:** Full verification of the WA IGNITE 3-portal UI re-theme, static assets, TypeScript safety, automated security/unit tests, live API endpoints, CSRF & dual-surface session isolation, and exhaustive Chrome desktop (`1440×900`) + mobile (`375×812`) visual QA across all 21 authenticated pages and public website routes. Backend business logic, DB schema, and worker logic were kept strictly untouched.

---

## 1. Automated Static, Build & Security Test Results

| Layer | Command / Check | Result | Exact Observed Output |
|---|---|---|---|
| **Secret Hygiene** | `git check-ignore -v apps/api/.env` | **PASS** | Ignored via `.gitignore:20:*.env` (zero secrets tracked in Git) |
| **TypeScript (`tsc --noEmit`)** | All 4 apps (`website`, `dashboard`, `admin`, `api`) | **PASS** | `0` errors across all 4 apps (re-verified `ALL_3_FRONTENDS_TSC_OK` after fixes) |
| **Static Assets & Fonts** | All `public/wa-ignite` refs across `index.html` & 3 portals | **PASS** | `33/33` `index.html` assets exist (`0` missing); `29/29` portal `/wa-ignite/*` refs exist (`0` missing) |
| **Public Website HTTP Sweep** | `/`, `/login`, `/register`, `/privacy`, `/terms`, `/api-docs`, `/contact`, `/pricing`, `/features`, `/wa-ignite/runtime-config.js` | **PASS** | `10/10` routes return `HTTP 200` |
| **Technical Jargon Scan** | Regex scan (`AES-256`, `HttpOnly`, `SameSite`, `Prisma`, `PostgreSQL`, `SQLite`, `WebGL`, `RBAC`, `v1.x Enterprise`) | **PASS** | `0` hits across all 3 portals and WA IGNITE HTML |
| **Auth Redirect Security Tests** | `npx jest tests/unit/auth-login-redirects.test.ts` | **PASS** | `36/36` tests passed (CWE-601 open-redirect & dual-surface isolation) |
| **Full API & Security Test Suite** | `npm test -w @convoza/api` | **108/109 PASS** | `6/7` suites 100% green (`auth-login-redirects`, `security-and-validation`, `ai-agent-talknex-brain`, `wave2-security-and-modules`, `whatsapp-call-crm-and-hangup`, `security-fortress-redteam`). Single failure is a pre-existing cross-repo assertion in `tests/unit/dashboard-ui-fixes.test.ts:364` expecting `talknex_convoza_url` inside sibling repo `d:\projects\Talknex` (renamed to `enx_convoza_url` in TalkNex; zero CONVOZA failures). |

---

## 2. Live API, Auth Isolation & Security Fortress Verification (`http://localhost:4010`)

| Check | Result | Observed Status |
|---|---|---|
| API Health (`GET /api/v1/health`) | **PASS** | `HTTP 200` |
| Customer Login (`POST /api/v1/auth/login` + `HttpOnly` `cvz_access` cookie) | **PASS** | `HTTP 200` |
| Cross-Surface Isolation (Customer cookie → `GET /api/v1/admin/dashboard`) | **PASS** | `HTTP 403 Forbidden` |
| CSRF Double-Submit Guard (`POST /api/v1/contacts` without `X-CSRF-Token`) | **PASS** | `HTTP 403 Forbidden` |
| Customer Core APIs (14 endpoints: `/auth/me`, `/organizations`, `/whatsapp/accounts`, `/analytics/dashboard`, `/billing/usage`, `/inbox/conversations`, `/campaigns`, `/sequences`, `/templates`, `/contacts`, `/calls`, `/ai-agent/config`, `/bot-flows`, `/api-keys`) | **PASS** | `14/14` `HTTP 200` |
| Super Admin Login (`POST /api/v1/auth/login` with admin surface) | **PASS** | `HTTP 200` |
| Super Admin APIs (10 endpoints: `/admin/dashboard`, `/admin/organizations`, `/admin/users`, `/admin/whatsapp`, `/admin/templates`, `/admin/billing/overview`, `/admin/billing/meta-costs`, `/admin/spam-incidents`, `/admin/system/health`, `/admin/audit-logs`) | **PASS** | `10/10` `HTTP 200` |
| Public Demo/Contact Form (`POST /api/v1/public/contact-inquiries` + Bot Shield PoW) | **PASS** | `HTTP 201` (synthetic audit row deleted cleanly from local DB afterward) |

---

## 3. Live Chrome Visual QA (All 21 Authenticated Pages + Public Website + Mobile Drawers)

- **Customer Dashboard (`13/13` pages on `:3011`):** `/dashboard`, `/dashboard/inbox`, `/dashboard/automations`, `/dashboard/campaigns`, `/dashboard/sequences`, `/dashboard/messages`, `/dashboard/templates`, `/dashboard/contacts`, `/dashboard/whatsapp`, `/dashboard/calls`, `/dashboard/analytics`, `/dashboard/billing`, `/dashboard/settings` — **13/13 PASS** (`0` console errors, `0` HTTP `4xx`/`5xx`, `0px` horizontal overflow).
- **Super Admin Console (`8/8` pages on `:3002`):** `/admin`, `/admin/organizations`, `/admin/users`, `/admin/whatsapp`, `/admin/templates`, `/admin/billing`, `/admin/system`, `/admin/audit-logs` — **8/8 PASS after fixes** (`0` console errors, `0` HTTP `4xx`/`5xx`, `0px` horizontal overflow).
- **Mobile Navigation Drawers (`375×812`):** `/dashboard` and `/admin` — **2/2 PASS** (`0px` overflow both closed and open, Deep Forest Obsidian drawers with WA IGNITE branding).
- **Public Homepage (`http://localhost:3000/`):** **PASS** (`0` console errors, `0` failed requests, `/wa-ignite/runtime-config.js` `HTTP 200`, auth-aware navbar switches cleanly to `Open Dashboard` → `http://localhost:3011/dashboard`).

---

## 4. Defects Discovered & Fixed During This Audit

| Severity | Finding | Root Cause | Fix Applied (Frontend UI Only) | Re-Verification |
|---|---|---|---|---|
| **HIGH** | Chrome password autofill populated saved login credentials into `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, Custom LLM `HTTPS ENDPOINT URL`, and `BEARER API KEY` on `/admin/billing` | Missing `autoComplete="off"` / `autoComplete="new-password"` and distinct `name` attributes on secret forms | Added `autoComplete="off"` on forms, `autoComplete="off"` / `new-password` + `data-lpignore="true"` + explicit `id`/`name`/`htmlFor` on all Razorpay & Custom LLM inputs in `apps/admin/src/app/admin/billing/page.tsx` | **PASS** — all 5 secret/URL inputs verified `.value.length === 0`, `invalid: false` in Chrome |
| **MEDIUM** | Legacy dark navy (`slate-900`) cards and crimson/blue buttons clashed with WA IGNITE Deep Forest Obsidian (`#04190e`) shell on Super Admin pages | `globals.css` dark overrides excluded elements with explicit `dark:bg-*` classes | Harmonized `html.dark main` card/border/surface overrides in `apps/admin/src/app/globals.css`, aligned primary action buttons to `.wa-primary-pill-btn`, and aligned `ThemeToggle.tsx` Sun/Moon icon state with Dashboard | **PASS** — visually verified on `/admin/organizations` & `/admin/billing` |
| **MEDIUM** | Table buttons (`Trial Cap (100/d)`, `Inspect / Manage`) wrapped onto 3 lines on `/admin/organizations` | Missing `whitespace-nowrap` on pill buttons | Added `whitespace-nowrap` and emerald pill styling in `apps/admin/src/app/admin/organizations/page.tsx` | **PASS** — single-line heights (`22px` / `30px`) confirmed |
| **MEDIUM** | Literal markdown backticks rendered in visible text on `/admin/billing` and `/admin/system` | Raw backtick characters inside JSX text | Replaced with styled `<code>` elements (`billing/page.tsx`) and plain English copy (`system/page.tsx`) | **PASS** — `0` literal backticks on both pages |
| **MEDIUM** | Residual `"CONVOZA"` brand bleeds & technical jargon (`ctwa_clid`, `Call & SIP Routing`) in Customer Dashboard empty states & billing receipts | Leftover pre-retheme display copy | Updated user-facing copy in `inbox`, `analytics`, `calls`, and `billing` pages (zero `localStorage` or API key renames) | **PASS** — `0` `"CONVOZA"` / `ctwa_clid` / `Call & SIP Routing` hits on re-check |
| **MEDIUM** | Local non-default port mismatch (`:4010` API / `:3011` Dashboard) on static `index.html` and Admin `"Open User Dashboard"` button | Static `wa-ignite.js` defaulted port `3000` to `:4000`/`:3001`; `getUserDashboardUrl()` ignored `NEXT_PUBLIC_DASHBOARD_URL` | Added dynamic `apps/website/src/app/wa-ignite/runtime-config.js/route.ts` (empty `{}` in prod, passes local env vars in dev) and honored `NEXT_PUBLIC_DASHBOARD_URL` in `apps/admin/src/lib/api.ts` | **PASS** — `0` requests to `:4000`; both Homepage & Admin link directly to `http://localhost:3011/dashboard` |
| **LOW** | DevTools form accessibility warnings on `/dashboard/settings` and `/dashboard/contacts` | Missing `id`, `name`, `htmlFor`, and `autoComplete` | Added semantic `id`/`name`/`htmlFor`/`autoComplete` attributes | **PASS** — `0` DevTools form a11y issues on `/dashboard/settings` |

---

## 5. Transparent Non-Blocking Items & Post-Audit Resolution

1. **Plan Pricing Alignment — RESOLVED (`2026-12-18`):** Updated local DB plans via live Super Admin API (`PATCH /api/v1/admin/billing/plans/:id`, zero backend code/schema edits) to match WA IGNITE marketing pricing: **Starter `₹2,499/mo` (`₹23,988/yr`)**, **Growth `₹5,999/mo` (`₹57,588/yr`)**, **Enterprise `₹14,999/mo` (`₹1,43,988/yr`)**, and cleaned `"High-volume WABAs"` → `"High-volume WhatsApp numbers"`. Re-verified `2/2 PASS` in Chrome on `/dashboard/billing` & `/admin/billing` (`0` console errors, `0` failed requests, `0px` overflow). *(Note: `apps/api/prisma/seed.ts` was left untouched per the backend freeze constraint.)*
2. **Saved DB Default Model Name:** `GET /api/v1/admin/billing/overview` returns `"PLATFORM_LLM_MODEL": "convoza-llm-v1"` from the existing DB settings row (left untouched per user choice).
3. **Pre-Existing Cross-Repo Unit Test (`tests/unit/dashboard-ui-fixes.test.ts:364`):** Asserts `name="talknex_convoza_url"` against sibling repo `d:\projects\Talknex`, where it was renamed to `enx_convoza_url` (left untouched per user choice).
4. **Dev-Only Benign Socket.IO StrictMode Warning:** React 18 StrictMode dev double-mount logs a benign WebSocket teardown warning on `/dashboard/inbox` and `/dashboard/calls`; does not occur in production builds and causes zero failures.
5. **Unverified Items:** Live Meta Cloud API outbound sends, live Razorpay checkout callbacks, background workers (`workers/*`), and Contabo VPS production deployment were intentionally NOT executed per the local-only constraint (`UNVERIFIED` in this local audit).
