-- 004: انتخاب همه بانک‌ها (سقف فرستنده قابل‌تنظیم)، کشف فرستنده‌ها، فید پیام‌ها و بی‌صدا کردن آن
create or replace function enforce_max_senders() returns trigger language plpgsql as $$
declare mx int := coalesce((select (value #>> '{}')::int from settings where key = 'max_senders'), 50);
begin
  if (select count(*) from allowed_senders) >= mx then raise exception 'max_senders_reached'; end if;
  return new;
end $$;

-- فرستنده‌های سرویس که کلاینت‌ها در صندوق پیامک دیده‌اند (فقط نام/شماره‌ی سرویس و تعداد؛ بدون متن)
create table if not exists sender_candidates (
  sender text primary key,
  seen_count int not null default 0,
  last_seen timestamptz not null default now(),
  device_id uuid,
  dismissed boolean not null default false
);
alter table sender_candidates enable row level security;

-- هر مدیر می‌تواند فید پیام‌ها را برای خودش بی‌صدا کند (هشدارها همچنان می‌آیند)
alter table allowed_users add column if not exists feed_muted boolean not null default false;

insert into settings (key, value) values
  ('max_senders', '50'), ('forward_all', 'true'), ('forward_otp', 'false'),
  ('daily_report_hour', '22'), ('auto_confirm_max_amount', '0')
on conflict do nothing;
