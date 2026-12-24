-- 009: عمر توکن دستگاه. token_issued_at هنگام جفت‌سازی/چرخش تنظیم می‌شود (دستگاه‌های قدیمی: از registered_at).
-- تنظیم device_token_max_age_days (پیش‌فرض 0 = بی‌انقضا) و گرد کردن خودکار توسط کلاینت‌ها؛ docs/OPERATIONS.md
alter table devices add column if not exists token_issued_at timestamptz;
