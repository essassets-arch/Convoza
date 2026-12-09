#!/usr/bin/env bash
# ==============================================================================
# ESS 3-2-1 Automated Encrypted Off-Site DR Backup (CONVOZA + TalkNex -> Cloudflare R2)
# - Captures consistent PostgreSQL custom-format dumps (pg_dump -Fc -Z6)
# - Runs pg_restore --list integrity verification BEFORE encryption
# - Client-side encrypts with OpenSSL AES-256-CBC + PBKDF2 (200,000 iterations)
# - Generates SHA-256 checksum & enforces local (7d) + R2 (30d) retention
# - Zero-Code Flip: Local encrypted snapshots run immediately; Cloudflare R2
#   off-site upload activates automatically once R2_* vars are populated in
#   /root/backups/.dr-backup.env (chmod 600).
# ==============================================================================
set -Eeuo pipefail

ENV_FILE="${DR_ENV_FILE:-/root/backups/.dr-backup.env}"
if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

BACKUP_ROOT="${BACKUP_ROOT:-/root/backups}"
ENC_DIR="${BACKUP_ROOT}/encrypted"
LOCAL_RETENTION_DAYS="${LOCAL_RETENTION_DAYS:-7}"
R2_RETENTION_DAYS="${R2_RETENTION_DAYS:-30}"
CONVOZA_DIR="${CONVOZA_DIR:-/home/ubuntu/convoza}"
TALKNEX_DIR="${TALKNEX_DIR:-/home/ubuntu/talknex}"
CONVOZA_PG_CONTAINER="${CONVOZA_PG_CONTAINER:-convoza-postgres}"
TALKNEX_PG_CONTAINER="${TALKNEX_PG_CONTAINER:-talknex-postgres}"
TS="$(date -u +%Y%m%dT%H%M%SZ)"
WORK_DIR="$(mktemp -d /tmp/ess-dr-backup-${TS}.XXXXXX)"
BUNDLE_NAME="ess-dr-snapshot-${TS}.tar.gz"
ENC_FILE="${ENC_DIR}/${BUNDLE_NAME}.enc"
SHA_FILE="${ENC_FILE}.sha256"

send_alert() {
  local level="$1"
  local message="$2"
  echo "[$(date -u +%FT%TZ)] [${level}] ${message}" >&2
  if [[ -n "${DR_ALERT_WEBHOOK_URL:-}" ]]; then
    curl -fsS -m 10 -X POST -H "Content-Type: application/json" \
      -d "{\"level\":\"${level}\",\"service\":\"ess-dr-backup\",\"host\":\"$(hostname)\",\"timestamp\":\"$(date -u +%FT%TZ)\",\"message\":\"${message//\"/\'}\"}" \
      "${DR_ALERT_WEBHOOK_URL}" >/dev/null 2>&1 || true
  fi
}

cleanup() {
  rm -rf "${WORK_DIR}"
}
on_error() {
  local line="$1"
  send_alert "CRITICAL" "ESS DR backup failed at line ${line} (snapshot ${TS})"
  cleanup
  exit 1
}
trap 'on_error $LINENO' ERR
trap cleanup EXIT

mkdir -p "${ENC_DIR}"
chmod 700 "${BACKUP_ROOT}" "${ENC_DIR}"

if [[ -z "${DR_BACKUP_PASSPHRASE:-}" ]]; then
  echo "ERROR: DR_BACKUP_PASSPHRASE is not set in ${ENV_FILE}" >&2
  exit 1
fi

echo "[$(date -u +%FT%TZ)] Starting ESS 3-2-1 encrypted DR snapshot (${TS})..."

