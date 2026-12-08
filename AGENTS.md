# CONVOZA — Local Engineering Rules & Boundaries (`AGENTS.md`)

- **Project Type:** `SAAS_APP` + `WEBSITE` (Monorepo)
- **Owner:** Emperor Smart Solutions (`business_id=1015715961606549`)
- **Stack:** Turborepo / npm workspaces • NestJS 10 + Prisma + PostgreSQL + Socket.IO (`apps/api`) • Background Workers (`workers/*`) • Next.js 14 App Router + Tailwind (`apps/dashboard`, `apps/admin`, `apps/website`)

## 1. Non-Negotiable Safety & Security Rules
1. **Production Deployment Safety Gate:** Always capture a timestamped PostgreSQL `pg_dump` + source snapshot in `/root/backups/` (`chmod 600`) on Contabo VPS `95.111.242.173` before deploying updates to `https://convoza.emperorsmartsolutions.com` (Meta App ID `4558736907726599` is officially Approved & Published Live as `CONVOZA`).
2. **Tenant Isolation (`TenantGuard`):** Every tenant query MUST scope by `organizationId` resolved from verified JWT membership or `x-api-key` (`cvz_live_...`). Never trust client-supplied `organizationId`.
3. **Server-Side Phone Masking:** When `organization.maskAgentPhones === true`, `AGENT` and `VIEWER` roles MUST receive masked phone numbers (`+91 •••• ••1080`) in both REST responses and Socket.IO broadcasts (`org_<id>_masked` room).
4. **SSRF & Secret Encryption:** Every third-party webhook, Custom LLM URL, or Voice-AI URL MUST pass `assertSafeExternalUrl()` before HTTP dispatch. All tokens, API keys, and webhook secrets MUST be encrypted at rest via `encryptSecret()` (`AES-256-GCM`).
5. **Financial Precision:** Store and compute all wallet balances, Meta costs, and GST amounts in integer **INR Paise** (`100 paise = ₹1.00`). Never use floating-point math for ledger balances.

## 2. Core Build & Verification Commands
- Validate & generate Prisma client: `npx prisma validate --schema=apps/api/prisma/schema.prisma && npx prisma generate --schema=apps/api/prisma/schema.prisma`
- Build shared packages: `npm run build -w @convoza/shared-types && npm run build -w @convoza/configuration && npm run build -w @convoza/validation && npm run build -w @convoza/ui`
- Run API unit & security tests: `npm test -w @convoza/api`
- Typecheck & build all apps: `npm run build --workspaces --if-present`
