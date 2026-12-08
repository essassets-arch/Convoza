# 06 — ESS Infrastructure Registry Entry: CONVOZA (Secret-Free)

> **Security Policy:** Zero passwords, tokens, private keys, or raw connection strings are stored in this file. Only host aliases, loopback port bindings, container names, env variable names, and vault paths are recorded.

| Field | Verified Production Value (`2026-12-08`) |
| :--- | :--- |
| **Project / App** | `CONVOZA` (Official Meta WhatsApp Cloud API SaaS + Marketing Website) |
| **Compute Host** | `vps-contabo-main` (Ubuntu VPS, `62 GiB` RAM) |
| **Deployment Directory** | `/home/ubuntu/convoza` (`docker compose -p convoza --env-file .env.production -f docker-compose.production.yml`) |
| **Primary Domain** | `https://convoza.emperorsmartsolutions.com` (Let's Encrypt TLS via Host Nginx + Cloudflare Real-IP unwrap) |
| **Host Loopback Binding** | `127.0.0.1:8090` → `convoza-nginx:80` (zero public app/DB/Redis ports!) |
| **Internal Containers (`convoza_net`)** | `convoza-postgres` (`postgres:16-alpine`), `convoza-redis` (`redis:7.4-alpine`), `convoza-api` (`:4000`, healthy), `convoza-message-worker`, `convoza-campaign-worker`, `convoza-webhook-worker`, `convoza-website` (`:3000`), `convoza-dashboard` (`:3001`), `convoza-admin` (`:3002`), `convoza-nginx` (`:80`) |
| **Meta App & Portfolio** | App ID `4558736907726599` • Business Portfolio `1015715961606549` (Emperor Smart Solutions) • Embedded Signup Config ID `1814167309810107` • Approved Permissions: `whatsapp_business_messaging`, `whatsapp_business_management` |
| **Secret Vault & Env File** | `/home/ubuntu/convoza/.env.production` (`chmod 600`) • Rotated Owner Credential Note: `/root/backups/convoza_owner_rotated_credentials.txt` (`chmod 600`) |
| **Pre-Wave-3 Verified Snapshots** | DB: `/root/backups/convoza_db_pre_wave3_20261208_093157.sql.gz` (`chmod 600`) • Source: `/root/backups/convoza_src_pre_wave3_20261208_093157.tar.gz` (`chmod 600`) • Nginx: `/root/backups/nginx_convoza_pre_wave3.bak` |
| **Healthcheck Endpoint** | `https://convoza.emperorsmartsolutions.com/api/v1/health` (`HTTP 200`, Production Swagger `/api/docs` disabled `HTTP 404`) |
