-- منبع دقیق پیامک: برای چند مودم، شناسه مستقل هر مودم (مثلاً COM5) ثبت می‌شود
alter table sms_messages add column if not exists source_ref text;
create or replace view sms_messages_safe with (security_invoker = true) as
  select id, short_id, shop_id, device_id, sender, source, received_at, direction,
         parsed_amount, parsed_card_last4, status, match_result, order_id, duplicate_of,
         created_at, processed_at, source_ref
    from sms_messages;
