-- =====================================================================
-- KING SMS CONNECT — Database Schema (Supabase / PostgreSQL)
-- همه جداول RLS دارند و بدون policy فقط با service role (Edge Function) قابل دسترسی‌اند.
-- =====================================================================
create extension if not exists pgcrypto;

-- ۱. فروشگاه‌ها
create table shops (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);
insert into shops (name) values ('default') on conflict do nothing;

-- ۲. کاربران مجاز ربات تلگرام و نقش‌ها (shop_id خالی = همه فروشگاه‌ها)
create table allowed_users (
  telegram_id bigint primary key,
  username text,
  role text not null default 'viewer' check (role in ('owner','shop_admin','operator','viewer')),
  shop_id uuid references shops(id) on delete set null,
  created_at timestamptz not null default now()
);
-- نمونه: insert into allowed_users (telegram_id, username, role) values (123456789, 'me', 'owner');

-- ۳. تنظیمات مرکزی
create table settings (
  key text primary key,
  value jsonb not null,
  updated_by text,
  updated_at timestamptz not null default now()
);
insert into settings (key, value) values
  ('require_balance_check', 'true'),
  ('order_ttl_minutes', '30')
on conflict do nothing;

-- ۴. فرستنده‌های مجاز بانکی (حداکثر ۵، مشترک بین هر دو کلاینت)
create table allowed_senders (
  sender text primary key,
  label text,
  created_at timestamptz not null default now()
);
create or replace function enforce_max_senders() returns trigger language plpgsql as $$
begin
  if (select count(*) from allowed_senders) >= 5 then
    raise exception 'max_senders_reached';
  end if;
  return new;
end $$;
create trigger trg_max_senders before insert on allowed_senders
  for each row execute function enforce_max_senders();

-- ۵. دستگاه‌ها (توکن فقط به‌صورت هش ذخیره می‌شود)
create table devices (
  id uuid primary key default gen_random_uuid(),
  short_id text generated always as (left(id::text, 8)) stored,
  shop_id uuid not null references shops(id) on delete cascade,
  name text not null,
  platform text not null check (platform in ('android','windows')),
  app_version text,
  os_version text,
  token_hash text not null unique,
  is_active boolean not null default true,
  revoked_at timestamptz,
  registered_at timestamptz not null default now(),
  last_seen_at timestamptz,
  offline_notified boolean not null default false,
  queue_size int not null default 0,
  modem_status text,
  signal int,
  sms_source text,
  last_error text
);
create index on devices (short_id);

-- ۶. کدهای جفت‌سازی یک‌بارمصرف
create table pairing_codes (
  code_hash text primary key,
  shop_id uuid not null references shops(id) on delete cascade,
  created_by text,
  expires_at timestamptz not null,
  used_at timestamptz,
  device_id uuid references devices(id) on delete set null
);

