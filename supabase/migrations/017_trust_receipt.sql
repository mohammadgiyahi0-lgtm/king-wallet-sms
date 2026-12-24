-- 017: شناسه‌ی پایدار مشتری روی سفارش (برای امتیاز اعتماد)؛ فیلد اختیاری و غیرقابل‌حدس‌زدن نیست، فقط برچسب فروشگاه است
alter table orders add column if not exists customer text check (customer is null or char_length(customer) between 1 and 64);
create index if not exists orders_customer_idx on orders (shop_id, customer) where customer is not null;
