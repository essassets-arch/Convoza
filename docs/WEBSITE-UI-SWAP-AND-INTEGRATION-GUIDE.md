# CONVOZA — Website UI Replacement & Integration Guide

> **Goal:** Replace ONLY the public marketing website UI (`apps/website`) with your new website UI while keeping **100% of CONVOZA's Backend API (`apps/api`), Customer Workspace Dashboard (`apps/dashboard`), Super Admin Console (`apps/admin`), Background Workers (`workers/*`), Meta Cloud API, TalkNex Voice/AI Bridge, and All Login/Portal Redirects** untouched.  
> **Production Domain:** `https://convoza.emperorsmartsolutions.com`  
> **Approved Live Meta App:** `CONVOZA` (App ID `4558736907726599`)  
> **Last Verified Against Codebase:** `2026-12-18`

---

## 1. Why Swapping the Website UI Will NOT Break Anything Else

CONVOZA is architected with strict container isolation behind a single Edge Reverse Proxy (`convoza-nginx` in `infrastructure/nginx/nginx.conf`). Every portal runs in its own Docker container on its own internal port:

```mermaid
flowchart LR
    User["Browser / Visitor / Customer / Admin"] --> Edge["convoza-nginx (:80 / :443)"]

    Edge -->|"/api/*  •  /socket.io/*  •  /inbox"| API["convoza-api (:4000)<br/>UNTOUCHED"]
    Edge -->|"/dashboard  •  /dashboard/*  •  /dashboard-assets/*"| Dash["convoza-dashboard (:3001)<br/>UNTOUCHED"]
    Edge -->|"/admin  •  /admin/*  •  /admin-assets/*"| Admin["convoza-admin (:3002)<br/>UNTOUCHED"]
    Edge -->|"/" (All other public pages)| Web["convoza-website (:3000)<br/>SWAP ONLY THIS UI"]
```

### What Stays 100% Untouched
- **Backend API & Socket.IO (`apps/api`, port `4000`)** — Auth, Cookies, CSRF, Billing, Meta Webhooks, TalkNex AI Brain, WhatsApp Calling.
- **Customer Workspace Dashboard (`apps/dashboard`, port `3001`)** — `/dashboard/login`, `/dashboard`, `/dashboard/inbox`, `/dashboard/automations`, `/dashboard/calls`, `/dashboard/whatsapp`, `/dashboard/campaigns`, etc.
- **Super Admin Control Plane (`apps/admin`, port `3002`)** — `/admin/login`, `/admin`, `/admin/organizations`, `/admin/billing`, `/admin/audit-logs`, etc.
- **Background Workers, PostgreSQL 16 & Redis 7.4** — Zero schema or worker changes.
- **Edge Nginx (`infrastructure/nginx/nginx.conf`)** — Already routes `/` to `website:3000` and isolates `/dashboard*`, `/admin*`, and `/api/*`.

---

## 2. Choose Your UI Replacement Path (Pick the One Matching Your New UI)

| If Your New Website UI Is Built With... | Recommended Path | Effort & Risk |
| :--- | :--- | :--- |
| **Next.js (App Router or Pages Router)** | **Path A — Drop-in inside `apps/website`** | Lowest risk. Keep `apps/website/src/lib/api.ts`, `Dockerfile.website`, and `next.config.js` (`output: 'standalone'`). Zero Nginx/Docker edits. |
| **Static HTML / CSS / JS, Webflow Export, Astro Static, or React/Vite SPA** | **Path B — Static Container on Port `3000`** | Clean & fast. Swap `Dockerfile.website` to serve your built static folder via `nginx:alpine` on port `3000`. Zero root `nginx.conf` or `docker-compose.production.yml` edits. |
| **External Host (Vercel / Hostinger / Separate Domain)** | **Path C — Separate Domain (Not Recommended)** | Requires `ALLOWED_ORIGINS` CORS updates, `NEXT_PUBLIC_WEBSITE_URL` rebuild on Dashboard, and loses seamless same-origin `HttpOnly` cookie sharing between `/login` and `/dashboard`. Keep on the same domain whenever possible. |

