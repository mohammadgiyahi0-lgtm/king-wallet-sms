-- 010: کد فعال‌سازی اختصاصی ربات + ارسال پیامک‌های بانکی به ربات (وب‌هوک).
-- ۱) کدها: kind='activation' کدی است که ربات (با کلید API همان فروشگاه) می‌سازد؛ تا پیش از مصرف قابل ابطال است.
alter table pairing_codes add column if not exists kind text not null default 'pair' check (kind in ('pair','activation'));
alter table pairing_codes add column if not exists label text;
alter table pairing_codes add column if not exists revoked_at timestamptz;
-- ۲) فروشگاه = یک ربات: نام کاربری ربات برای نمایش در برنامه‌ها؛ و کنترل ارسال پیامک‌ها به وب‌هوک
alter table shops add column if not exists bot_username text;
alter table shops add column if not exists forward_sms boolean not null default true;   -- رویداد sms.received
alter table shops add column if not exists forward_body boolean not null default false; -- متن خام پیامک در رویداد (پیش‌فرض خاموش)
-- ۳) صف وب‌هوک برای رویدادهای غیرسفارشی (پیامک، فعال‌سازی دستگاه)
alter table order_events alter column order_id drop not null;
alter table order_events drop constraint if exists order_events_event_check;
alter table order_events add constraint order_events_event_check
  check (event in ('order.confirmed','order.cancelled','order.expired','sms.received','device.activated','device.revoked'));
insert into settings (key, value) values ('require_bot_activation', 'true') on conflict (key) do nothing;
alter table pairing_codes add column if not exists created_at timestamptz not null default now();
