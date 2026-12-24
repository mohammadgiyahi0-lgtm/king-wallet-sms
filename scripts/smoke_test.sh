#!/usr/bin/env bash
# تست دودی سرور: جفت‌سازی دستگاه -> ساخت سفارش -> ارسال پیامک
# استفاده:
#   BASE=https://<ref>.supabase.co/functions/v1/king-sms-server \
#   PAIR_CODE=ABCD2345 ORDERS_API_KEY=... SHOP_ID=<uuid> SENDER=BANKNAME ./smoke_test.sh
set -euo pipefail
: "${BASE:?}" "${PAIR_CODE:?}" "${ORDERS_API_KEY:?}" "${SHOP_ID:?}" "${SENDER:?}"
J='content-type: application/json'

echo "1) جفت‌سازی"
R=$(curl -s "$BASE/pair" -H "$J" -d "{\"code\":\"$PAIR_CODE\",\"name\":\"test-device\",\"platform\":\"android\",\"app_version\":\"0.1\"}")
echo "$R"
TOKEN=$(echo "$R" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')

echo "2) heartbeat"
curl -s "$BASE/heartbeat" -H "$J" -H "authorization: Bearer $TOKEN" -d '{"queue_size":0,"modem_status":"ok"}'; echo

echo "3) ساخت سفارش ۱٬۵۰۰٬۰۰۰ ریال"
curl -s "$BASE/orders" -H "$J" -H "x-api-key: $ORDERS_API_KEY" \
  -d "{\"shop_id\":\"$SHOP_ID\",\"amount\":1500000,\"ref\":\"smoke-$(date +%s)\"}"; echo

echo "4) ارسال پیامک نمونه (فرمت را با پیامک واقعی بانک جایگزین کنید)"
curl -s "$BASE/sms" -H "$J" -H "authorization: Bearer $TOKEN" \
  -d "{\"sender\":\"$SENDER\",\"body\":\"واریز 1,500,000 ریال کارت ****1234 مانده 9,500,000\",\"received_at\":\"$(date -u +%FT%TZ)\"}"; echo

echo "5) ارسال مجدد همان پیامک (باید duplicate شود)"
curl -s "$BASE/sms" -H "$J" -H "authorization: Bearer $TOKEN" \
  -d "{\"sender\":\"$SENDER\",\"body\":\"واریز 1,500,000 ریال کارت ****1234 مانده 9,500,000\",\"received_at\":\"$(date -u +%FT%TZ)\"}"; echo
