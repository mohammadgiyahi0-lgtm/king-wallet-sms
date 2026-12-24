-- 006: اعلان به‌روزرسانی کلاینت‌ها (heartbeat) — کلیدهای تنظیمات پیش‌فرض خالی
-- latest_*_version: آخرین نسخه‌ی منتشرشده؛ *_update_url: فقط https؛ windows_update_sha256: ۶۴ هگز یا خالی
insert into settings (key, value) values
  ('latest_windows_version', '""'), ('windows_update_url', '""'), ('windows_update_sha256', '""'),
  ('latest_android_version', '""'), ('android_update_url', '""')
on conflict do nothing;

