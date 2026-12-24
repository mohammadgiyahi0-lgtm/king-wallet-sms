#!/usr/bin/env bash
# ساخت کلید امضای اندروید و فایل client_android/keystore.properties (فقط یک‌بار).
#   KS_PASS='یک-رمز-قوی' ./make_keystore.sh
# ⚠ فایل king-release.jks و رمز را جای امن و جدا از مخزن نگه دارید و از آن‌ها بکاپ بگیرید؛
#   با از دست رفتن آن، امکان به‌روزرسانی همان برنامه روی گوشی‌ها وجود ندارد.
set -euo pipefail
: "${KS_PASS:?}"
cd "$(dirname "$0")/../client_android"
[ -e king-release.jks ] && { echo "king-release.jks از قبل وجود دارد؛ حذفش نکنید مگر مطمئن باشید."; exit 1; }
keytool -genkeypair -keystore king-release.jks -alias king -keyalg RSA -keysize 4096 -validity 10000 \
  -storepass "$KS_PASS" -keypass "$KS_PASS" -dname "CN=KING SMS CONNECT"
cat > keystore.properties <<EOP
storeFile=king-release.jks
storePassword=$KS_PASS
keyAlias=king
keyPassword=$KS_PASS
EOP
echo "OK. ساخت APK امضاشده:  cd client_android && gradle assembleRelease   (خروجی: app/build/outputs/apk/release/)"
