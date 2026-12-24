-- نگهبان سلامت گوشی: وضعیت سلامت دستگاه (باتری، اینترنت، دسترسی پیامک، بهینه‌ساز باتری) + رویدادهای آفلاین/آنلاین/سلامت
alter table devices add column if not exists health jsonb;
alter table devices add column if not exists health_status text not null default 'unknown' check (health_status in ('unknown','ok','warn','bad'));
alter table order_events drop constraint if exists order_events_event_check;
alter table order_events add constraint order_events_event_check
  check (event in ('order.confirmed','order.cancelled','order.expired','sms.received','device.activated','device.revoked','device.offline','device.online','device.health'));