# 1. Dump CONVOZA PostgreSQL + verify integrity via pg_restore --list
CONVOZA_PG_USER="$(docker exec "${CONVOZA_PG_CONTAINER}" sh -c 'printf %s "${POSTGRES_USER:-postgres}"')"
CONVOZA_PG_DB="$(docker exec "${CONVOZA_PG_CONTAINER}" sh -c 'printf %s "${POSTGRES_DB:-convoza}"')"
echo "[1/5] Dumping ${CONVOZA_PG_CONTAINER} (${CONVOZA_PG_DB})..."
docker exec "${CONVOZA_PG_CONTAINER}" pg_dump -U "${CONVOZA_PG_USER}" -d "${CONVOZA_PG_DB}" --format=custom --compress=6 > "${WORK_DIR}/convoza.dump"
test -s "${WORK_DIR}/convoza.dump"
docker exec -i "${CONVOZA_PG_CONTAINER}" pg_restore --list < "${WORK_DIR}/convoza.dump" > "${WORK_DIR}/convoza.toc"
CONVOZA_TOC_LINES="$(wc -l < "${WORK_DIR}/convoza.toc")"
[[ "${CONVOZA_TOC_LINES}" -gt 10 ]]

# 2. Dump TalkNex PostgreSQL + verify integrity via pg_restore --list
TALKNEX_PG_USER="$(docker exec "${TALKNEX_PG_CONTAINER}" sh -c 'printf %s "${POSTGRES_USER:-talknex_user}"')"
TALKNEX_PG_DB="$(docker exec "${TALKNEX_PG_CONTAINER}" sh -c 'printf %s "${POSTGRES_DB:-talknex_db}"')"
echo "[2/5] Dumping ${TALKNEX_PG_CONTAINER} (${TALKNEX_PG_DB})..."
docker exec "${TALKNEX_PG_CONTAINER}" pg_dump -U "${TALKNEX_PG_USER}" -d "${TALKNEX_PG_DB}" --format=custom --compress=6 > "${WORK_DIR}/talknex.dump"
test -s "${WORK_DIR}/talknex.dump"
docker exec -i "${TALKNEX_PG_CONTAINER}" pg_restore --list < "${WORK_DIR}/talknex.dump" > "${WORK_DIR}/talknex.toc"
TALKNEX_TOC_LINES="$(wc -l < "${WORK_DIR}/talknex.toc")"
[[ "${TALKNEX_TOC_LINES}" -gt 10 ]]

# 3. Collect production env & Nginx configs (never node_modules or caches)
echo "[3/5] Archiving env & reverse proxy configs..."
mkdir -p "${WORK_DIR}/configs/convoza" "${WORK_DIR}/configs/talknex" "${WORK_DIR}/configs/nginx"
[[ -f "${CONVOZA_DIR}/.env.production" ]] && cp "${CONVOZA_DIR}/.env.production" "${WORK_DIR}/configs/convoza/.env.production"
[[ -f "${CONVOZA_DIR}/docker-compose.production.yml" ]] && cp "${CONVOZA_DIR}/docker-compose.production.yml" "${WORK_DIR}/configs/convoza/"
[[ -d "${CONVOZA_DIR}/infrastructure/nginx" ]] && cp -r "${CONVOZA_DIR}/infrastructure/nginx/." "${WORK_DIR}/configs/nginx/"
[[ -f "${TALKNEX_DIR}/.env" ]] && cp "${TALKNEX_DIR}/.env" "${WORK_DIR}/configs/talknex/.env"
[[ -f "${TALKNEX_DIR}/docker-compose.yml" ]] && cp "${TALKNEX_DIR}/docker-compose.yml" "${WORK_DIR}/configs/talknex/"

cat > "${WORK_DIR}/manifest.json" <<EOF
{
  "timestampUtc": "${TS}",
  "host": "$(hostname)",
  "convozaDb": "${CONVOZA_PG_DB}",
  "convozaTocEntries": ${CONVOZA_TOC_LINES},
  "talknexDb": "${TALKNEX_PG_DB}",
  "talknexTocEntries": ${TALKNEX_TOC_LINES},
  "cipher": "aes-256-cbc-pbkdf2-200000"
}
EOF

# 4. Tar + Client-Side AES-256-CBC PBKDF2 Encryption + SHA-256 Checksum
echo "[4/5] Creating client-side encrypted bundle..."
tar -czf "${WORK_DIR}/${BUNDLE_NAME}" -C "${WORK_DIR}" convoza.dump talknex.dump configs manifest.json
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt \
  -in "${WORK_DIR}/${BUNDLE_NAME}" \
  -out "${ENC_FILE}" \
  -pass env:DR_BACKUP_PASSPHRASE
