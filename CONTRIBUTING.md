# مشارکت در KING SMS CONNECT

1. **بدون سرور شروع کنید:** `node scripts/workshop.cjs` ← http://127.0.0.1:8787 (نیاز: `npm i --no-save typescript`). همان کد سرور و داشبورد، با داده‌ی ساختگی و بدون اینترنت.
3. **دیتابیس:** فقط با مایگریشن جدید (شماره‌ی بعدی)؛ مایگریشن‌های قبلی را ویرایش نکنید.
4. **رازها:** `.env`، `supabase/seed_admins.sql` و کلیدها هرگز commit نمی‌شوند (`bash scripts/check_secrets.sh`).
5. **لوگو:** هندسه فقط در `scripts/gen_brand.py` است؛ تغییرش بدهید و اجرا کنید تا همه‌ی خروجی‌ها یکسان بازسازی شوند.
6. **انتشار:** [CHANGELOG.md](CHANGELOG.md) را به‌روز کنید؛ توضیح مراحل بالای `scripts/release_tools.py` است.
