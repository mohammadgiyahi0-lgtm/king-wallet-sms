#!/usr/bin/env bash
# آزمون پذیرش خودکار سمت سرور (بخشی از «معیارهای پذیرش» سند). پیش‌نیاز:
#  - فرستنده مجاز SENDER ثبت شده، یک کد جفت‌سازی تازه (PAIR_CODE) از /newcode یا داشبورد
#  - فقط برای این آزمون: require_balance_check را در «تنظیمات» داشبورد خاموش کنید (و بعد از تست دوباره روشن)
# استفاده:
#   BASE=https://<ref>.supabase.co/functions/v1/king-sms-server PAIR_CODE=ABCD2345 \
#   ORDERS_API_KEY=... SHOP_ID=<uuid> SENDER=BANKNAME ./acceptance_test.sh
set -uo pipefail
: "${BASE:?}" "${PAIR_CODE:?}" "${ORDERS_API_KEY:?}" "${SHOP_ID:?}" "${SENDER:?}"
J='content-type: application/json'; pass=0; fail=0
chk(){ if [ "$2" = "$3" ]; then echo "PASS  $1"; pass=$((pass+1)); else echo "FAIL  $1 (got '$2', want '$3')"; fail=$((fail+1)); fi; }
jf(){ sed -n "s/.*\"$1\":\"\{0,1\}\([^\",}]*\).*/\1/p" | head -1; }
code(){ curl -s -o /dev/null -w '%{http_code}' "$@"; }
now(){ date -u +%FT%TZ; }
sms(){ curl -s "$BASE/sms" -H "$J" -H "authorization: Bearer $TOKEN" -d "{\"sender\":\"${3:-$SENDER}\",\"body\":\"$1 #$RANDOM\",\"received_at\":\"$(now)\"$2}"; }
order(){ curl -s "$BASE/orders" -H "$J" -H "x-api-key: $ORDERS_API_KEY" -d "{\"shop_id\":\"$SHOP_ID\",\"amount\":$1,\"ref\":\"acc-$RANDOM$RANDOM\"$2}"; }

R=$(curl -s "$BASE/pair" -H "$J" -d "{\"code\":\"$PAIR_CODE\",\"name\":\"acceptance\",\"platform\":\"android\"}")
TOKEN=$(echo "$R" | jf token); chk "جفت‌سازی با کد معتبر" "$([ -n "$TOKEN" ] && echo yes)" yes
chk "استفاده مجدد از کد یک‌بارمصرف رد می‌شود" "$(code "$BASE/pair" -H "$J" -d "{\"code\":\"$PAIR_CODE\",\"name\":\"x\",\"platform\":\"android\"}")" 403
chk "ارسال بدون توکن → 401" "$(code "$BASE/sms" -H "$J" -d '{}')" 401
chk "فرستنده غیرمجاز → 403" "$(code "$BASE/sms" -H "$J" -H "authorization: Bearer $TOKEN" -d "{\"sender\":\"RANDOMXYZ\",\"body\":\"واریز 1,000 ریال\"}")" 403

order 1234000 >/dev/null; chk "تطبیق صحیح → تأیید خودکار" "$(sms 'واریز 1,234,000 ریال' | jf status)" confirmed
chk "پیامک بدون سفارش → بررسی دستی" "$(sms 'واریز 777,000 ریال' | jf match_result)" unmatched

order 555000 >/dev/null; order 555000 >/dev/null
chk "چند سفارش هم‌مبلغ → ambiguous" "$(sms 'واریز 555,000 ریال' | jf match_result)" ambiguous_orders

order 666000 ',"card_last4":"1111"' >/dev/null
chk "کارت نامنطبق → card_mismatch" "$(sms 'واریز 666,000 ریال کارت ****2222' | jf match_result)" card_mismatch

O=$(order 888000 | jf id); curl -s "$BASE/orders/cancel" -H "$J" -H "x-api-key: $ORDERS_API_KEY" -d "{\"order_id\":\"$O\"}" >/dev/null
chk "سفارش لغوشده تأیید نمی‌شود" "$(sms 'واریز 888,000 ریال' | jf match_result)" order_cancelled

B="واریز 321,000 ریال یکتا$RANDOM"; T=$(now)
S1=$(curl -s "$BASE/sms" -H "$J" -H "authorization: Bearer $TOKEN" -d "{\"sender\":\"$SENDER\",\"body\":\"$B\",\"received_at\":\"$T\",\"client_id\":\"cid-$B\"}")
S2=$(curl -s "$BASE/sms" -H "$J" -H "authorization: Bearer $TOKEN" -d "{\"sender\":\"$SENDER\",\"body\":\"$B\",\"received_at\":\"$T\",\"client_id\":\"cid-$B\"}")
chk "ارسال مجدد (Retry) تکراری شناخته می‌شود" "$(echo "$S2" | jf duplicate)" true
chk "ارسال مجدد همان شناسه سرور را برمی‌گرداند" "$(echo "$S2" | jf server_id)" "$(echo "$S1" | jf server_id)"

NEW=$(curl -s "$BASE/rotate" -H "$J" -H "authorization: Bearer $TOKEN" -d '{}' | jf token)
chk "چرخش توکن: توکن قدیمی باطل می‌شود" "$(code "$BASE/config" -H "authorization: Bearer $TOKEN")" 401
chk "چرخش توکن: توکن جدید کار می‌کند" "$(code "$BASE/config" -H "authorization: Bearer $NEW")" 200

echo "----"; echo "نتیجه: $pass موفق، $fail ناموفق"; [ "$fail" -eq 0 ]
