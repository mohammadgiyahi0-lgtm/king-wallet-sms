# 👑 KING WALLET SMS — اتصال پیامک بانکی به ربات‌های کینگ ولت

> [!WARNING]
> **⚠️ این برنامه فقط برای ربات‌های کینگ ولت (King Wallet) کار می‌کند.**
> برای ربات‌ها، فروشگاه‌ها یا سرویس‌های دیگر **کار نمی‌کند** و پشتیبانی نمی‌شود.
> برنامه بدون کد فعال‌سازی معتبر از ربات کینگ ولت (`KS-XXXX-XXXX-XXXX`) قفل می‌ماند.
>
> **This software works ONLY with King Wallet bots. It does not work with any other bot or service.**

## ⬇️ دانلود و نصب روی گوشی

### [📱 دانلود برنامه اندروید (king-wallet-sms.apk)](https://github.com/mohammadgiyahi0-lgtm/king-wallet-sms/releases/latest/download/king-wallet-sms.apk)

**نصب:**
1. روی لینک بالا در گوشی بزنید تا فایل دانلود شود.
2. فایل دانلودشده را باز کنید و **نصب (Install)** را بزنید.
3. اگر گوشی پرسید، اجازه‌ی «نصب از منابع ناشناس» را برای همان مرورگر یا مدیر فایل بدهید.
4. برنامه را باز کنید و کد فعال‌سازی ربات کینگ ولت را وارد کنید.

> اگر گوشی هشدار Play Protect نشان داد، «جزئیات بیشتر» ← «نصب به هر حال» را بزنید. این هشدار برای برنامه‌هایی است که از Google Play نصب نمی‌شوند.

