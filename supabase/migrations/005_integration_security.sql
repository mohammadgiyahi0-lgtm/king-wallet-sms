-- 005: وب‌هوک نتیجه‌ی سفارش، مدیریت فروشگاه‌ها، پاک‌سازی خودکار داده، MFA، آستانه‌ی آفلاین، تنظیمات هشدار

-- ۱) فروشگاه‌ها: فعال/غیرفعال، آدرس وب‌هوک و secret امضا (رمزنگاری‌شده با DATA_KEY؛ هرگز متن ساده ذخیره نمی‌شود)
alter table shops add column if not exists is_active boolean not null default true;
alter table shops add column if not exists webhook_url text;
alter table shops add column if not exists webhook_secret_enc text;

-- ۲) صف ارسال وب‌هوک (outbox): تلاش مجدد با backoff؛ بدون متن پیامک و توکن
create table if not exists order_events (
  id bigserial primary key,
  order_id uuid not null references orders(id) on delete cascade,
  shop_id uuid not null references shops(id) on delete cascade,
  event text not null check (event in ('order.confirmed','order.cancelled','order.expired')),
  payload jsonb not null,
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  delivered_at timestamptz,
  failed_at timestamptz,
  last_status int,
  last_error text,
  created_at timestamptz not null default now()
);
create index if not exists order_events_due on order_events (next_attempt_at) where delivered_at is null and failed_at is null;
create index if not exists order_events_order on order_events (order_id);
alter table order_events enable row level security;

-- ۳) دستگاه‌ها: فاصله‌ی ارسال heartbeat (برای آستانه‌ی آفلاین هر دستگاه؛ اندروید بدون حالت پایدار ≥ ۱۵ دقیقه)
alter table devices add column if not exists heartbeat_interval_sec int;
alter table devices add column if not exists modem_info jsonb; -- فهرست مودم‌ها (نام پورت، مدل، سازنده، سیگنال، آخرین دریافت) از کلاینت ویندوز

-- ۴) احراز هویت دومرحله‌ای (TOTP) کاربران داشبورد — secret رمزنگاری‌شده با DATA_KEY
create table if not exists staff_mfa (
  user_id uuid primary key references auth.users(id) on delete cascade,
  secret_enc text not null,
  enabled boolean not null default false,
  last_step bigint not null default 0,
  created_at timestamptz not null default now()
);
alter table staff_mfa enable row level security;

-- ۵) پاک‌سازی خودکار داده (cron روزانه از سرور صدا می‌زند). مقدار ۰ = خاموش.
-- پیامک «نیازمند بررسی» هرگز پاک نمی‌شود؛ سفارش در انتظار هم پاک نمی‌شود.
create or replace function purge_old_data(
  p_sms_days int, p_audit_days int, p_candidates_days int, p_orders_days int, p_events_days int
) returns jsonb language plpgsql security definer set search_path = public as $$
declare n int; res jsonb := '{}'::jsonb;
begin
  if p_sms_days > 0 then
    delete from sms_messages where created_at < now() - make_interval(days => p_sms_days) and status <> 'needs_review';
    get diagnostics n = row_count; res := res || jsonb_build_object('sms', n);
  end if;
  if p_audit_days > 0 then
    delete from audit_log where created_at < now() - make_interval(days => p_audit_days);
    get diagnostics n = row_count; res := res || jsonb_build_object('audit', n);
  end if;
  if p_candidates_days > 0 then
    delete from sender_candidates where last_seen < now() - make_interval(days => p_candidates_days);
    get diagnostics n = row_count; res := res || jsonb_build_object('sender_candidates', n);
  end if;
  if p_orders_days > 0 then
    delete from orders where status <> 'pending' and created_at < now() - make_interval(days => p_orders_days);
    get diagnostics n = row_count; res := res || jsonb_build_object('orders', n);
  end if;
  if p_events_days > 0 then
    delete from order_events where (delivered_at is not null or failed_at is not null) and created_at < now() - make_interval(days => p_events_days);
    get diagnostics n = row_count; res := res || jsonb_build_object('order_events', n);
  end if;
  delete from rate_limits where window_start < now() - interval '2 days'; -- همیشه
  delete from pairing_codes where expires_at < now() - interval '1 day'; -- کدهای منقضی/مصرف‌شده
  return res;
end $$;
revoke all on function purge_old_data(int, int, int, int, int) from public, anon, authenticated;

insert into settings (key, value) values
  ('retention_sms_days', '180'), ('retention_audit_days', '365'), ('retention_candidates_days', '60'),
  ('retention_orders_days', '0'), ('retention_events_days', '30'),
  ('require_stepup', 'true'), ('require_mfa', 'false'),
  ('error_rate_alert_threshold', '0.3'), ('error_rate_window_minutes', '60')
on conflict do nothing;

-- ۶) viewهای امن (بدون secret وب‌هوک)
create or replace view devices_safe with (security_invoker = true) as
  select id, short_id, shop_id, name, platform, app_version, is_active, revoked_at,
         last_seen_at, queue_size, modem_status, signal, sms_source, last_error, heartbeat_interval_sec
    from devices;
