-- مدیران پنل با ورود «شماره موبایل + کد مدیر» (کد فقط به‌صورت PBKDF2 ذخیره می‌شود؛ هرگز متن ساده).
create table if not exists panel_admins (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^09[0-9]{9}$'),
  name text,
  role text not null default 'viewer' check (role in ('owner','shop_admin','operator','viewer')),
  shop_id uuid references shops(id) on delete set null,   -- null = همه‌ی فروشگاه‌ها
  code_hash text not null,                                 -- pbkdf2$<iter>$<salt>$<hash>
  must_change boolean not null default true,               -- بعد از اولین ورود (یا ریست) باید کد عوض شود
  is_active boolean not null default true,
  failed_count int not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_by text,
  created_at timestamptz not null default now()
);
alter table panel_admins enable row level security; -- بدون policy: فقط service_role (سرور) دسترسی دارد
