-- 014: رادار پشتیبانی + پیش‌بینی سکوت دستگاه + هشدار پیامک معطل‌مانده
alter table devices add column if not exists silence_notified boolean not null default false;
alter table sms_messages add column if not exists review_alerted boolean not null default false;
create index if not exists sms_review_alert_idx on sms_messages (created_at) where status = 'needs_review' and review_alerted = false;
create index if not exists sms_device_recv_idx on sms_messages (device_id, server_received_at desc);