> **Zero-Code Auth Shortcut (Works for BOTH Path A & Path B):**  
> Because `apps/dashboard` already ships a complete, production-hardened login screen at **`/dashboard/login`** (Password, Show/Hide toggle, 2FA TOTP, Forgot Password, Bot Shield, and `?next=` deep-link restore), your new website UI does **not** even need to re-build login logic if you prefer not to — simply point your navbar **`Login`** button straight to **`/dashboard/login`**!  
> Only **`/register`** (New Workspace Signup) and **`/contact`** (Sales Inquiry form) live inside `apps/website` and need API wiring (exact copy-paste code in Section 5).

---

## 3. Non-Negotiable Rules: Reserved Paths & Must-Keep Routes

Before building or copying your new website UI, verify these two lists so nothing breaks in CONVOZA or Meta App Review:

### 3.1 Reserved Path Prefixes (NEVER Create These Folders or Routes in Your New UI)
`convoza-nginx` intercepts these prefixes **before** traffic ever reaches `website:3000`:
- `/dashboard`, `/dashboard/*`, `/dashboard-assets/*`
- `/admin`, `/admin/*`, `/admin-assets/*`
- `/api/*`
- `/socket.io/*`, `/inbox`
- `/health`

If your new UI creates a page or asset folder named `/dashboard`, `/admin`, or `/api`, Nginx will route it to CONVOZA's real portals/API instead.

### 3.2 Mandatory Routes & Static Files Your New UI MUST Keep Live (`HTTP 200`)

| Route / Asset | Why It Is Mandatory | What Happens If Missing |
| :--- | :--- | :--- |
| **`/register`** | Linked directly by `"Create account →"` inside `apps/dashboard/src/app/dashboard/login/page.tsx`. | New users clicking sign-up from the dashboard login page hit a `404`. |
| **`/api-docs`** | Linked directly by the `"API Docs"` header button inside `apps/dashboard/src/components/TopNav.tsx`. | Logged-in customers clicking API Docs hit a `404`. |
| **`/privacy`** | Registered as the official Privacy Policy URL on Approved Live Meta App `CONVOZA` (`4558736907726599`) & Razorpay compliance. | **HIGH RISK:** Meta automated compliance crawlers can restrict or suspend the live WhatsApp App. |
| **`/terms`** | Registered as Terms of Service URL for Meta App & Razorpay merchant compliance. | Compliance & payment gateway review risk. |
| **`/acceptable-use`** | Anti-spam & WhatsApp policy page linked from legal footer & signup. | Broken compliance links. |
| **`/widget/convoza-whatsapp.js`** | Served from `apps/website/public/widget/convoza-whatsapp.js` to customer websites embedding CONVOZA's WhatsApp chat widget. | External customer websites fail to load the widget script. |
| **`/login`** | Either keep your styled `/login` page wired to Section 5.3, **or** `301`/`302` redirect `/login` → `/dashboard/login` (preserving `?next=...`). | Existing bookmarks and shared login links break. |

### 3.3 Recommended SEO Routes to Keep or `301` Redirect
If you want to preserve search rankings and backlinks from the existing site, either carry these routes into your new UI or add `301` redirects to your new equivalent pages:
- Core pages: `/`, `/features`, `/pricing`, `/contact`, `/about`, `/whatsapp-automation`, `/bulk-messaging`, `/shared-inbox`, `/templates`
- SEO hubs: `/tools` (+ 4 slugs), `/compare` (+ 8 slugs), `/integrations` (+ 10 slugs)
- Discovery files: `/robots.txt`, `/sitemap.xml`, `/llms.txt`

*(See [`COMPLETE-PROJECT-AND-REDIRECT-MAP.md`](./COMPLETE-PROJECT-AND-REDIRECT-MAP.md) Section 3 for the complete 43-route list.)*

---

## 4. Exact Button, Link & Redirect Mapping for Your New UI

Wire every navigation link and CTA button in your new website UI to the exact paths below. On production (`https://convoza.emperorsmartsolutions.com`), **always use relative paths** (`/dashboard`, `/dashboard/login`, `/register`, `/api/v1/...`) so the exact same build works on any custom domain without code edits.

