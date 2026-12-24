#!/usr/bin/env bash
# پایش ساده برای cron (مثلاً هر ۵ دقیقه): دیسک، دیتابیس، صف/بررسی دستی، دستگاه‌های آفلاین، تازگی بکاپ.
# در صورت مشکل، به تلگرام هشدار می‌دهد (بدون BOT_TOKEN فقط روی خروجی چاپ می‌کند = dry-run).
#   DATABASE_URL=postgres://...  BOT_TOKEN=...  ALERT_CHAT_ID=<id>  BACKUP_DIR=/safe/path  ./healthcheck.sh
# اختیاری: DISK_PATH=/  DISK_LIMIT_PCT=85  MAX_QUEUE=50  MAX_BACKUP_AGE_HOURS=26  STATE_FILE=/tmp/king-health.state
# کد خروج: 0 سالم، 1 مشکل‌دار.
set -uo pipefail
ALERTS=()
q() { psql "$DATABASE_URL" -tAc "$1" 2>/dev/null | tr -d '[:space:]'; }

# ۱) دیسک
P="${DISK_PATH:-/}"; LIM="${DISK_LIMIT_PCT:-85}"
used=$(df -P "$P" 2>/dev/null | awk 'NR==2{gsub("%","",$5);print $5}')
[ -n "${used:-}" ] && [ "$used" -ge "$LIM" ] && ALERTS+=("💽 دیسک «$P» پر شده: ${used}٪ (حد ${LIM}٪)")

# ۲) دیتابیس و صف‌ها
if [ -n "${DATABASE_URL:-}" ]; then
  if [ "$(q 'select 1')" != "1" ]; then
    ALERTS+=("🗄️ دیتابیس در دسترس نیست")
  else
    n=$(q "select count(*) from sms_messages where status='needs_review' and created_at < now() - interval '30 minutes'")
    [ "${n:-0}" -gt 0 ] && ALERTS+=("⚠️ ${n} پیامک بیش از ۳۰ دقیقه منتظر بررسی دستی است")
    n=$(q "select count(*) from devices where is_active and last_seen_at < now() - interval '10 minutes'")
    [ "${n:-0}" -gt 0 ] && ALERTS+=("🔴 ${n} دستگاه فعال بیش از ۱۰ دقیقه آفلاین است")
    n=$(q "select coalesce(sum(queue_size),0) from devices where is_active")
    [ "${n:-0}" -gt "${MAX_QUEUE:-50}" ] && ALERTS+=("📥 صف ارسال معوق دستگاه‌ها بزرگ است: ${n}")
    n=$(q "select count(*) from devices where is_active and modem_status='error'")
    [ "${n:-0}" -gt 0 ] && ALERTS+=("📡 ${n} دستگاه خطای مودم دارد")
  fi
fi

# ۳) بکاپ
if [ -n "${BACKUP_DIR:-}" ]; then
  H="${MAX_BACKUP_AGE_HOURS:-26}"
  [ -z "$(find "$BACKUP_DIR" -name 'king-*.enc' -mmin -$((H * 60)) 2>/dev/null | head -1)" ] && ALERTS+=("💾 در ${H} ساعت گذشته بکاپ تازه‌ای ثبت نشده")
fi

[ ${#ALERTS[@]} -eq 0 ] && { echo "OK"; exit 0; }
MSG=$(printf '%s\n' "KING SMS — هشدار پایش" "${ALERTS[@]}")
echo "$MSG"
if [ -n "${BOT_TOKEN:-}" ] && [ -n "${ALERT_CHAT_ID:-}" ]; then
  # جلوگیری از اسپم: همان پیام را حداکثر هر یک ساعت یک‌بار بفرست
  S="${STATE_FILE:-/tmp/king-health.state}"; H1=$(printf '%s' "$MSG" | sha256sum | cut -d' ' -f1); NOW=$(date +%s)
  if [ -f "$S" ] && [ "$(cut -d' ' -f1 "$S")" = "$H1" ] && [ $((NOW - $(cut -d' ' -f2 "$S"))) -lt 3600 ]; then exit 1; fi
  echo "$H1 $NOW" > "$S"
  curl -s -m 15 "https://api.telegram.org/bot${BOT_TOKEN}/sendMessage" -d chat_id="$ALERT_CHAT_ID" --data-urlencode text="$MSG" >/dev/null || true
fi
exit 1