-- ۷. سفارش‌ها (مبلغ‌ها به ریال)
create table orders (
  id uuid primary key default gen_random_uuid(),
  short_id text generated always as (left(id::text, 8)) stored,
  shop_id uuid not null references shops(id) on delete cascade,
  ref text,
  expected_amount bigint not null check (expected_amount > 0),
  card_last4 text check (card_last4 ~ '^[0-9]{4}$'),
  status text not null default 'pending' check (status in ('pending','confirmed','cancelled','expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  confirmed_sms_id uuid
);
create unique index orders_ref_uq on orders (shop_id, ref) where ref is not null;
create unique index orders_sms_uq on orders (confirmed_sms_id) where confirmed_sms_id is not null;
create index on orders (shop_id, status, expected_amount);
create index on orders (short_id);

-- ۸. پیامک‌ها (متن خام فقط رمزنگاری‌شده)
create table sms_messages (
  id uuid primary key default gen_random_uuid(),
  short_id text generated always as (left(id::text, 8)) stored,
  shop_id uuid not null references shops(id) on delete cascade,
  device_id uuid references devices(id) on delete set null,
  idempotency_key text not null unique,
  body_hash text not null,
  body_enc text not null,
  sender text not null,
  source text not null check (source in ('phone','modem','manual')),
  entered_by text,
  source_ref text,
  received_at timestamptz not null,
  server_received_at timestamptz not null default now(),
  direction text not null default 'unknown',
  parsed_amount bigint,
  parsed_card_last4 text,
  parsed_balance bigint,
  status text not null default 'received'
    check (status in ('received','recorded','confirmed','needs_review','rejected','duplicate','error')),
  match_result text,
  order_id uuid references orders(id) on delete set null,
  duplicate_of uuid,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on sms_messages (shop_id, body_hash, received_at);
create index on sms_messages (status, created_at);
create index on sms_messages (short_id);

-- ۹. آخرین مانده شناخته‌شده هر کارت (برای کنترل مانده بانکی)
create table card_balances (
  shop_id uuid not null references shops(id) on delete cascade,
  card_last4 text not null,
  balance bigint not null,
  source_received_at timestamptz not null,
  primary key (shop_id, card_last4)
);

-- ۱۰. لاگ ممیزی (فقط درج؛ بدون متن پیامک و توکن)
create table audit_log (
  id bigserial primary key,
  type text not null,
  actor text,
  device_id uuid,
  sms_id uuid,
  order_id uuid,
  detail jsonb,
  created_at timestamptz not null default now()
);
create index on audit_log (created_at desc);
revoke update, delete on audit_log from anon, authenticated;

-- ۱۱. تأیید اتمیک سفارش (فقط اگر هنوز pending باشد)
create or replace function confirm_order(p_order uuid, p_sms uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update orders set status = 'confirmed', confirmed_at = now(), confirmed_sms_id = p_sms
   where id = p_order and status = 'pending';
  get diagnostics n = row_count;
  return n = 1;
end $$;
revoke all on function confirm_order(uuid, uuid) from public, anon, authenticated;

-- ۱۲. Viewهای امن برای داشبورد (بدون متن خام، توکن و مانده)
create view sms_messages_safe with (security_invoker = true) as
  select id, short_id, shop_id, device_id, sender, source, received_at, direction,
         parsed_amount, parsed_card_last4, status, match_result, order_id, duplicate_of,
         created_at, processed_at, source_ref
    from sms_messages;
create view devices_safe with (security_invoker = true) as
  select id, short_id, shop_id, name, platform, app_version, is_active, revoked_at,
         last_seen_at, queue_size, modem_status, signal, sms_source, last_error
    from devices;

-- ۱۳. RLS (پیش‌فرض: فقط service role). برای داشبورد، policy مخصوص کاربران Auth خودتان بنویسید.
alter table shops enable row level security;
alter table allowed_users enable row level security;
alter table settings enable row level security;
alter table allowed_senders enable row level security;
alter table devices enable row level security;
alter table pairing_codes enable row level security;
alter table orders enable row level security;
alter table sms_messages enable row level security;
alter table card_balances enable row level security;
alter table audit_log enable row level security;

-- ۱۴. زمان‌بندی (pg_cron + pg_net): بررسی آفلاین بودن دستگاه‌ها و انقضای سفارش‌ها
-- select cron.schedule('king-sms-cron', '* * * * *', $$
--   select net.http_post(
--     url := 'https://<project-ref>.supabase.co/functions/v1/king-sms-server/cron',
--     headers := '{"x-cron-secret": "<CRON_SECRET>"}'::jsonb
--   ); $$);

-- ۱۵. کاربران داشبورد وب (Supabase Auth) و نقش‌ها
create table staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'viewer' check (role in ('owner','shop_admin','operator','viewer')),
  shop_id uuid references shops(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table staff enable row level security;
-- ابتدا در Authentication > Users کاربر بسازید، سپس:
-- insert into staff (user_id, role) select id, 'owner' from auth.users where email = 'you@example.com';