| Button / Link on Your New Website UI | Production `href` (Same Domain) | Local Dev `href` (When Website Runs on `:3000`) | Notes |
| :--- | :--- | :--- | :--- |
| **Login / Sign In** *(Zero-code option)* | `/dashboard/login` | `http://localhost:3001/dashboard/login` | Uses CONVOZA's built-in Login + 2FA + Forgot Password + `?next=` page. |
| **Login / Sign In** *(Custom styled UI)* | `/login` | `/login` | Must implement Section 5.3 API + redirect handoff. |
| **Get Started / Start Free Trial / Sign Up** | `/register` | `/register` | Must implement Section 5.2 API + redirect handoff. |
| **Open Dashboard** *(shown when logged in)* | `/dashboard` | `http://localhost:3001/dashboard` | Reads `localStorage.convoza_session_active === '1'` (see Section 5.4). |
| **Direct Feature Shortcut: Shared Inbox** | `/dashboard/inbox` | `http://localhost:3001/dashboard/inbox` | If logged out, auto-redirects to `/dashboard/login?next=%2Fdashboard%2Finbox` and returns after login. |
| **Direct Feature Shortcut: AI Chatbot** | `/dashboard/automations` | `http://localhost:3001/dashboard/automations` | Auto-preserves deep link across login. |
| **Direct Feature Shortcut: Voice Calls** | `/dashboard/calls` | `http://localhost:3001/dashboard/calls` | Auto-preserves deep link across login. |
| **Direct Feature Shortcut: Bulk Campaigns** | `/dashboard/campaigns` | `http://localhost:3001/dashboard/campaigns` | Auto-preserves deep link across login. |
| **Direct Feature Shortcut: WhatsApp Setup** | `/dashboard/whatsapp` | `http://localhost:3001/dashboard/whatsapp` | Auto-preserves deep link across login. |
| **Root Admin Console** *(only if `user.isSuperAdmin === true`)* | `/admin` *(or `/admin/login`)* | `http://localhost:3002/admin` | Never expose as a public nav link to regular visitors. |
| **API Docs** | `/api-docs` | `/api-docs` | Linked from Dashboard `TopNav`. |
| **Privacy Policy / Terms / Acceptable Use** | `/privacy` • `/terms` • `/acceptable-use` | `/privacy` • `/terms` • `/acceptable-use` | Required live for Meta App `CONVOZA`. |

---

## 5. Exact Backend API & Session Contracts (Copy-Paste Ready)

The CONVOZA API (`apps/api`) enforces three strict security rules that your new website UI **must** follow whenever calling `/api/v1/*`:
1. **Always pass `credentials: 'include'`** on every `fetch()` so `HttpOnly` session cookies (`cvz_access`, `cvz_refresh`, `cvz_csrf`) are saved and sent.
2. **Never send unknown/extra JSON fields:** NestJS enforces `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`. Sending an unexpected property returns `HTTP 400`.
3. **Never store JWTs in `localStorage`:** Auth tokens stay exclusively in `HttpOnly` cookies set by the server. `localStorage` only holds non-secret UI display hints (`convoza_session_active`, `convoza_user`, `convoza_org_id`, `convoza_org_name`).

### 5.1 Helper Snippet (Works in Next.js, React, Vite, or Plain Vanilla JS)

```javascript
// Resolve API & Dashboard origins cleanly for both Production (same domain) and Local Dev (:3000)
export function getApiBaseUrl() {
  if (typeof window !== 'undefined') {
    const { protocol, hostname, port, origin } = window.location;
    if (port === '3000' || port === '3001' || port === '3002') {
      return `${protocol}//${hostname}:4000/api/v1`;
    }
    return `${origin}/api/v1`;
  }
  return '/api/v1';
}

export function getDashboardBaseOrigin() {
  if (typeof window !== 'undefined') {
    const { protocol, hostname, port, origin } = window.location;
    if (port === '3000') return `${protocol}//${hostname}:3001`;
    return origin;
  }
  return '';
}

// Open-Redirect-Proof ?next= validator (CWE-601 safe — ONLY allows /dashboard/*)
export function resolveSafeDashboardPath(rawNext) {
  if (!rawNext || typeof rawNext !== 'string') return '/dashboard';
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/dashboard';
  }
  if (trimmed === '/dashboard' || trimmed.startsWith('/dashboard/')) {
    if (trimmed.startsWith('/dashboard/login')) return '/dashboard';
    return trimmed;
  }
  return '/dashboard';
}

