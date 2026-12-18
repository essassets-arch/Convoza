# CONVOZA — Portals, Login Redirects & Workspace Navigation Guide

> **Platform:** CONVOZA (WhatsApp Business Automation, AI Chatbot, Shared Team Inbox & Native WhatsApp Voice Calling)  
> **Owner:** Emperor Smart Solutions  
> **Production Base URL:** `https://convoza.emperorsmartsolutions.com`  
> **Last Updated:** `2026-12-17`

---

## 1. Portal Directory & Access Surfaces

CONVOZA separates its **Public Website**, **Customer Workspace Dashboard**, **Super Admin Control Plane**, and **Developer API Docs** into distinct routing and session surfaces so customer and administrator sessions never collide.

| Panel / Portal | Production URL | Local Dev URL | Access Level / Role | Auth Surface & Cookie Scope |
| :--- | :--- | :--- | :--- | :--- |
| **Public Marketing Website** | `https://convoza.emperorsmartsolutions.com` | `http://localhost:3000` | Public (Marketing, Pricing, Free Tools, Sign Up) | Public (Optional login entry at `/login`) |
| **Customer Workspace Dashboard** | `https://convoza.emperorsmartsolutions.com/dashboard/login` | `http://localhost:3001/dashboard/login` | `ORG_OWNER`, `ORG_ADMIN`, `MANAGER`, `AGENT`, `VIEWER` | `HttpOnly` `cvz_access` / `cvz_refresh` (`SameSite=Lax`) + `X-CSRF-Token` |
| **Super Admin Control Plane** | `https://convoza.emperorsmartsolutions.com/admin/login` | `http://localhost:3002/admin/login` | `SUPER_ADMIN` (`isSuperAdmin === true`) | Isolated `HttpOnly` `cvz_admin_access` / `cvz_admin_refresh` (`SameSite=Strict`) + `x-auth-surface: admin` |
| **Developer API Docs** | `https://convoza.emperorsmartsolutions.com/api-docs` | `http://localhost:3000/api-docs` (`:4000/api/docs` Swagger) | Public Reference (REST calls use `cvz_live_...` API keys) | Scoped API Key + optional CIDR IP allowlist |

> **Security & Credential Hygiene Note:**  
> Live account passwords are **never stored in repository documentation or client-side code**. Production credentials for Workspace Owner (`owner@emperorsmartsolutions.com`) and Super Admin (`admin@emperorsmartsolutions.com`) are stored in the Emperor Smart Solutions password vault and bootstrapped via server `.env` variables (`INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD`). Enable **2-Step Authenticator Verification (TOTP)** under **Settings → Security** before commercial launch.

---

## 2. Direct Workspace Shortcuts (After Login — Deep-Link Supported)

Every Customer Workspace route below supports **automatic deep-link preservation**. If a team member clicks any shortcut URL while logged out (or after their session expires), CONVOZA redirects them to `/dashboard/login?next=<target-route>` and automatically returns them to the exact shortcut right after signing in (including across 2FA verification).

