#!/usr/bin/env bash
# «آنلاین‌سازی با یک دستور» KING SMS: چک‌لیست + ساخت رازها + اجرای مراحل راه‌اندازی سرور.
# هر کاری که انجام می‌دهد قبلش چاپ می‌شود؛ هیچ رازی در خروجی چاپ نمی‌شود.
#
#   bash scripts/go_online.sh --gen-env              ساخت .env با رازهای تصادفی (BOT_TOKEN را خودتان بگذارید)
#   bash scripts/go_online.sh --check                بررسی آفلاین: .env، رازها، مایگریشن‌ها، ابزارها (بدون اینترنت)
#   bash scripts/go_online.sh --apply <project-ref> [--dry-run]
#                                                   پیوند پروژه ← db push ← secrets ← deploy ← وب‌هوک تلگرام ← راهنمای cron/داشبورد
# متغیر ENV_FILE برای مسیر دیگری از .env (پیش‌فرض: .env کنار پروژه).
set -u
cd "$(dirname "$0")/.."
ENV_FILE="${ENV_FILE:-.env}"; MODE=""; REF=""; DRY=0
while [ $# -gt 0 ]; do case "$1" in
  --gen-env) MODE=gen ;; --check) MODE=check ;; --dry-run) DRY=1 ;;
  --apply) MODE=apply; REF="${2:-}"; shift ;;
  *) echo "گزینه‌ی ناشناخته: $1"; exit 2 ;; esac; shift; done
[ -z "$MODE" ] && { sed -n 2,11p "$0" | sed 's/^# \{0,1\}//'; exit 2; }

ok() { echo "  ✓ $1"; }; bad=0; no() { echo "  ✗ $1"; bad=1; }; warn() { echo "  ⚠ $1"; }
val() { grep -E "^$1=" "$ENV_FILE" 2>/dev/null | head -1 | cut -d= -f2-; }
rnd() { openssl rand -base64 "$1" 2>/dev/null | tr -d '\n=+/' | cut -c1-"$2"; }

if [ "$MODE" = gen ]; then
  [ -e "$ENV_FILE" ] && { echo "✗ $ENV_FILE از قبل هست؛ برای جلوگیری از نابودی رازها دست نمی‌زنم. آن را حذف یا جابه‌جا کنید."; exit 1; }
  command -v openssl >/dev/null || { echo "✗ openssl نصب نیست."; exit 1; }
  {
    echo "# ساخته‌شده با scripts/go_online.sh — این فایل را هرگز commit نکنید (در .gitignore هست)"
    echo "BOT_TOKEN="
    echo "TELEGRAM_WEBHOOK_SECRET=$(rnd 36 40)"
    echo "DATA_KEY=$(openssl rand -base64 32)"
    echo "CRON_SECRET=$(rnd 36 40)"
    echo "ORDERS_API_KEY=$(rnd 36 40)"
  } > "$ENV_FILE"; chmod 600 "$ENV_FILE" 2>/dev/null
  echo "✓ $ENV_FILE ساخته شد (رازها تصادفی). فقط BOT_TOKEN را از @BotFather بگذارید، بعد:  bash scripts/go_online.sh --check"
  echo "⚠ از DATA_KEY یک نسخه‌ی امن بگیرید (مدیر رمز). بدون آن، متن رمزشده‌ی پیامک‌ها برای همیشه خوانا نمی‌شود."; exit 0
fi

echo "== بررسی آمادگی =="
echo "• فایل رازها"
if [ ! -f "$ENV_FILE" ]; then no "$ENV_FILE نیست  (ساخت:  bash scripts/go_online.sh --gen-env)"; else
  ok "$ENV_FILE هست"
  t=$(val BOT_TOKEN); [[ "$t" =~ ^[0-9]{6,12}:[A-Za-z0-9_-]{30,}$ ]] && ok "BOT_TOKEN قالب درست دارد" || no "BOT_TOKEN خالی یا نامعتبر (قالب 123456:ABC… از @BotFather)"
  for k in TELEGRAM_WEBHOOK_SECRET CRON_SECRET ORDERS_API_KEY; do v=$(val $k); [ "${#v}" -ge 24 ] && ok "$k به‌اندازه‌ی کافی بلند است" || no "$k خالی یا کوتاه‌تر از ۲۴ نویسه"; done
  v=$(val DATA_KEY); n=$(printf '%s' "$v" | base64 -d 2>/dev/null | wc -c | tr -d ' ')
  [ "$n" = 32 ] && ok "DATA_KEY یک کلید ۳۲ بایتی معتبر است" || no "DATA_KEY باید base64 دقیقاً ۳۲ بایت باشد (openssl rand -base64 32)"
  if git check-ignore -q "$ENV_FILE" 2>/dev/null || [ "$ENV_FILE" != ".env" ]; then ok "$ENV_FILE در گیت ignore است"; else no "$ENV_FILE در .gitignore نیست؛ خطر لو رفتن رازها"; fi