// Mandatory Bot Shield (Cloudflare Turnstile OR automatic browser SHA-256 Proof-of-Work)
export async function resolveBotShieldPayload(action, email, turnstileToken) {
  if (turnstileToken) return { cfTurnstileResponse: turnstileToken };
  const qs = new URLSearchParams({ action });
  if (email) qs.set('email', email.trim().toLowerCase());

  const res = await fetch(`${getApiBaseUrl()}/auth/bot-challenge?${qs.toString()}`, {
    credentials: 'include',
  });
  const json = await res.json().catch(() => ({}));
  const data = json?.data || json;

  if (action === 'login' && !data?.requiredForLogin) return {};

  if (data?.mode === 'POW' && data?.pow) {
    const { challengeId, difficulty, expiresAtMs, signature, prefix } = data.pow;
    const target = '0'.repeat(Math.max(1, Number(difficulty) || 3));
    for (let nonce = 0; nonce < 2_000_000; nonce++) {
      const bytes = new TextEncoder().encode(`${prefix}:${nonce}`);
      const hashBuf = await window.crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      if (hex.startsWith(target)) {
        return {
          powSolution: { challengeId, difficulty, expiresAtMs, signature, nonce: String(nonce) },
        };
      }
    }
  }
  return {};
}

// Sync non-secret UI state & redirect cleanly to Customer Workspace Dashboard
export function completeWorkspaceAuthRedirect({ user, orgId, orgName, csrfToken, rawNext }) {
  localStorage.removeItem('convoza_access_token');
  localStorage.removeItem('convoza_refresh_token');
  localStorage.setItem('convoza_session_active', '1');
  if (user) localStorage.setItem('convoza_user', JSON.stringify(user));
  if (orgId) localStorage.setItem('convoza_org_id', orgId);
  if (orgName) localStorage.setItem('convoza_org_name', orgName);
  if (csrfToken) sessionStorage.setItem('convoza_csrf', csrfToken);

  const safePath = resolveSafeDashboardPath(rawNext);
  const url = new URL(`${getDashboardBaseOrigin()}${safePath}`, window.location.origin);
  if (orgId) {
    url.searchParams.set('orgId', orgId);
    if (orgName) url.searchParams.set('orgName', orgName);
  }
  window.location.href = url.toString();
}
```

### 5.2 New Workspace Sign-Up (`POST /api/v1/auth/register`)

- **Allowed Request Body Fields:**
  ```json
  {
    "name": "Aarav Patel",
    "organizationName": "Acme Retail Pvt Ltd",
    "email": "founder@acme.in",
    "phone": "+919876543210",
    "password": "Min8CharsPassword!",
    "powSolution": { "challengeId": "...", "difficulty": 3, "expiresAtMs": 0, "signature": "...", "nonce": "..." }
  }
  ```
  *(Note: `phone` is optional; omit if blank instead of sending empty string. Send either `cfTurnstileResponse` or `powSolution` from `resolveBotShieldPayload('register', email)`.)*
- **On Success (`res.ok && json.success`):**
  Call `completeWorkspaceAuthRedirect({ user: json.data.user, orgId: json.data.organization?.id, orgName: json.data.organization?.name, csrfToken: json.data.csrfToken })`.

### 5.3 Workspace Login, 2FA & Forgot Password *(Skip if pointing Login CTA directly to `/dashboard/login`)*

1. **Password Login — `POST /api/v1/auth/login`**
   - **Body:** `{ email, password, ...botPayload }` where `botPayload = await resolveBotShieldPayload('login', email, turnstileToken)`.
   - **If `json.data?.mfaRequired === true`:** Show a 6-digit Authenticator/Backup Code input and save `json.data.mfaChallengeToken`.
   - **Otherwise:** Read `const primaryOrg = json.data.organizations?.[0]` and `const rawNext = new URLSearchParams(window.location.search).get('next')`, then call `completeWorkspaceAuthRedirect(...)`.
2. **2FA Verification — `POST /api/v1/auth/2fa/verify-login`**
   - **Body:** `{ mfaChallengeToken, code }` (with `credentials: 'include'`).
   - **On Success:** Call `completeWorkspaceAuthRedirect(...)` with `rawNext` preserved.
3. **Forgot Password — `POST /api/v1/auth/forgot-password`**
   - **Body:** `{ email, ...botPayload }` where `botPayload = await resolveBotShieldPayload('forgot_password', email)`.

### 5.4 Navbar Logged-In State & Sign Out (`POST /api/v1/auth/logout`)

- **Detect active workspace session in Navbar:**
  Check `localStorage.getItem('convoza_session_active') === '1'` and parse `localStorage.getItem('convoza_user')`.
  - When signed in: Show **`Dashboard →`** linking to `/dashboard` (or `http://localhost:3001/dashboard` on local `:3000`), plus **`Root Admin`** linking to `/admin` **only** if `user.isSuperAdmin === true`.
  - When signed out: Show **`Login`** (`/dashboard/login` or `/login`) and **`Get Started`** (`/register`).