| Workspace Module | Direct URL | What Users Do Here |
| :--- | :--- | :--- |
| **Dashboard Overview** | `https://convoza.emperorsmartsolutions.com/dashboard` | Executive KPIs, message volume chart, quick actions & active alerts |
| **Shared Team Inbox** | `https://convoza.emperorsmartsolutions.com/dashboard/inbox` | Real-time 3-column live WhatsApp chats, multi-number switcher, quick replies, Razorpay links, human & TalkNex AI calling |
| **AI Chatbot & Training Docs** | `https://convoza.emperorsmartsolutions.com/dashboard/automations` | Default TalkNex AI autopilot toggle, shared Chat + Voice business training docs, Live Playground, Shopify/WooCommerce lookups, Rule & Bot Flows |
| **WhatsApp Voice Calls & AI Settings** | `https://convoza.emperorsmartsolutions.com/dashboard/calls` | Inbound/outbound WhatsApp call logs, AI summaries & full transcripts, Lead temperature filters, CSV export, `AI Voice Pitch, Listening & Training` studio |
| **WhatsApp Numbers & Coexistence** | `https://convoza.emperorsmartsolutions.com/dashboard/whatsapp` | Meta Embedded Signup + WhatsApp Business App Coexistence QR onboarding, dedicated Cloud API numbers, quality & tier monitoring |
| **Bulk Campaigns** | `https://convoza.emperorsmartsolutions.com/dashboard/campaigns` | Scheduled & immediate bulk broadcasts, 1-click smart retargeting (`READ_NOT_REPLIED`, `CLICKED_BUTTON`, `DELIVERED_NOT_READ`) |
| **Drip Sequences** | `https://convoza.emperorsmartsolutions.com/dashboard/sequences` | Multi-step timed follow-up journeys with automatic `stopOnReply` exit |
| **Single Message Studio** | `https://convoza.emperorsmartsolutions.com/dashboard/messages` | Quick one-off template or session message dispatch from any connected number |
| **Template Builder** | `https://convoza.emperorsmartsolutions.com/dashboard/templates` | Create, preview, submit & sync official Meta `MARKETING`, `UTILITY`, and `AUTHENTICATION` templates |
| **Contacts & Smart Segments** | `https://convoza.emperorsmartsolutions.com/dashboard/contacts` | Verified E.164 contact CRM, CSV import/export, tags, custom fields & reusable audience segments |
| **Analytics & CTWA Ads** | `https://convoza.emperorsmartsolutions.com/dashboard/analytics` | Delivery/read trends, Click-to-WhatsApp Ad attribution & Meta Conversions API (`Lead` / `Purchase`) event firing |
| **Billing & Prepaid Wallet** | `https://convoza.emperorsmartsolutions.com/dashboard/billing` | Subscription tiers, prepaid messaging wallet ledger (INR Paise), Razorpay top-up & plan checkout, GST invoices |
| **Team, API Keys & Security** | `https://convoza.emperorsmartsolutions.com/dashboard/settings` | Team roles, Agent Phone Masking toggle, Business Hours, Store/ERP Connectors, `cvz_live_...` API keys, 2FA & Active Devices (`?tab=security`) |

---

## 3. Super Admin Control Plane Shortcuts (`/admin/*`)

All Super Admin routes also preserve `?next=/admin/...` across `/admin/login` (strictly isolated from `/dashboard/*` sessions):

| Admin Module | Direct URL | Purpose |
| :--- | :--- | :--- |
| **Platform Executive Overview** | `https://convoza.emperorsmartsolutions.com/admin` | Platform MRR, tenant totals, Meta wholesale cost vs. margin & telemetry |
| **Organizations / Tenants** | `https://convoza.emperorsmartsolutions.com/admin/organizations` | Full tenant drill-down, suspend/restore, custom rates, wallet adjustments & verified-sender caps |
| **Platform Users** | `https://convoza.emperorsmartsolutions.com/admin/users` | Global user directory, active status, last login IP & access controls |
| **WhatsApp Accounts** | `https://convoza.emperorsmartsolutions.com/admin/whatsapp` | Cross-tenant WABA & phone number oversight |
| **Templates Oversight** | `https://convoza.emperorsmartsolutions.com/admin/templates` | Cross-tenant Meta template status review |
| **Billing & Plans** | `https://convoza.emperorsmartsolutions.com/admin/billing` | Plan tier configuration, Meta rate card sync & platform billing |
| **System Health & Settings** | `https://convoza.emperorsmartsolutions.com/admin/system` | Global platform settings, spam filters & runtime diagnostics |
| **Security Audit Logs** | `https://convoza.emperorsmartsolutions.com/admin/audit-logs` | Immutable audit trail of admin & security actions |

---

## 4. How Login & Post-Login Redirects Work

### End-to-End Deep-Link Redirect Flow