fi
echo "• مایگریشن‌ها"
mapfile -t M < <(ls supabase/migrations/*.sql 2>/dev/null | sed 's#.*/##' | sort)
gap=0; i=1; for f in "${M[@]}"; do exp=$(printf '%03d' $i); [[ "$f" == "$exp"_* ]] || { gap=1; no "ترتیب مایگریشن‌ها شکسته: انتظار ${exp}_… ولی $f"; break; }; i=$((i+1)); done
[ $gap = 0 ] && [ ${#M[@]} -gt 0 ] && ok "${#M[@]} مایگریشن پشت‌سرهم (001 … $(printf '%03d' ${#M[@]}))"
echo "• داشبورد"
if grep -q "YOUR-PROJECT" dashboard/index.html || grep -q "YOUR-PROJECT" dashboard/verify.html; then warn "SUPABASE_URL/ANON_KEY داشبورد هنوز جایگزین نشده (بعد از ساخت پروژه انجامش دهید)"; else ok "تنظیمات اتصال داشبورد پر شده"; fi
echo "• رازها در مخزن گیت"
if bash scripts/check_secrets.sh >/dev/null 2>&1; then ok "هیچ رازی در فایل‌های پروژه نیست"; else no "check_secrets.sh یافته دارد؛ اجرا کنید: bash scripts/check_secrets.sh"; fi
echo "• ابزارها"
for c in curl openssl; do command -v $c >/dev/null && ok "$c" || no "$c نصب نیست"; done
if command -v supabase >/dev/null; then ok "supabase CLI"; else [ "$MODE" = apply ] && [ $DRY = 0 ] && no "supabase CLI نصب نیست (https://supabase.com/docs/guides/cli)" || warn "supabase CLI نصب نیست (برای --apply لازم است)"; fi

if [ "$MODE" = check ]; then echo; [ $bad = 0 ] && echo "✅ آماده‌ی آنلاین‌سازی:  bash scripts/go_online.sh --apply <project-ref>" || echo "❌ موارد ✗ را درست کنید و دوباره اجرا کنید."; exit $bad; fi

# ---- apply
[ $bad = 0 ] || { echo; echo "❌ تا موارد ✗ درست نشود چیزی اجرا نمی‌شود."; exit 1; }
[[ "$REF" =~ ^[a-z0-9]{15,25}$ ]] || { echo "✗ project-ref معتبر نیست (شناسه‌ی ۲۰ نویسه‌ای پروژه‌ی Supabase، مثل abcdefghijklmnopqrst)"; exit 2; }
URL="https://$REF.supabase.co/functions/v1/king-sms-server"
run() { echo "\$ $*"; [ $DRY = 1 ] || "$@"; }
echo; echo "== اجرا ${DRY:+}$([ $DRY = 1 ] && echo '(آزمایشی؛ هیچ‌چیز اجرا نمی‌شود)') =="
if [ $DRY = 0 ]; then read -r -p "این مراحل روی پروژه‌ی $REF اجرا می‌شود. ادامه؟ (yes) " a; [ "$a" = yes ] || { echo "لغو شد."; exit 1; }; fi
run supabase link --project-ref "$REF" || exit 1
run supabase db push || exit 1
run supabase secrets set --env-file "$ENV_FILE" || exit 1
run supabase functions deploy king-sms-server --no-verify-jwt || exit 1
echo "\$ curl setWebhook (توکن و راز چاپ نمی‌شود)"
if [ $DRY = 0 ]; then
  curl -fsS "https://api.telegram.org/bot$(val BOT_TOKEN)/setWebhook" -d url="$URL/telegram" -d secret_token="$(val TELEGRAM_WEBHOOK_SECRET)" | grep -q '"ok":true' && ok "وب‌هوک تلگرام ثبت شد" || { no "ثبت وب‌هوک ناموفق بود (BOT_TOKEN و اینترنت را بررسی کنید)"; exit 1; }
fi
cat <<MSG

== مراحل دستی باقی‌مانده ==
۱) زمان‌بندی (SQL Editor، یک‌بار):
   select cron.schedule('king-sms-cron', '* * * * *', \$\$
     select net.http_post(url := '$URL/cron', headers := '{"x-cron-secret": "<CRON_SECRET از ${ENV_FILE}>"}'::jsonb); \$\$);
۲) مالک ربات:  insert into allowed_users (telegram_id, username, role) values (<ID شما>, 'me', 'owner');
۳) داشبورد: در dashboard/index.html و dashboard/verify.html (صفحه‌ی استعلام رسید) به‌جای YOUR-PROJECT بنویسید «$REF» و ANON_KEY را از Settings ← API بگذارید؛ سپس روی هاست HTTPS قرار دهید و آدرسش را در DASHBOARD_ORIGIN ست کنید.
۴) در کلاینت‌ها «آدرس سرور» را بگذارید:  $URL
۵) تست نهایی:  bash scripts/smoke_test.sh
MSG
