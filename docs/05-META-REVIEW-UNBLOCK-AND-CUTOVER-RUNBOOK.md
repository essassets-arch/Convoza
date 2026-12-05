# 05 — Meta App Review Unblock, Escalation & Post-Approval Cutover Runbook

**Last Verified:** `2026-12-04` (Day 16 of Meta's 20-Day Window)

---

## 1. Authoritative Meta & Support Reference IDs (Secret-Free)

| Item | Identifier / Status |
| :--- | :--- |
| **Verified Business Portfolio** | `Emperor Smart Solutions` (`ID: 1015715961606549` — `Verified`) |
| **Meta App ID** | `4558736907726599` (Current Display Name: `Post Pilot` → Rename to `CONVOZA` post-approval) |
| **Embedded Signup Config ID** | `1814167309810107` (`META_CONFIG_ID`) |
| **Connected Production WABA / Phone ID** | `1443126003997682` / `1410175982181803` (`+91 83067 67847` • `GREEN`) |
| **Active App Review Submission ID** | `4617245258542430` (Internal diagnostic ID: `4617245265209096` • Submitted `2026-11-18 17:02 IST`) |
| **Requested Permissions** | `whatsapp_business_messaging`, `whatsapp_business_management` |
| **Compliance Support Ticket ID** | `29618203847817592` (Created `2026-12-02`) |
| **Business Support Home Case ID** | `1505354708174412` (`https://www.facebook.com/business-support-home/`) |
| **30-Day API Test Validity Deadline** | `2026-12-18` (Refresh via read-only `GET /v20.0/1443126003997682/message_templates?limit=1` before `2026-12-14` if still pending) |

---

## 2. Portfolio Concurrency & Trust Hygiene Guardrails

1. **Never Blind-Cancel Submission `4617245258542430`:** Canceling resets 16+ days of queue seniority to Day 0. Only modify/resubmit if Meta Support explicitly confirms a stale backend pipeline lock or returns reviewer feedback.
2. **Portfolio Concurrency Cap (`1015715961606549`):** Hold submitting `PulseDM` (`1160744169718286`) for App Review until either `4558736907726599` (Convoza) or `2413408099394087` (`EmperorAds`) exits `Review in progress`.
3. **Sister Portfolio Trust Hygiene (`2252058532023475`):** Resolve/appeal the Nov 14 restriction on `Admafia.marketing` so the shared Facebook admin profile carries zero unresolved asset flags across portfolios.
4. **Preserve Reviewer Login Timestamp:** Avoid logging into the submitted reviewer test workspace (`owner@emperorsmartsolutions.com`) unnecessarily so `/admin/users` immediately reveals the exact timestamp and IP when Meta's human reviewer logs in.

---

## 3. Day-21 (`2026-12-09`) Meta Developer Community Forum Escalation Copy

If no Meta reviewer has logged into `convoza.emperorsmartsolutions.com` by **Wednesday, Dec 9, 2026 (Day 21)** and Support Case `1505354708174412` has not resolved it, post the following in the official **Meta Developer Community Forum** (`WhatsApp Business Platform` / `App Review` tag, monitored by Meta Developer Operations):

### Forum Post Title
```text
App Review Pending 21+ Days (0 Required Actions, Verified Business) — App ID 4558736907726599 / Submission 4617245258542430
```

### Forum Post Body
```text
Hello Meta Developer Operations Team,

Our WhatsApp Business Cloud API App Review submission has passed the 20-day review window with 0 required actions and all automated verification checks green. Could a team member please check if our submission is stuck in manual routing?

- App ID: 4558736907726599
- Submission ID: 4617245258542430 (Internal Status ID: 4617245265209096)
- Submitted Date: November 18, 2026 (21+ days in "Review in progress")
- Verified Business Portfolio ID: 1015715961606549 (Approved)
- Tech Provider Onboarding v2: Step 1 Approved, Step 2 In Review
- Permissions Requested: whatsapp_business_messaging, whatsapp_business_management
- Open Direct Support Case ID: 1505354708174412 (Compliance Ticket: 29618203847817592)

Our live SaaS environment, webhook endpoint, connected WABA, and reviewer login credentials have maintained 100% continuous uptime since submission, and server logs show no reviewer login attempt yet.

Thank you very much for checking our routing status!
```

---

## 4. Immediate 10-Minute Post-Approval Go-Live Cutover Sequence

Execute in this exact order the moment `4558736907726599` flips to **`Approved`**:

1. **Meta Console — Brand Alignment (`App settings → Basic`):**
   - Change **Display name** from `Post Pilot` → **`CONVOZA`**.
   - Upload the official **Convoza** emerald square app icon (`1024x1024` PNG) and click **Save changes**.
2. **Meta Console — Detach Legacy Use Case (`Use cases`):**
   - Remove the unused **`Manage messaging & content on Instagram`** use case from App `4558736907726599` (Instagram belongs exclusively to standalone App `PulseDM` `1160744169718286`).
3. **Meta Console — Publish Live & Verify Tech Provider (`Publish` + `Become a partner`):**
   - Open `/apps/4558736907726599/go_live/`, verify all checkmarks green, and click **`Publish`**.
   - Open `Use cases → Connect with customers through WhatsApp → Become a partner` and confirm **`2 of 2 steps complete`** + Embedded Signup (`META_CONFIG_ID=1814167309810107`) active.
4. **Convoza Production Cutover (`95.111.242.173`):**
   - Take a pre-deploy PostgreSQL snapshot (`pg_dump`) on `95.111.242.173`.
   - Merge & deploy local branch `feat/wave2-and-seo` (Prisma schema migration, Wave-2 NestJS modules, Dashboard Softphone/Coexistence/AI/Connectors, Super Admin Meta Billing + Anti-Spam Firewall, and 47-route Technical SEO Website).
   - Rotate the public demo password on `owner@emperorsmartsolutions.com` via Super Admin or Dashboard settings.
   - Verify `https://convoza.emperorsmartsolutions.com/sitemap.xml`, `/robots.txt`, `/llms.txt`, and `/api/v1/health` return `HTTP 200`, then submit `sitemap.xml` in Google Search Console & Bing Webmaster Tools.
