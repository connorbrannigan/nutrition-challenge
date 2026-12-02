#!/usr/bin/env bash
# Nightly database backup to Linode Object Storage (research R15). Run from cron on the host:
#   15 3 * * * /opt/nutrition-challenge/deploy/backup.sh >> /var/log/nutrition-backup.log 2>&1
# Needs s3cmd configured for Object Storage (s3cmd --configure) and BACKUP_BUCKET in deploy/.env.
set -euo pipefail
cd "$(dirname "$0")"
BACKUP_BUCKET=$(grep -E '^BACKUP_BUCKET=' .env | cut -d= -f2-)
: "${BACKUP_BUCKET:?set BACKUP_BUCKET in deploy/.env}"
file="nutrition-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"

docker compose -f compose.prod.yml --env-file .env exec -T postgres \
  pg_dump -U postgres -d nutrition --format=plain --no-owner | gzip > "/tmp/$file"
s3cmd put "/tmp/$file" "$BACKUP_BUCKET/$file"
rm -f "/tmp/$file"
echo "$(date -u +%FT%TZ) backed up $file"
