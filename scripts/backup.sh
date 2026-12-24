#!/usr/bin/env bash
# بکاپ رمزنگاری‌شده از دیتابیس (schema public). نیاز: pg_dump, openssl, gzip
# استفاده (cron روزانه):
#   DATABASE_URL=postgres://... BACKUP_PASSPHRASE=... BACKUP_DIR=/safe/path ./backup.sh
# توجه: DATA_KEY (کلید رمزنگاری متن پیامک‌ها) را جداگانه و امن بکاپ بگیرید؛ بدون آن متن خام قابل خواندن نیست.
set -euo pipefail
: "${DATABASE_URL:?}" "${BACKUP_PASSPHRASE:?}"
# اگر BOT_TOKEN و ALERT_CHAT_ID تنظیم باشند، شکست بکاپ به تلگرام اطلاع داده می‌شود
trap '[ -n "${BOT_TOKEN:-}" ] && [ -n "${ALERT_CHAT_ID:-}" ] && curl -s -m 15 "https://api.telegram.org/bot${BOT_TOKEN}/sendMessage" -d chat_id="$ALERT_CHAT_ID" --data-urlencode text="❌ بکاپ KING SMS ناموفق بود" >/dev/null || true' ERR
DIR="${BACKUP_DIR:-./backups}"; KEEP_DAYS="${KEEP_DAYS:-14}"
mkdir -p "$DIR"
F="$DIR/king-$(date +%F-%H%M).sql.gz.enc"
pg_dump --no-owner --no-privileges --schema=public "$DATABASE_URL" | gzip \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -out "$F"
find "$DIR" -name 'king-*.enc' -mtime +"$KEEP_DAYS" -delete   # نگهداری چرخشی
echo "OK: $F ($(du -h "$F" | cut -f1))"