chmod 600 "${ENC_FILE}"
(cd "${ENC_DIR}" && sha256sum "$(basename "${ENC_FILE}")" > "$(basename "${SHA_FILE}")")
chmod 600 "${SHA_FILE}"
ENC_SIZE="$(du -h "${ENC_FILE}" | awk '{print $1}')"
echo "    Encrypted bundle ready: ${ENC_FILE} (${ENC_SIZE})"

# 5. Off-Site Cloudflare R2 Upload (auto-enabled when R2 credentials are set)
if [[ -n "${R2_ACCOUNT_ID:-}" && -n "${R2_BUCKET:-}" && -n "${R2_ACCESS_KEY_ID:-}" && -n "${R2_SECRET_ACCESS_KEY:-}" ]]; then
  echo "[5/5] Uploading encrypted snapshot to Cloudflare R2 bucket '${R2_BUCKET}'..."
  R2_PREFIX="${R2_PREFIX:-ess-dr-backups}"
  R2_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
  if command -v rclone >/dev/null 2>&1; then
    RCLONE_CONFIG_R2_TYPE=s3 \
    RCLONE_CONFIG_R2_PROVIDER=Cloudflare \
    RCLONE_CONFIG_R2_ACCESS_KEY_ID="${R2_ACCESS_KEY_ID}" \
    RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="${R2_SECRET_ACCESS_KEY}" \
    RCLONE_CONFIG_R2_ENDPOINT="${R2_ENDPOINT}" \
    RCLONE_CONFIG_R2_ACL=private \
    rclone copy "${ENC_FILE}" "r2:${R2_BUCKET}/${R2_PREFIX}/" --no-traverse
    RCLONE_CONFIG_R2_TYPE=s3 \
    RCLONE_CONFIG_R2_PROVIDER=Cloudflare \
    RCLONE_CONFIG_R2_ACCESS_KEY_ID="${R2_ACCESS_KEY_ID}" \
    RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="${R2_SECRET_ACCESS_KEY}" \
    RCLONE_CONFIG_R2_ENDPOINT="${R2_ENDPOINT}" \
    RCLONE_CONFIG_R2_ACL=private \
    rclone copy "${SHA_FILE}" "r2:${R2_BUCKET}/${R2_PREFIX}/" --no-traverse
    # Enforce 30-day off-site rolling retention
    RCLONE_CONFIG_R2_TYPE=s3 \
    RCLONE_CONFIG_R2_PROVIDER=Cloudflare \
    RCLONE_CONFIG_R2_ACCESS_KEY_ID="${R2_ACCESS_KEY_ID}" \
    RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="${R2_SECRET_ACCESS_KEY}" \
    RCLONE_CONFIG_R2_ENDPOINT="${R2_ENDPOINT}" \
    rclone delete --min-age "${R2_RETENTION_DAYS}d" "r2:${R2_BUCKET}/${R2_PREFIX}/" || true
    echo "    Off-site Cloudflare R2 upload & ${R2_RETENTION_DAYS}d retention complete."
  else
    send_alert "WARNING" "R2 credentials configured but rclone is not installed; snapshot kept locally at ${ENC_FILE}"
  fi
else
  echo "[5/5] Cloudflare R2 credentials not set yet in ${ENV_FILE} — local encrypted snapshot verified & stored (ready for zero-code R2 flip)."
fi

# Local retention pruning (keep last 7 days)
find "${ENC_DIR}" -maxdepth 1 -type f \( -name "ess-dr-snapshot-*.tar.gz.enc" -o -name "ess-dr-snapshot-*.sha256" \) -mtime +"${LOCAL_RETENTION_DAYS}" -delete

echo "[$(date -u +%FT%TZ)] ESS_DR_BACKUP_OK snapshot=${BUNDLE_NAME}.enc size=${ENC_SIZE} convoza_toc=${CONVOZA_TOC_LINES} talknex_toc=${TALKNEX_TOC_LINES}"
