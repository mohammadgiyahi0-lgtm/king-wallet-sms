# معماری نهایی

```
 اندروید ──┐                         ┌── داشبورد وب (JWT + جدول staff)
           ├─ HTTPS ─► Edge Function ┤
 ویندوز ───┘   (توکن دستگاه)   king-sms-server ── PostgreSQL (منبع حقیقت)
 (مودم 4G)                              └── ربات تلگرام (Webhook)
```
- هر دو کلاینت **مستقیم** به سرور وصل‌اند؛ بین‌شان ارتباطی نیست. سرور مرجع نهایی داده، تأیید مالی و گزارش است.
- جریان: پیامک ← ذخیره رمزنگاری‌شده در صف محلی ← ارسال به `/sms` ← اعتبارسنجی فرستنده ← ثبت ← تطبیق با سفارش ← نتیجه نهایی.
- مودم در حالت PDU خوانده می‌شود؛ بخش‌های یک پیامک چندبخشی قبل از ارسال ادغام می‌شوند. اندروید پیامک‌های از دست‌رفته را از صندوق گوشی بازیابی می‌کند (Backfill).
- قطع اینترنت: صف محلی حفظ می‌شود و با اتصال دوباره (backoff تا ۱۵ دقیقه) ارسال می‌شود؛ تا آن موقع تأیید مالی صادر نمی‌شود.

## وضعیت پیامک (`sms_messages.status`)
`received` دریافت‌شده · `recorded` ثبت‌شده (واریز نیست) · `needs_review` نیازمند بررسی دستی · `confirmed` تأیید نهایی · `rejected` ردشده · `duplicate` تکراری · `error` خطا

## نتیجه تطبیق (`match_result`)
`matched` · `manual` · `unmatched` · `ambiguous_orders` · `card_mismatch` · `card_unverifiable` · `balance_check_failed` · `order_cancelled` · `order_expired` · `possible_duplicate_payment` · `order_not_pending` · `unparsed` · `not_credit` · `duplicate` · `manual_reject`

## قواعد تأیید خودکار (همه باید برقرار باشد)
فرستنده مجاز ✔ · پیامک واریز با مبلغ قابل‌تشخیص ✔ · دقیقاً یک سفارش هم‌مبلغ و در انتظار (در بازه زمانی) ✔ · در صورت وجود ۴ رقم کارت در سفارش، کارت پیامک یکسان ✔ · کنترل مانده بانکی (مانده قبلی + مبلغ = مانده جدید) ✔ · تأیید اتمیک (`confirm_order`) ✔

## فهرست متغیرهای محیطی (بدون مقدار)
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (خودکار) · `BOT_TOKEN` · `TELEGRAM_WEBHOOK_SECRET` · `DATA_KEY` (base64، ۳۲ بایت) · `CRON_SECRET` · `ORDERS_API_KEY` (کلید سراسری قدیمی و اختیاری؛ کلید هر فروشگاه از داشبورد ساخته می‌شود، `docs/ORDERS_API.md`) · `DASHBOARD_ORIGIN`
مقدارها فقط در Secrets سرور نگهداری شوند؛ هرگز در کد، لاگ یا مخزن نباشند.