<sub>فایل کد کامل (فقط برای برنامه‌نویس‌ها): [ZIP](https://github.com/mohammadgiyahi0-lgtm/king-wallet-sms/archive/refs/heads/main.zip)</sub>

---

## این برنامه چه کار می‌کند؟
پیامک‌های واریز بانکی را از گوشی اندروید (یا مودم) می‌خواند، به سرور می‌فرستد و پرداخت مشتری را خودکار با سفارش ربات کینگ ولت تطبیق می‌دهد. نتیجه در ربات تلگرام و داشبورد وب نمایش داده می‌شود.

**بخش‌ها:**
- 🖥 **سرور** (`supabase/`): تابع Edge با Deno/TypeScript، ربات تلگرام، دیتابیس PostgreSQL
- 🌐 **داشبورد وب** (`dashboard/`): پنل مدیریت فارسی و راست‌چین
- 📱 **برنامه اندروید** (`client_android/`): دریافت و ارسال پیامک بانکی

## پیش‌نیازها
| مورد | توضیح |
|---|---|
| ربات کینگ ولت | الزامی؛ کد فعال‌سازی و کلید API از همین ربات گرفته می‌شود |
| حساب [Supabase](https://supabase.com) | برای سرور و دیتابیس |
| [Supabase CLI](https://supabase.com/docs/guides/cli) | برای `db push` و `functions deploy` |
| توکن ربات تلگرام | از [@BotFather](https://t.me/BotFather)، در `BOT_TOKEN` |
| گوشی اندروید با سیم‌کارت حساب بانکی | برای دریافت پیامک‌ها |
| [Android Studio](https://developer.android.com/studio) و JDK 17 | برای ساخت برنامه اندروید |
| [Deno](https://deno.com) | برای اجرای تست‌های سرور |
| Node.js و Python 3 | برای اسکریپت‌ها و تست‌ها (اختیاری) |
| هاست استاتیک با HTTPS | برای داشبورد |

## متغیرهای لازم (`.env`)
فایل `.env.example` را به `.env` کپی و پر کنید. **فایل `.env` را هرگز در گیت‌هاب نگذارید.**

| متغیر | کاربرد |
|---|---|
| `BOT_TOKEN` | توکن ربات تلگرام |
| `TELEGRAM_WEBHOOK_SECRET` | رمز وب‌هوک تلگرام |
| `DATA_KEY` | کلید رمزنگاری داده (`openssl rand -base64 32`) |
| `CRON_SECRET` | رمز کارهای زمان‌بندی‌شده |
| `ORDERS_API_KEY` | کلید API سفارش‌ها |
| `MANAGE_CODE` | کد مدیریت برای تأیید رسیدها (حداقل ۱۰ کاراکتر) |
| `DASHBOARD_ORIGIN` | آدرس دامنه داشبورد |

## شروع سریع
```bash
git clone https://github.com/mohammadgiyahi0-lgtm/king-wallet-sms.git
cd king-wallet-sms
cp .env.example .env        # مقادیر را پر کنید
supabase db push
supabase secrets set --env-file .env
supabase functions deploy king-sms-server --no-verify-jwt
```
سپس برنامه اندروید را از پوشه `client_android` در Android Studio بسازید، آدرس سرور و کد فعال‌سازی ربات کینگ ولت را وارد کنید. جزئیات کامل در ادامه آمده است.

---

## جزئیات کامل پروژه

| بخش | پوشه | تکنولوژی |
|---|---|---|
| سرور آنلاین + ربات تلگرام + API ادمین | `supabase/` | Deno/TypeScript، grammY، PostgreSQL |
| داشبورد وب مرکزی | `dashboard/index.html` | HTML/JS تک‌فایل (فارسی، راست‌چین، روشن/تاریک) |
| کلاینت اندروید | `client_android/` | Kotlin، WorkManager، Android Keystore |
| تست دودی و آزمون پذیرش سرور | `scripts/smoke_test.sh`, `scripts/acceptance_test.sh` | bash/curl |
| بکاپ رمزنگاری‌شده و بازیابی | `scripts/backup.sh`, `scripts/restore.sh` | pg_dump + openssl |
| تست پارسر پیامک و منطق تأیید مالی (۷۲ تست) | `supabase/functions/king-sms-server/*_test.ts` | `deno test` |
| تست یکپارچه سرور (۳۰۱ بررسی، روی DB شبیه‌سازی‌شده در حافظه) | `tests/integration.cjs` | `npm i typescript && node tests/integration.cjs` |
| تست رابط داشبورد در مرورگر واقعی (بک‌اند ساختگی) | `tests/dashboard_ui.cjs` | `npm i playwright` ← `node tests/dashboard_ui.cjs` |
| پایش خودکار (دیسک، دیتابیس، صف، آفلاین، بکاپ) | `scripts/healthcheck.sh` | bash + cron |
| کارگاه آفلاین (بدون سرور و اینترنت) | `scripts/workshop.cjs` | `node scripts/workshop.cjs` ← `docs/OFFLINE_AND_ONLINE.md` |
| آنلاین‌سازی با یک دستور | `scripts/go_online.sh` | `--gen-env` ← `--check` ← `--apply <ref>` |
| نسخه‌گذاری و انتشار | `CHANGELOG.md`, `scripts/release_tools.py` | تگ `vX.Y.Z` ← Release خودکار |
| CI | `.github/workflows/ci.yml` | GitHub Actions |
| مستندات | `docs/` | معماری، عملیات، راهنمای اپراتور، ER دیتابیس، برنامه و گزارش آزمون، قوانین پارسر، ساخت اندروید |

## 🛟 پشتیبانی و ارتباط با مدیریت
| | |
|---|---|
| 👤 پشتیبانی و ارتباط با مدیریت | [@Kingadminvpnn](https://t.me/Kingadminvpnn) |
| 🤖 ربات فروش کانفیگ | [@Kingvppnbot](https://t.me/Kingvppnbot) |
| 📢 کانال اطلاعیه‌ها | [@kingvppnn](https://t.me/kingvppnn) |
| 🎁 ربات فروش کانفیگ برای همه | [@KINGRobattbot](https://t.me/KINGRobattbot) |

🚀 تست رایگان ۳ روزه

این پیوندها در پایین داشبورد، تب «پشتیبانی» برنامه‌ی ویندوز و پایین صفحه‌ی «راهنما»ی اندروید هم هست.

## اتصال ربات فروش (قفل فعال‌سازی)
هر ربات یک فروشگاه است: کد فعال‌سازی `KS-XXXX-XXXX-XXXX` را با کلید API خودش می‌سازد و راستی‌آزمایی می‌کند، و پیامک‌های بانکی را از وب‌هوک (`sms.received`) می‌گیرد. برنامه‌ها بدون این کد قفل‌اند. راهنما: [`docs/BOT_INTEGRATION.md`](docs/BOT_INTEGRATION.md).

## نمایی از داشبورد
تصاویر نمونه (با داده‌ی ساختگی) در `docs/screenshots/`: نمای کلی (روشن/تاریک)، دستگاه‌ها، بررسی دستی و نسخه موبایل. داشبورد دکمه تغییر تم (🌓) دارد.

## ۱) سرور
1. `supabase db push` (یا اجرای به‌ترتیب `supabase/migrations/001_schema.sql` ← `002_source_ref.sql` ← `003_rate_limits.sql` ← `004_all_banks_feed.sql` ← … ← `009_token_age.sql` در SQL Editor)
2. کاربر مالک ربات: `insert into allowed_users (telegram_id, username, role) values (<ID>, 'me', 'owner');`
3. `.env` از روی `.env.example` → `supabase secrets set --env-file .env`
   (`DATA_KEY` را با `openssl rand -base64 32` بسازید؛ `DASHBOARD_ORIGIN` آدرس دامنه داشبورد است.)
4. `supabase functions deploy king-sms-server --no-verify-jwt`
5. وب‌هوک تلگرام (دستور بالای `index.ts`) + cron (انتهای اسکیما)
6. در ربات: `/addsender NAME` ← `/newcode`

## ۲) داشبورد
1. در Supabase > Authentication > Users یک کاربر بسازید، سپس:
   `insert into staff (user_id, role) select id, 'owner' from auth.users where email='you@example.com';`
2. در `dashboard/index.html` مقدار `SUPABASE_URL` و `SUPABASE_ANON_KEY` را بگذارید.
3. فایل را روی هر هاست استاتیک (دامنه اختصاصی + HTTPS) بگذارید و همان دامنه را در `DASHBOARD_ORIGIN` ست کنید.

## ۳) کلاینت ویندوز
```
pip install -r requirements.txt
py king_sms_client.py
```
تنظیمات ← آدرس سرور ← «جفت‌سازی با کد» (کد را از `/newcode` یا داشبورد بگیرید) ← پورت مودم‌ها (برای چند مودم با کاما: `COM5,COM7`؛ هر مودم با نام پورتش به‌عنوان منبع ثبت می‌شود) ← فعال‌سازی مودم ← ذخیره. دکمه‌های «تست مودم» و «اتصال مجدد مودم‌ها» در همان صفحه است. لاگ برنامه (بدون متن پیامک/توکن): `%APPDATA%\KingSMS\app.log`.

## ۴) کلاینت اندروید
پوشه `client_android` را در Android Studio باز کنید (Gradle wrapper را خودش می‌سازد) ← Run.
در برنامه: آدرس سرور + کد جفت‌سازی ← «درخواست مجوز» ← تنظیمات باتری را مستثنی کنید.

## بعد از نصب
- `deno test supabase/functions/king-sms-server/` ← سپس `scripts/acceptance_test.sh` ← سپس جدول `docs/TEST_PLAN.md`.
- برای عملیات روزمره، بکاپ، پایش و عیب‌یابی: `docs/OPERATIONS.md`. آموزش کار روزانه‌ی اپراتورها: `docs/OPERATOR_GUIDE.md`. اتصال سیستم فروشگاه (کلید API هر فروشگاه، وب‌هوک امضاشده): `docs/ORDERS_API.md`. ساختار دیتابیس: `docs/DATABASE_ER.md` (بازتولید: `python3 scripts/gen_er.py > docs/DATABASE_ER.md`). نتیجه‌ی آزمون‌ها: `docs/TEST_REPORT.md`.

## قابلیت‌های تکمیلی
- **همه‌ی بانک‌ها + فوروارد به ربات:** کشف فرستنده‌ها از گوشی/مودم، «انتخاب همه» در داشبورد، فوروارد هر پیام بانک به تلگرام (کارت ماسک، رمز یکبارمصرف پنهان)، دکمه‌های تأیید/رد در ربات، گزارش روزانه، سقف تأیید خودکار، QR جفت‌سازی، اعلان صوتی و PWA — راهنما: `docs/BANKS_AND_FEED.md`.
- **بازیابی پیامک اندروید:** قبل از هر همگام‌سازی، صندوق پیامک گوشی (۲۴ ساعت اخیر یا از آخرین نقطه) برای پیامک‌های از دست‌رفته بررسی می‌شود؛ دکمه «بازیابی ۷ روز اخیر» هم در برنامه هست.
- **نسخه کلاینت:** در داشبورد «تنظیمات» حداقل نسخه مجاز را بگذارید؛ دستگاه‌های قدیمی‌تر در لیست نشان ⚠ می‌گیرند و خود برنامه هشدار نشان می‌دهد.
- **محدودیت نرخ جفت‌سازی** پایدار در دیتابیس است (`003_rate_limits.sql`)؛ بقیه مسیرها best-effort در حافظه‌اند.
- **داشبورد:** صفحه‌بندی (۵۰ تایی) برای پیامک‌ها/سفارش‌ها/ممیزی و بازخوانی خودکار نمای کلی، دستگاه‌ها و بررسی دستی.
- **پایش:** `scripts/healthcheck.sh` را با cron هر ۵ دقیقه اجرا کنید (راهنما: `docs/OPERATIONS.md`).

## نکات مهم
- هیچ‌کدام از بخش‌ها روی دستگاه/سرور واقعی اجرا و تست نشده‌اند. قبل از استفاده، آزمون‌های «معیارهای پذیرش» سند را در محیط تست اجرا کنید.
- پارسر پیامک (`parser.ts`، با ۱۰ تست) عمومی است؛ با نمونه پیامک واقعی بانک‌ها تنظیم شود.
- مبلغ‌ها به ریال؛ کنترل مانده بانکی پیش‌فرض روشن است و اولین پیامک هر کارت دستی تأیید می‌شود.
- `ok:true` در پاسخ `/sms` یعنی «ثبت شد»، نه «پرداخت تأیید شد».
- Gradle wrapper را Android Studio می‌سازد (راهنما: `docs/ANDROID_BUILD.md`)؛ امضای release با `scripts/make_keystore.sh`؛ حالت پایدار (Foreground) در اندروید داخل برنامه قابل روشن‌کردن است.
- قالب پیامک هر بانک را بدون تغییر کد از داشبورد تنظیم کنید: `docs/PARSER_RULES.md`.
- مودم در حالت PDU خوانده می‌شود (فارسی/UCS2، فرستنده الفبایی و پیامک‌های چندبخشی ادغام می‌شوند). چندبخشی ناقص تا ۳۰ دقیقه روی مودم می‌ماند و بعد ناقص تحویل و در سرور «نیازمند بررسی» می‌شود. با مودم واقعی خودتان حتماً تست کنید (برخی مدل‌ها PDU را متفاوت برمی‌گردانند).
- کلاینت اندروید دارای سرویس Foreground نیست؛ روی برخی گوشی‌ها (شیائومی، هوآوی…) باید Autostart و بهینه‌سازی باتری دستی غیرفعال شود.

## ویژگی‌های v2.3 — فهرست کامل: [CHANGELOG.md](CHANGELOG.md)
- 🔏 رسید QR قابل استعلام، 🧠 امتیاز اعتماد مشتری و سقف هوشمند (اختیاری)، 📉 نبض فروش. جزئیات: `docs/ADMIN_PANEL.md`.

## ویژگی‌های v2.2
- 👑 پیام کامل ربات (برند، بانک، موجودی، تاریخ)، 🔎 جستجو، 🗂 گفتگوها، 📈 مقایسه، 📤 خروجی خودکار، 🤖 `reply_text`، 🔊 اعلان صوتی، 🙈 نمایش مخفی، 🧩 ویجت. جزئیات: `docs/ADMIN_PANEL.md`.

## ویژگی‌های v2.1
- 🔌 کانال‌های Slack/Bark/وب‌هوک با قالب و فیلتر، ✍️ قالب فید تلگرام، 📶 دو سیم‌کارت، 🔔 اعلان برنامه‌ی بانک (اختیاری)، 🔋 تاریخچه‌ی باتری. جزئیات: `docs/ADMIN_PANEL.md`.

## ویژگی‌های v2.0
- 🧪 کارگاه آفلاین و 🚀 آنلاین‌سازی با یک دستور (`docs/OFFLINE_AND_ONLINE.md`)، 🧾 رسید تصویری، 🛡 گوشی پشتیبان، 🧭 نمره‌ی سلامت.

## ویژگی‌های v1.9 (رادار، پیش‌بینی سکوت، تم شب)
- 📡 **رادار پشتیبانی** در داشبورد: پیامک‌های زنده با سفر هر پیامک، ردیف‌های مشکل‌دار قرمز چشمک‌زن، دکمه‌های سریع (تأیید دستی، ارسال دوباره به ربات، پیام آماده برای مشتری).
- 🔇 **پیش‌بینی سکوت دستگاه** با علت محتمل، و ⏰ هشدار پیامک معطل‌مانده در بررسی دستی (migration `014_radar_silence.sql`).
- 🗓 گزارش هفتگی با ساعات اوج، درصد تطبیق خودکار و مقایسه با هفته‌ی قبل.
- 👑 تم شب (شب/طلایی) و لوگو در داشبورد، اندروید و ویندوز. جزئیات: `docs/ADMIN_PANEL.md`.

## ویژگی‌های v1.8
پیامک جعلی، حالت اضطراری فروش، گزارش روزانه/هفتگی، لینک/QR فعال‌سازی، پشتیبان‌گیری: `docs/BOT_INTEGRATION.md`.

## پنل مدیریت (v1.7)
ورود با شماره + کد مدیر، پیامک‌های فوروارد‌شده به ربات، مشتریان و مدیریت مدیران: `docs/ADMIN_PANEL.md`.

## نگهبان سلامت گوشی (v1.6)
اندروید در هر heartbeat باتری، اینترنت، دسترسی پیامک، بهینه‌ساز باتری و دسترسی اعلان را می‌فرستد. سرور اگر پیامک عملاً دریافت نمی‌شود هشدار تلگرام و رویداد `device.health` (و برای قطعی `device.offline` / `device.online`) به وب‌هوک ربات می‌فرستد؛ برنامه هم نوار 🟢/🟡/🔴 نشان می‌دهد. جزئیات: `docs/BOT_INTEGRATION.md`.
