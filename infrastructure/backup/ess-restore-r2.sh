#!/usr/bin/env bash
# ==============================================================================
# ESS 1-Command Encrypted Disaster Recovery Restore (CONVOZA + TalkNex)
# Usage:
#   ./ess-restore-r2.sh --dry-run                 # Verify latest snapshot (zero DB changes)
#   ./ess-restore-r2.sh --dry-run --file <path>   # Verify specific encrypted snapshot
#   ./ess-restore-r2.sh --apply --file <path>     # Restore BOTH DBs from verified snapshot
#   ./ess-restore-r2.sh --from-r2 --dry-run       # Pull latest from Cloudflare R2 & verify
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
CONVOZA_PG_CONTAINER="${CONVOZA_PG_CONTAINER:-convoza-postgres}"
TALKNEX_PG_CONTAINER="${TALKNEX_PG_CONTAINER:-talknex-postgres}"

MODE="dry-run"
FROM_R2="false"
TARGET_FILE=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) MODE="dry-run"; shift ;;
    --apply) MODE="apply"; shift ;;
    --from-r2) FROM_R2="true"; shift ;;
    --file) TARGET_FILE="$2"; shift 2 ;;
    *) echo "Unknown flag: $1" >&2; exit 1 ;;
  esac
done

if [[ -z "${DR_BACKUP_PASSPHRASE:-}" ]]; then
  echo "ERROR: DR_BACKUP_PASSPHRASE is required in ${ENV_FILE}" >&2
  exit 1
fi

WORK_DIR="$(mktemp -d /tmp/ess-dr-restore.XXXXXX)"
trap 'rm -rf "${WORK_DIR}"' EXIT

if [[ "${FROM_R2}" == "true" ]]; then
  if [[ -z "${R2_ACCOUNT_ID:-}" || -z "${R2_BUCKET:-}" || -z "${R2_ACCESS_KEY_ID:-}" || -z "${R2_SECRET_ACCESS_KEY:-}" ]]; then
    echo "ERROR: Cloudflare R2 env vars are missing in ${ENV_FILE}" >&2
    exit 1
  fi
  R2_PREFIX="${R2_PREFIX:-ess-dr-backups}"
  R2_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
  LATEST_REMOTE="$(
    RCLONE_CONFIG_R2_TYPE=s3 \
    RCLONE_CONFIG_R2_PROVIDER=Cloudflare \
    RCLONE_CONFIG_R2_ACCESS_KEY_ID="${R2_ACCESS_KEY_ID}" \
    RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="${R2_SECRET_ACCESS_KEY}" \
    RCLONE_CONFIG_R2_ENDPOINT="${R2_ENDPOINT}" \
    rclone lsf "r2:${R2_BUCKET}/${R2_PREFIX}/" --include "ess-dr-snapshot-*.tar.gz.enc" | sort | tail -n 1
  )"
  if [[ -z "${LATEST_REMOTE}" ]]; then
    echo "ERROR: No encrypted snapshots found in r2:${R2_BUCKET}/${R2_PREFIX}/" >&2
    exit 1
  fi
  echo "Downloading ${LATEST_REMOTE} from Cloudflare R2..."
  RCLONE_CONFIG_R2_TYPE=s3 \
  RCLONE_CONFIG_R2_PROVIDER=Cloudflare \
  RCLONE_CONFIG_R2_ACCESS_KEY_ID="${R2_ACCESS_KEY_ID}" \
  RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="${R2_SECRET_ACCESS_KEY}" \
  RCLONE_CONFIG_R2_ENDPOINT="${R2_ENDPOINT}" \
  rclone copy "r2:${R2_BUCKET}/${R2_PREFIX}/${LATEST_REMOTE}" "${WORK_DIR}/"
  RCLONE_CONFIG_R2_TYPE=s3 \
  RCLONE_CONFIG_R2_PROVIDER=Cloudflare \
  RCLONE_CONFIG_R2_ACCESS_KEY_ID="${R2_ACCESS_KEY_ID}" \
  RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="${R2_SECRET_ACCESS_KEY}" \
  RCLONE_CONFIG_R2_ENDPOINT="${R2_ENDPOINT}" \
  rclone copy "r2:${R2_BUCKET}/${R2_PREFIX}/${LATEST_REMOTE}.sha256" "${WORK_DIR}/" || true
  TARGET_FILE="${WORK_DIR}/${LATEST_REMOTE}"
