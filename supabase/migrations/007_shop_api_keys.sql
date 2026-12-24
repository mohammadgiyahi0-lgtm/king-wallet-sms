-- 007: کلید API جدا برای هر فروشگاه (سیستم فروشگاه با این کلید فقط به سفارش‌های خودش دسترسی دارد)
-- فقط هش SHA-256 کلید ذخیره می‌شود؛ متن کلید فقط هنگام ساخت/چرخش یک‌بار به مدیر کل نشان داده می‌شود.
-- ORDERS_API_KEY سراسری همچنان کار می‌کند (سازگاری)؛ با تنظیم allow_global_orders_key=false خاموش می‌شود.
alter table shops add column if not exists api_key_hash text;
alter table shops add column if not exists api_key_prefix text;       -- ۱۰ نویسه‌ی اول، فقط برای شناسایی در داشبورد
alter table shops add column if not exists api_key_created_at timestamptz;
create unique index if not exists shops_api_key_hash on shops (api_key_hash) where api_key_hash is not null;
