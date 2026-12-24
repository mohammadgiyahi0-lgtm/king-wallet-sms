-- حالت اضطراری فروش: توقف خودکار فروش وقتی هیچ گوشی سالمی پیامک نمی‌گیرد + رویدادهای sales.paused / sales.resumed
alter table shops add column if not exists sales_mode text not null default 'auto' check (sales_mode in ('auto','open','paused'));
alter table shops add column if not exists sales_paused boolean not null default false;
alter table shops add column if not exists sales_pause_reason text;
alter table order_events drop constraint if exists order_events_event_check;
alter table order_events add constraint order_events_event_check
  check (event in ('order.confirmed','order.cancelled','order.expired','sms.received','device.activated','device.revoked','device.offline','device.online','device.health','sales.paused','sales.resumed'));
insert into settings (key, value) values ('auto_pause_sales', 'true') on conflict (key) do nothing;