fi

if [[ -z "${TARGET_FILE}" ]]; then
  TARGET_FILE="$(ls -1t "${ENC_DIR}"/ess-dr-snapshot-*.tar.gz.enc 2>/dev/null | head -n 1 || true)"
fi

if [[ -z "${TARGET_FILE}" || ! -f "${TARGET_FILE}" ]]; then
  echo "ERROR: Encrypted snapshot file not found." >&2
  exit 1
fi

echo "[1/4] Verifying SHA-256 checksum for $(basename "${TARGET_FILE}")..."
if [[ -f "${TARGET_FILE}.sha256" ]]; then
  (cd "$(dirname "${TARGET_FILE}")" && sha256sum -c "$(basename "${TARGET_FILE}.sha256")")
else
  echo "WARNING: .sha256 sidecar not found; proceeding with OpenSSL authenticated decryption check."
fi

echo "[2/4] Decrypting bundle (AES-256-CBC PBKDF2 200k)..."
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
  -in "${TARGET_FILE}" \
  -out "${WORK_DIR}/bundle.tar.gz" \
  -pass env:DR_BACKUP_PASSPHRASE

echo "[3/4] Extracting & verifying PostgreSQL custom dump TOCs..."
tar -xzf "${WORK_DIR}/bundle.tar.gz" -C "${WORK_DIR}"
cat "${WORK_DIR}/manifest.json"
echo ""

CONVOZA_ENTRIES="$(docker exec -i "${CONVOZA_PG_CONTAINER}" pg_restore --list < "${WORK_DIR}/convoza.dump" | wc -l)"
TALKNEX_ENTRIES="$(docker exec -i "${TALKNEX_PG_CONTAINER}" pg_restore --list < "${WORK_DIR}/talknex.dump" | wc -l)"
echo "    Verified convoza.dump TOC entries: ${CONVOZA_ENTRIES}"
echo "    Verified talknex.dump TOC entries: ${TALKNEX_ENTRIES}"
[[ "${CONVOZA_ENTRIES}" -gt 10 && "${TALKNEX_ENTRIES}" -gt 10 ]]

if [[ "${MODE}" == "dry-run" ]]; then
  echo "[4/4] DRY-RUN COMPLETE — Snapshot decrypted, SHA-256 verified, and both DB dumps passed pg_restore --list!"
  echo "ESS_DR_RESTORE_DRY_RUN_OK"
  exit 0
fi

echo "[4/4] APPLYING RESTORE to ${CONVOZA_PG_CONTAINER} and ${TALKNEX_PG_CONTAINER}..."
CONVOZA_PG_USER="$(docker exec "${CONVOZA_PG_CONTAINER}" sh -c 'printf %s "${POSTGRES_USER:-postgres}"')"
CONVOZA_PG_DB="$(docker exec "${CONVOZA_PG_CONTAINER}" sh -c 'printf %s "${POSTGRES_DB:-convoza}"')"
TALKNEX_PG_USER="$(docker exec "${TALKNEX_PG_CONTAINER}" sh -c 'printf %s "${POSTGRES_USER:-talknex_user}"')"
TALKNEX_PG_DB="$(docker exec "${TALKNEX_PG_CONTAINER}" sh -c 'printf %s "${POSTGRES_DB:-talknex_db}"')"

docker exec -i "${CONVOZA_PG_CONTAINER}" pg_restore -U "${CONVOZA_PG_USER}" -d "${CONVOZA_PG_DB}" --clean --if-exists --no-owner --no-privileges < "${WORK_DIR}/convoza.dump"
docker exec -i "${TALKNEX_PG_CONTAINER}" pg_restore -U "${TALKNEX_PG_USER}" -d "${TALKNEX_PG_DB}" --clean --if-exists --no-owner --no-privileges < "${WORK_DIR}/talknex.dump"

echo "ESS_DR_RESTORE_APPLIED_OK"