```mermaid
sequenceDiagram
    participant U as User Browser
    participant L as DashboardLayout / AdminLayout
    participant Login as Login Page (/dashboard/login, /login, or /admin/login)
    participant API as NestJS Auth API (/api/v1/auth/*)

    U->>L: Opens shortcut (e.g. /dashboard/inbox?phoneNumberId=abc)
    L->>API: GET /api/v1/auth/me (HttpOnly cookie)
    alt Session valid
        API-->>L: 200 OK (user + memberships)
        L-->>U: Renders /dashboard/inbox directly
    else Session missing or expired (401/403)
        API-->>L: 401 Unauthorized
        L-->>U: Redirects to /dashboard/login?next=%2Fdashboard%2Finbox%3FphoneNumberId%3Dabc
        U->>Login: Submits Email + Password (+ optional 2FA TOTP code)
        Login->>API: POST /api/v1/auth/login (and /auth/2fa/verify-login if MFA enabled)
        API-->>Login: Sets HttpOnly cookies + returns csrfToken & organizations[]
        Login->>Login: Validates ?next via resolveSafePostLoginPath(next, surface)
        Login-->>U: Redirects straight to /dashboard/inbox?phoneNumberId=abc
    end
```

### Surface-by-Surface Redirect Rules

1. **Opening Customer Workspace Directly (`/dashboard/*`):**
   - Handled by [DashboardLayout](../apps/dashboard/src/app/dashboard/layout.tsx) and [apiFetch](../apps/dashboard/src/lib/api.ts).
   - Unauthenticated or `401/403` requests redirect via `buildLoginRedirectWithNext(pathname + search, 'dashboard')` → `/dashboard/login?next=...`.
   - Transient `429` or `5xx` errors do **not** clear the session or trigger auto-logout; users see a non-destructive `Retry Connection` prompt instead.
   - Upon login or 2FA verification in [DashboardLoginPage](../apps/dashboard/src/app/dashboard/login/page.tsx), the browser routes to `resolveSafePostLoginPath(next, 'dashboard')` (defaulting to `/dashboard`).

2. **Signing In From the Public Website (`/login`):**
   - Handled by [apps/website/src/app/login/page.tsx](../apps/website/src/app/login/page.tsx) and [buildDashboardRedirectUrl](../apps/website/src/lib/api.ts).
   - Supports direct deep links such as `https://convoza.emperorsmartsolutions.com/login?next=/dashboard/calls` — redirecting straight to `/dashboard/calls` while carrying `orgId` and `orgName` handoff parameters (which `consumeAuthHandoffFromHash()` cleans from the address bar immediately after hydrating workspace context).

3. **Opening Super Admin Console (`/admin/*`):**
   - Handled by [AdminLayout](../apps/admin/src/app/admin/layout.tsx), [adminFetch](../apps/admin/src/lib/api.ts), and [AdminLoginPage](../apps/admin/src/app/admin/login/page.tsx).
   - Sends `x-auth-surface: admin` on all auth calls and requires `user.isSuperAdmin === true` before allowing navigation.
   - Preserves `?next=/admin/...` across `/admin/login` and optional 2FA verification.

---

## 5. Open-Redirect Security Guarantees (CWE-601 Protection)

All redirect URL validation runs through ONE shared pure helper in [`@convoza/shared-types`](../packages/shared-types/src/index.ts):
- `resolveSafePostLoginPath(rawNext, surface)`
- `buildLoginRedirectWithNext(currentPathWithSearch, surface)`

Every candidate `?next=` parameter is strictly rejected (falling back safely to `/dashboard` or `/admin`) if it contains any of the following:
- External origins or protocols (`https://evil.com`, `http://...`, `javascript:...`, `data:...`)
- Protocol-relative URLs (`//evil.com/dashboard`)
- Backslashes (`/\evil.com`) or ASCII control characters (`\r`, `\n`, `\t`, `\0`)
- Path traversal segments (`..`, `/dashboard/../admin`)
- Cross-surface escapes (`/admin/users` passed to `/dashboard/login`, or `/dashboard/inbox` passed to `/admin/login`)
- Login-loop targets (`/dashboard/login`, `/admin/login`)
- Overly long payloads (`> 512` characters)

Automated regression coverage for every case above lives in [`tests/unit/auth-login-redirects.test.ts`](../tests/unit/auth-login-redirects.test.ts).
