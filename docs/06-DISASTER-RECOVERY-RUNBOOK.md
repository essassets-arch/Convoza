# ESS Disaster Recovery Runbook — CONVOZA + TalkNex (< 20-Minute Bare-Metal Recovery)

**Scope:** Full 3-2-1 encrypted backup and point-in-time recovery for **CONVOZA** (`convoza-postgres` + `.env.production` + Nginx) and **TalkNex** (`talknex-postgres` + `.env` + `docker-compose.yml`).

---

## 1. Automated 6-Hourly Encrypted Backup Architecture
- **Schedule (Cron on Contabo VPS):** `0 */6 * * * /opt/ess-dr-backup/ess-backup-r2.sh >> /var/log/ess_dr_backup.log 2>&1`
- **Database Consistency:** Runs `pg_dump --format=custom --compress=6` on both `convoza-postgres` and `talknex-postgres`, followed by `pg_restore --list` integrity verification **before** archiving.
- **Client-Side Encryption:** Every bundle is encrypted locally with `openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt` paired with a `.sha256` sidecar checksum before touching off-site storage.
- **Retention:** `7` days locally in `/root/backups/encrypted/` (`chmod 700`) and `30` days off-site in Cloudflare R2.

---

## 2. Zero-Code Cloudflare R2 Activation (1 Minute)
Edit `/root/backups/.dr-backup.env` (`chmod 600`) on the VPS and fill in the 4 Cloudflare R2 variables:

```bash
R2_ACCOUNT_ID="<your-cloudflare-account-id>"
R2_BUCKET="ess-dr-backups"
R2_ACCESS_KEY_ID="<your-r2-access-key-id>"
R2_SECRET_ACCESS_KEY="<your-r2-secret-access-key>"
DR_ALERT_WEBHOOK_URL="" # Optional Slack / WhatsApp / Uptime alert webhook
```

Then run one manual test to confirm off-site upload:
```bash
/opt/ess-dr-backup/ess-backup-r2.sh
/opt/ess-dr-backup/ess-restore-r2.sh --from-r2 --dry-run
```

> **CRITICAL:** Store a copy of `DR_BACKUP_PASSPHRASE` from `/root/backups/.dr-backup.env` inside your password manager / Bitwarden vault outside the VPS! Without that passphrase, encrypted `.enc` bundles cannot be decrypted.

---

## 3. Bare-Metal Recovery Procedure (< 20 Minutes)
1. **Provision Fresh Ubuntu 24.04 VPS** (4+ vCPU, 16 GB+ RAM) and install Docker Engine, Docker Compose plugin, `rclone`, and `openssl`.
2. **Open Required Firewall Ports (UFW):**
   ```bash
   ufw allow 22/tcp
   ufw allow 80,443/tcp
   ufw allow 40000:40500/udp
   ufw allow 50000:50100/udp
   ufw allow 5060/tcp && ufw allow 5060/udp
   ufw enable
   ```
3. **Clone Repos & Start Postgres Containers:**
   - Clone `convoza` to `/home/ubuntu/convoza` and `talknex` to `/home/ubuntu/talknex`.
   - Restore `/root/backups/.dr-backup.env` (`chmod 600`) with `DR_BACKUP_PASSPHRASE` and Cloudflare R2 credentials.
   - Start only `convoza-postgres` and `talknex-postgres` first (`docker compose up -d postgres`).
4. **Verify & Restore Latest Snapshot:**
   ```bash
   /opt/ess-dr-backup/ess-restore-r2.sh --from-r2 --dry-run
   /opt/ess-dr-backup/ess-restore-r2.sh --from-r2 --apply
   ```
5. **Bring Up Full Stack & Swap DNS:**
   - Copy decrypted `.env.production` / `.env` / Nginx configs into `/home/ubuntu/convoza` and `/home/ubuntu/talknex`.
   - Start full TalkNex (`docker compose up -d --build`) and CONVOZA (`docker compose -f docker-compose.production.yml --env-file .env.production up -d --build`).
   - Update Cloudflare `A` records for `convoza.emperorsmartsolutions.com` and `talknex.emperorsmartsolutions.com` to the new VPS IP.
6. **Post-Recovery Health Verification:**
   - `curl -fsS http://127.0.0.1:8085/health` (`dbConnected: true, redisConnected: true, maxWhatsAppConcurrency: 120`)
   - `curl -sI https://talknex.emperorsmartsolutions.com/login` (`HTTP 200`)
   - `curl -sI https://convoza.emperorsmartsolutions.com/dashboard/calls` (`HTTP 200`)