- **Sign Out from Navbar:**
  `POST ${getApiBaseUrl()}/auth/logout` with `{ credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' }`, then remove `convoza_session_active`, `convoza_user`, `convoza_org_id`, `convoza_org_name` from `localStorage` and `convoza_csrf` from `sessionStorage`.

### 5.5 Public Contact / Sales Form (`POST /api/v1/public/contact-inquiries`)

- **Required Fields:** `name`, `email`, `message` (plus optional `phone`, `company`, `topic`) AND Bot Shield payload from `resolveBotShieldPayload('contact', email)`.
- **Persistence:** Saves directly into CONVOZA's PostgreSQL `ContactInquiry` table (visible in backend/admin).

### 5.6 First-Visit Cookie & Privacy Banner
Carry over a first-visit cookie consent banner storing preferences in `localStorage` under key `convoza_cookie_consent_v1` with equal-prominence **`Accept All`**, **`Essential Only`**, and **`Manage Preferences`** buttons, linking to `/privacy` and `/terms`. Never fire optional analytics/marketing pixels before consent.

---

## 6. Step-by-Step Swap & Deployment Playbook

### Step 1 — Back Up Existing Website & Database (Mandatory Safety Gate)
Before mutating local files or production on Contabo VPS (`95.111.242.173`):
1. **Local Git Backup:** Commit or tag your current working website first (`git tag backup-old-website-ui`).
2. **Production VPS Snapshot (`chmod 600`):** Capture a timestamped PostgreSQL `pg_dump` + tarball of `/root/convoza/apps/website` inside `/root/backups/` before deploying.

### Step 2 — Drop In Your New Website UI

#### Option A: Your New UI Is Next.js (App Router)
1. Replace the UI pages/components inside `d:\projects\Convoza\apps\website\src\app\` and `src\components\`.
2. **Keep these existing files intact:**
   - `apps/website/next.config.js` (MUST keep `output: 'standalone'`)
   - `apps/website/src/lib/api.ts` (already wired to `@convoza/shared-types` + Bot Shield + Dashboard handoff!)
   - `apps/website/public/widget/convoza-whatsapp.js`
   - `apps/website/src/components/CookieConsentBanner.tsx`
   - Legal pages: `/privacy`, `/terms`, `/acceptable-use`
   - `/api-docs`, `/register`, `/contact` (re-styled with your new UI, wired to `src/lib/api.ts`)
3. Verify `apps/website/package.json` still runs on port **`3000`** (`"dev": "next dev -p 3000"`, `"start": "next start -p 3000"`).
4. **No changes needed** in `infrastructure/docker/Dockerfile.website`, `docker-compose.production.yml`, or `infrastructure/nginx/nginx.conf`.

#### Option B: Your New UI Is Static HTML / CSS / JS, Webflow Export, or Vite/React SPA
You do **not** need to touch `docker-compose.production.yml` or `infrastructure/nginx/nginx.conf`! Simply place your built static site inside `apps/website/static-dist/` (including `widget/convoza-whatsapp.js`, `privacy.html` or `privacy/index.html`, `terms.html`, `acceptable-use.html`, `api-docs.html`, `register.html`, `contact.html`) and swap **`infrastructure/docker/Dockerfile.website`** to serve port **`3000`** using `nginx:alpine`:

```dockerfile
# ==========================================
# CONVOZA Static / Vite Marketing Website (Port 3000)
# ==========================================
FROM nginx:1.27-alpine

COPY apps/website/static-dist/ /usr/share/nginx/html/
COPY apps/website/public/widget/ /usr/share/nginx/html/widget/

RUN cat <<'EOF' > /etc/nginx/conf.d/default.conf
server {
    listen 3000;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;
    server_tokens off;

    # Optional: Forward /login cleanly to Dashboard's built-in Login + 2FA page preserving ?next=
    # (Remove this block if your static UI ships its own /login page wired to Section 5.3)
    location = /login {
        return 302 /dashboard/login$is_args$args;
    }

    # Serve clean extensionless URLs (/register, /privacy, /terms, /api-docs, /contact)
    location / {
        try_files $uri $uri/ $uri.html /index.html;
    }

    # Immutable cache for hashed JS/CSS/images; no-cache for HTML
    location ~* \.(js|css|png|jpg|jpeg|webp|avif|svg|woff2|ico)$ {
        expires 7d;
        add_header Cache-Control "public, max-age=604800";
    }
}
EOF

