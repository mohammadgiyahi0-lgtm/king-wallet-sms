## چه تغییری؟
<!-- یک یا دو جمله؛ چرا لازم بود؟ -->

## چک‌لیست
- [ ] تست‌ها سبز است: `deno test supabase/functions/king-sms-server/` · `node tests/integration.cjs` · `node tests/dashboard_ui.cjs` (و تست‌های `client_windows/` اگر ویندوز را عوض کردید)
- [ ] تغییر دیتابیس؟ → مایگریشن **جدید** با شماره‌ی بعدی (مایگریشن قدیمی را ویرایش نکنید)
- [ ] رازی در تغییرات نیست: `bash scripts/check_secrets.sh`
- [ ] متن/رابط جدید؟ فارسی و راست‌چین و روی موبایل بررسی شد
- [ ] تغییر قابل‌مشاهده برای کاربر؟ → `CHANGELOG.md` (بخش `[Unreleased]`) به‌روز شد
- [ ] اگر انتشار نسخه است: نسخه در چهار جا هماهنگ است (`python3 scripts/release_tools.py check`)
