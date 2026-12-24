#!/usr/bin/env bash
# تست اسکریپت آنلاین‌سازی، کاملاً آفلاین و روی یک .env موقت
set -u; cd "$(dirname "$0")/.."; T=$(mktemp -d); E="$T/test.env"; f=0
ck() { if eval "$2"; then echo "PASS $1"; else echo "FAIL $1"; f=1; fi; }
ENV_FILE="$E" bash scripts/go_online.sh --gen-env >/dev/null
ck "gen-env: فایل ساخته شد و دسترسی 600" '[ -f "$E" ] && [ "$(stat -c %a "$E")" = 600 ]'
ck "gen-env: رازها تصادفی و پر هستند" '[ -n "$(grep ^CRON_SECRET= "$E" | cut -d= -f2)" ] && [ "$(grep ^DATA_KEY= "$E" | cut -d= -f2- | base64 -d | wc -c)" = 32 ]'
ck "gen-env: روی فایل موجود رونویسی نمی‌کند" '! ENV_FILE="$E" bash scripts/go_online.sh --gen-env >/dev/null 2>&1'
ck "check: بدون BOT_TOKEN رد می‌شود" '! ENV_FILE="$E" bash scripts/go_online.sh --check >/dev/null 2>&1'
sed -i 's/^BOT_TOKEN=.*/BOT_TOKEN=123456789:AAExampleExampleExampleExampleExample_1/' "$E"
O=$(ENV_FILE="$E" bash scripts/go_online.sh --check 2>&1); ck "check: با توکن قالب‌درست قبول می‌شود" 'echo "$O" | grep -q "BOT_TOKEN قالب درست دارد" && ! echo "$O" | grep -q "✗ BOT_TOKEN"'
ck "check: DATA_KEY خراب را می‌گیرد" '(sed "s/^DATA_KEY=.*/DATA_KEY=abc/" "$E" > "$T/b.env"; ! ENV_FILE="$T/b.env" bash scripts/go_online.sh --check >/dev/null 2>&1)'
D=$(ENV_FILE="$E" bash scripts/go_online.sh --apply abcdefghijklmnopqrst --dry-run 2>&1 </dev/null)
ck "apply --dry-run: همه‌ی مراحل چاپ می‌شود" 'for s in "supabase link --project-ref abcdefghijklmnopqrst" "supabase db push" "supabase secrets set --env-file" "supabase functions deploy king-sms-server --no-verify-jwt" "functions/v1/king-sms-server/cron"; do echo "$D" | grep -qF -- "$s" || exit 1; done'
ck "apply --dry-run: هیچ رازی چاپ نمی‌شود" '! echo "$D" | grep -qF -e "$(grep ^TELEGRAM_WEBHOOK_SECRET= "$E" | cut -d= -f2)" -e "$(grep ^DATA_KEY= "$E" | cut -d= -f2-)" -e "AAExampleExample"'
ck "apply: project-ref نامعتبر رد می‌شود" '! ENV_FILE="$E" bash scripts/go_online.sh --apply BAD --dry-run >/dev/null 2>&1'
rm -rf "$T"; exit $f
