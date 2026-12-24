-- محدودیت نرخ پایدار (مشترک بین همه instanceهای Edge Function) — فعلاً برای جفت‌سازی (مقابله با حدس کد)
create table if not exists rate_limits (
  key text primary key,
  window_start timestamptz not null,
  hits int not null
);
alter table rate_limits enable row level security;

create or replace function rate_hit(p_key text, p_window int, p_max int) returns boolean
language plpgsql security definer set search_path = public as $$
declare r rate_limits;
begin
  insert into rate_limits (key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    hits = case when rate_limits.window_start < now() - make_interval(secs => p_window) then 1 else rate_limits.hits + 1 end,
    window_start = case when rate_limits.window_start < now() - make_interval(secs => p_window) then now() else rate_limits.window_start end
  returning * into r;
  return r.hits > p_max;  -- true یعنی «بیش از حد مجاز»
end $$;
revoke all on function rate_hit(text, int, int) from public, anon, authenticated;