EXPOSE 3000
CMD ["nginx", "-g", "daemon off;"]
```

> **If your new UI is a Vite/React project built during Docker build:** Add a `FROM node:20-alpine AS builder` stage before `FROM nginx:1.27-alpine` that runs `npm ci && npm run build`, then `COPY --from=builder /app/dist /usr/share/nginx/html/`.

### Step 3 — Test Locally Side-by-Side Before Production
Run the existing CONVOZA stack locally and verify cross-port redirects:
1. Ensure port `3000` is free on your PC (no other server occupying `:3000`).
2. Start Backend API (`:4000`), Customer Dashboard (`:3001`), Super Admin (`:3002`), and your New Website (`:3000`):
   ```powershell
   npm run dev:api        # http://localhost:4000
   npm run dev:dashboard  # http://localhost:3001/dashboard
   npm run dev:admin      # http://localhost:3002/admin
   npm run dev:website    # http://localhost:3000  (or your new UI dev server on port 3000)
   ```
3. Verify login, signup, contact submission, and redirects end-to-end (see Section 7).

### Step 4 — Zero-Downtime Production Deploy (Rebuilds ONLY `convoza-website`)
On Contabo VPS (`95.111.242.173`) inside `/root/convoza`:

```bash
# 1. Rebuild and restart ONLY the website container (API, Dashboard, Admin & Workers stay live with 0s downtime!)
docker compose -f docker-compose.production.yml up -d --build --no-deps website

# 2. Verify all containers remain healthy
docker compose -f docker-compose.production.yml ps
```

*(If you also want to roll out the `?next=` deep-link login updates across Dashboard and Admin at the same time, run `docker compose -f docker-compose.production.yml up -d --build --no-deps website dashboard admin`.)*

---

## 7. Mandatory 12-Point Cutover Verification & Instant Rollback

Run every check below before declaring the UI swap complete:

| # | Check | Expected Result |
| :--- | :--- | :--- |
| 1 | `GET https://convoza.emperorsmartsolutions.com/` | `HTTP 200` — New website UI renders cleanly |
| 2 | `GET https://convoza.emperorsmartsolutions.com/dashboard/login` | `HTTP 200` — Existing Customer Workspace Login untouched |
| 3 | `GET https://convoza.emperorsmartsolutions.com/admin/login` | `HTTP 200` — Existing Super Admin Login untouched |
| 4 | `GET https://convoza.emperorsmartsolutions.com/api/v1/health` | `HTTP 200` — `{"status":"healthy"}` |
| 5 | `GET /privacy`, `/terms`, `/acceptable-use` | All return `HTTP 200` (Meta App `CONVOZA` compliance intact) |
| 6 | `GET /widget/convoza-whatsapp.js` | `HTTP 200` — Valid JavaScript payload |
| 7 | `GET /api-docs` & Dashboard TopNav `API Docs` click | `HTTP 200` — No broken link from inside Dashboard |
| 8 | Dashboard Login `"Create account →"` click | Lands on `/register` (`HTTP 200`) |
| 9 | New User Signup on `/register` | Sets `HttpOnly` cookie and redirects straight into `/dashboard` signed in |
| 10 | Sign-In Flow (`/login` or `/dashboard/login`) + Deep Link (`/dashboard/inbox`) | Redirects to exact requested workspace page; `Navbar` shows `Dashboard` button |
| 11 | Contact Sales Form on `/contact` | Submits `POST /api/v1/public/contact-inquiries` → `HTTP 201` saved in PostgreSQL |
| 12 | Visual QA (`1440×900` Desktop + `375×812` Mobile) | Zero console errors, zero `404`/`502` network requests, zero horizontal overflow, cookie banner functional |

### Instant Rollback (Under 30 Seconds)
If anything looks wrong after deployment on Contabo VPS:
```bash
git checkout backup-old-website-ui -- apps/website infrastructure/docker/Dockerfile.website
docker compose -f docker-compose.production.yml up -d --build --no-deps website
```
