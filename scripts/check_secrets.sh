#!/usr/bin/env bash
# جلوی commit/انتشار رازها را می‌گیرد: توکن ربات تلگرام، کلید sk_/whsec_ واقعی، JWT، کلید خصوصی، keystore و فایل‌های .env
# اجرا:  bash scripts/check_secrets.sh      (در CI هم اجرا می‌شود؛ هر یافته = خروج با کد ۱)
set -u
cd "$(dirname "$0")/.."
bad=0
files=$(git ls-files 2>/dev/null || find . -type f -not -path "./node_modules/*" -not -path "./.git/*" -not -name "*.zip" | sed 's#^\./##')
check() { # الگو، توضیح
  local hits; hits=$(echo "$files" | grep -v -E '(^scripts/check_secrets\.sh$|^docs/.*\.md$|^README\.md$|_test\.ts$|/activation\.ts$|^tests/|/test_[a-z_]*\.py$|Test\.kt$|\.pyc$)' | xargs -r grep -I -n -E "$1" 2>/dev/null | grep -v 'KS-XXXX-XXXX-XXXX' | head -5)
  if [ -n "$hits" ]; then echo "✗ $2"; echo "$hits" | sed 's/^/    /' | cut -c1-160; bad=1; fi
}
check '[0-9]{8,10}:AA[A-Za-z0-9_-]{30,}' 'توکن ربات تلگرام'
check 'sk_[A-Za-z0-9_-]{30,}' 'کلید API فروشگاه (sk_)'
check 'whsec_[A-Za-z0-9_-]{30,}' 'secret وب‌هوک (whsec_)'
check 'eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}' 'JWT (مثلاً service_role یا anon واقعی)'
check '-----BEGIN [A-Z ]*PRIVATE KEY-----' 'کلید خصوصی'
check 'KS-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}' 'کد فعال‌سازی واقعی'
for f in $(echo "$files" | grep -E '(^|/)(\.env|keystore\.properties|local\.properties)$|\.(jks|keystore|p12|pfx)$'); do echo "✗ فایل راز در مخزن: $f"; bad=1; done
[ $bad -eq 0 ] && echo "✓ هیچ رازی پیدا نشد" || echo "با git rm --cached حذفشان کنید و رازهای لو رفته را عوض کنید."
exit $bad
