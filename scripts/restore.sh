#!/usr/bin/env bash
# بازیابی بکاپ در یک دیتابیس «تست» (برای اثبات سالم بودن بکاپ؛ حداقل یک‌بار تست شود).
#   BACKUP_FILE=backups/king-....enc BACKUP_PASSPHRASE=... TARGET_DATABASE_URL=postgres://... ./restore.sh
# برای بازیابی روی دیتابیس واقعی، متغیر I_KNOW_THIS_IS_PRODUCTION=yes را هم بدهید.
set -euo pipefail
: "${BACKUP_FILE:?}" "${BACKUP_PASSPHRASE:?}" "${TARGET_DATABASE_URL:?}"
if [ "${I_KNOW_THIS_IS_PRODUCTION:-no}" != "yes" ]; then echo "→ بازیابی روی دیتابیس تست: $TARGET_DATABASE_URL"; fi
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$BACKUP_FILE" | gunzip | psql "$TARGET_DATABASE_URL" -v ON_ERROR_STOP=1 -q
echo "OK: بازیابی انجام شد. تعداد پیامک‌ها:"; psql "$TARGET_DATABASE_URL" -tAc "select count(*) from sms_messages"
