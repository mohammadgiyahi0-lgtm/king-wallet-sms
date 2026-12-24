-- 016: کانال‌های خروجی (Slack/Bark/وب‌هوک)، سیم‌کارت پیامک، تاریخچه‌ی باتری
alter table sms_messages add column if not exists sim_slot smallint check (sim_slot in (1, 2));
alter table devices add column if not exists sims jsonb;
alter table devices add column if not exists health_hist jsonb not null default '[]'::jsonb;

create table if not exists shop_channels (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  kind text not null check (kind in ('slack', 'bark', 'webhook')),
  name text not null check (char_length(name) between 1 and 60),
  url_enc text not null,               -- آدرس رمزنگاری‌شده (می‌تواند کلید/توکن داشته باشد)
  template text check (template is null or char_length(template) <= 500),
  filters jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  last_status text, last_at timestamptz, fail_count int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists shop_channels_shop_idx on shop_channels (shop_id) where is_active;
alter table shop_channels enable row level security;
