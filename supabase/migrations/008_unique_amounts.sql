-- 008: مبلغ یکتا برای سفارش‌ها. expected_amount همان «مبلغ قابل پرداخت» است که پیامک بانک با آن تطبیق داده می‌شود؛
-- base_amount مبلغ اصلیِ ثبت‌شده توسط سیستم فروشگاه است (برای سفارش‌های قدیمی NULL = برابر expected_amount).
-- تنظیمات (جدول settings، پیش‌فرض خاموش): unique_amount_mode = off | conflict | always، unique_amount_step (ریال)، unique_amount_max_steps.
alter table orders add column if not exists base_amount bigint check (base_amount is null or base_amount > 0);
