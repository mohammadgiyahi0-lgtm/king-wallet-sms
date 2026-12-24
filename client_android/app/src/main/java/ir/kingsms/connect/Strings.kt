package ir.kingsms.connect

/**
 * متن‌های رابط (فارسی/انگلیسی) بدون وابستگی به Android تا با JUnit تست شوند (StringsTest).
 * جای‌نگهدار: {0}، {1}، … (ترتیب ثابت). کلید ناموجود → متن فارسی → خود کلید.
 * با تغییر هر متن consent_* باید Prefs.CONSENT_VERSION افزایش یابد (StringsTest هش را کنترل می‌کند).
 */
object Strings {
    val FA: Map<String, String> = mapOf(
        "app_name" to "کینگ ولت پیامک",
        // --- وضعیت و همگام‌سازی
        "status" to "وضعیت", "st_unpaired" to "⚪ جفت نشده", "st_paired" to "🟢 جفت‌شده", "st_revoked" to "🔴 دسترسی لغو شده",
        "st_queue" to "صف ارسال: {0}", "st_last_sync" to "آخرین همگام‌سازی: {0}", "st_receiving_on" to "دریافت پیامک: فعال", "st_receiving_off" to "دریافت پیامک: متوقف",
        "st_old_version" to "⚠ نسخه برنامه قدیمی است؛ لطفاً به‌روزرسانی کنید",
        "st_health_ok" to "🟢 سلامت گوشی: همه‌چیز درست است", "st_health_warn" to "🟡 احتمال قطع‌شدن بی‌صدا: {0}", "st_health_bad" to "🔴 پیامک‌ها الان دریافت نمی‌شوند: {0}",
        "hi_no_sms_perm" to "دسترسی پیامک قطع است", "hi_no_net" to "اینترنت ندارد", "hi_battery_critical" to "باتری تقریباً خالی است",
        "hi_battery_low" to "باتری کم است", "hi_battery_opt" to "بهینه‌ساز باتری فعال است (اندروید ممکن است برنامه را ببندد)", "hi_no_notif_perm" to "دسترسی اعلان بسته است",
        "sync_now" to "همگام‌سازی همین حالا", "sync_queued" to "درخواست همگام‌سازی ثبت شد",
        "update_banner" to "نسخه‌ی {0} منتشر شده است.", "update_btn" to "دانلود نسخه‌ی جدید",
        // --- شروع/توقف دریافت
        "receive_title" to "دریافت پیامک", "receive_stop" to "توقف دریافت", "receive_start" to "شروع دریافت",
        "receive_note" to "با «توقف»، پیامک‌های جدید دیگر ذخیره نمی‌شوند و بازیابی خودکار صندوق هم انجام نمی‌شود؛ ولی پیامک‌های داخل صف همچنان ارسال می‌شوند.",
        "receive_stopped_toast" to "دریافت متوقف شد", "receive_started_toast" to "دریافت فعال شد",
        // --- جفت‌سازی
        "pairing" to "فعال‌سازی با کد ربات", "server_hint" to "آدرس سرور (…/functions/v1/king-sms-server)", "code_hint" to "کد اتصال ربات (KSC1.… یا KS-XXXX-XXXX-XXXX)", "name_hint" to "نام دستگاه",
        "pair_btn" to "فعال‌سازی", "scan_btn" to "📷 اسکن QR جفت‌سازی از داشبورد", "scan_prompt" to "QR داشبورد را اسکن کنید", "pair_confirm" to "این لینک فعال‌سازی، برنامه را به سرور «{0}» وصل می‌کند و پیامک‌های بانکی به آن فرستاده می‌شود. فقط اگر مال خود/ربات شماست تأیید کنید.", "scan_bad" to "این QR مربوط به کینگ ولت پیامک نیست",
        "pair_need" to "آدرس و کد را وارد کنید", "pair_ok_bot" to "فعال‌سازی انجام شد. ربات: {0}", "st_bot" to "🤖 ربات: {0}", "locked_need_activation" to "ابتدا با «کد فعال‌سازی» که ربات به شما داده برنامه را فعال کنید.", "pair_err_code" to "کد فعال‌سازی نامعتبر، مصرف‌شده یا منقضی است. کد تازه را از ربات بگیرید.", "pair_err_shop" to "این ربات/فروشگاه غیرفعال است. با پشتیبانی تماس بگیرید.", "pair_err_rate" to "تلاش بیش از حد؛ چند دقیقه بعد دوباره امتحان کنید.", "pair_err_other" to "خطای نامشخص؛ دوباره تلاش کنید یا با پشتیبانی تماس بگیرید.", "pair_ok" to "جفت‌سازی موفق بود", "pair_fail" to "جفت‌سازی ناموفق: {0}", "pair_conn" to "اتصال",
        // --- مجوزها
        "perm_title" to "دسترسی‌ها (برای دریافت خودکار پیامک بانکی ضروری است)",
        "perm_note" to "فقط پیامک فرستنده‌های مجاز بانکی ذخیره و ارسال می‌شود؛ پیامک‌های شخصی خوانده نمی‌شوند.",
        "perm_btn" to "درخواست مجوز پیامک و اعلان",
        "perm_why_title" to "چرا این مجوزها؟",
        "perm_why_body" to "دریافت پیامک: برای گرفتن پیامک بانک در لحظه‌ی رسیدن.\nخواندن پیامک: فقط برای بازیابی پیامک‌های بانکی از دست‌رفته و یافتن نام فرستنده‌های بانکی.\nاعلان: برای هشدار قطع ارتباط، پر شدن صف و پیامک نیازمند بررسی.\n\nپیامک فرستنده‌هایی که مدیر مجاز نکرده هرگز ذخیره یا ارسال نمی‌شود.",
        "perm_continue" to "ادامه",
        "cancel" to "انصراف",
        "battery_btn" to "تنظیمات باتری (برنامه را از بهینه‌سازی مستثنی کنید)",
        // --- تنظیمات برنامه
        "settings_title" to "تنظیمات برنامه", "lang_row" to "زبان: {0}", "lang_name" to "فارسی", "lang_en_name" to "English", "lang_pick" to "زبان",
        "theme_row" to "تم: {0}", "theme_pick" to "تم", "theme_system" to "مطابق گوشی", "theme_light" to "روشن", "theme_dark" to "تاریک",
        "notify_cb" to "نمایش اعلان‌ها و هشدارها",
        "keepalive_cb" to "حالت پایدار (سرویس Foreground با اعلان دائمی؛ برای گوشی‌هایی که برنامه را می‌بندند)",
        "threshold_hint" to "آستانه‌ی هشدار پر شدن صف (۱ تا {0})", "threshold_save" to "ذخیره‌ی آستانه", "threshold_bad" to "عدد معتبر بین ۱ و {0} وارد کنید", "threshold_ok" to "ذخیره شد",
        // --- ابزارها
        "backfill_btn" to "بازیابی پیامک‌های بانکی از صندوق گوشی…", "backfill_pick" to "بازیابی پیامک‌ها از چند روز اخیر؟", "days_n" to "{0} روز اخیر", "backfill_ok" to "{0} پیامک بانکی به صف اضافه شد", "backfill_none" to "پیامک جدیدی یافت نشد (یا مجوز پیامک داده نشده)",
        "discover_btn" to "یافتن فرستنده‌های بانکی از صندوق پیامک", "discover_title" to "یافتن فرستنده‌های بانکی",
        "discover_msg" to "صندوق پیامک ۹۰ روز اخیر بررسی می‌شود و فقط «نام فرستنده‌های سرویس» و تعداد پیام‌ها به سرور ارسال می‌شود تا مدیر مجازشان کند. متن پیامک و شماره‌ی افراد ارسال نمی‌شود.",
        "discover_none" to "فرستنده‌ی سرویسی پیدا نشد (یا مجوز پیامک/جفت‌سازی لازم است)", "discover_ok" to "{0} فرستنده به مدیر پیشنهاد شد", "discover_fail" to "ارسال پیشنهاد ناموفق بود",
        // --- ورود دستی
        "manual_title" to "ورود دستی پیامک", "manual_body_hint" to "متن پیامک", "manual_btn" to "پیش‌نمایش و ارسال", "manual_need" to "فرستنده و متن لازم است",
        "preview" to "پیش‌نمایش", "manual_preview" to "فرستنده: {0}\n\n{1}\n\n(ورود دستی تأیید پرداخت نیست؛ سرور اعتبارسنجی می‌کند)", "send" to "ارسال",
        "recent_title" to "آخرین پیامک‌ها (وضعیت محلی/وضعیت سرور)",
        "report_btn" to "📊 گزارش", "help_btn" to "❓ راهنما",
        // --- گزارش
        "report_title" to "گزارش", "rng_today" to "امروز", "rng_yesterday" to "دیروز", "rng_7d" to "۷ روز", "rng_30d" to "۳۰ روز",
        "rep_loading" to "در حال دریافت گزارش…", "rep_not_paired" to "ابتدا دستگاه را جفت کنید.",
        "rep_received" to "دریافت‌شده", "rep_confirmed" to "تأییدشده", "rep_needs_review" to "نیازمند بررسی", "rep_rejected" to "ردشده",
        "rep_duplicate" to "تکراری", "rep_error" to "خطا", "rep_confirmed_amount" to "جمع مبلغ تأییدشده (ریال)",
        "rep_period" to "فروشگاه: {0} — از {1} تا {2}", "rep_device" to "صف این دستگاه: {0}", "rep_daily" to "به تفکیک روز", "rep_day_line" to "{0}: دریافت {1} · تأیید {2} · بررسی {3}",
        "rep_err_offline" to "اتصال به سرور برقرار نشد.", "rep_err_unauthorized" to "دسترسی این دستگاه معتبر نیست؛ دوباره جفت‌سازی کنید.",
        "rep_err_http_error" to "خطای سرور ({0}).", "rep_err_bad_response" to "پاسخ سرور نامعتبر بود.",
        // --- رضایت‌نامه
        "sim_btn" to "📶 اجازه‌ی تشخیص سیم‌کارت (دو سیم‌کارت)",
        "sim_why_title" to "تشخیص سیم‌کارت",
        "sim_why_body" to "برای اینکه در پنل معلوم شود هر پیامک به سیم ۱ رسیده یا سیم ۲، اندروید مجوز «وضعیت تلفن» می‌خواهد. فقط شماره‌ی اسلات و نام نمایشی سیم‌کارت خوانده می‌شود؛ شماره‌ی تلفن شما خوانده یا ارسال نمی‌شود. این مجوز اختیاری است.",
        "notif_title" to "اعلان برنامه‌ی بانک (اختیاری)",
        "notif_note" to "اگر بانک شما گاهی فقط اعلان برنامه می‌دهد و پیامک نمی‌فرستد، نام بسته‌ی برنامه را بنویسید (مثل ir.bank.app؛ با کاما جدا کنید). مدیر باید فرستنده‌ی APP-<نام بسته با حروف بزرگ> را در پنل مجاز کند. فقط اعلان همین برنامه‌ها خوانده می‌شود.",
        "notif_pkgs_hint" to "نام بسته‌ها (با کاما)",
        "notif_save" to "ذخیره‌ی برنامه‌ها",
        "notif_saved" to "{0} برنامه ذخیره شد",
        "notif_on" to "دسترسی اعلان‌ها: فعال ✅ (تغییر)",
        "notif_off" to "فعال‌سازی دسترسی به اعلان‌ها",
        "ch_pay" to "پرداخت تأییدشده", "ch_big" to "پرداخت بزرگ", "ch_alert" to "هشدار بررسی دستی", "rial" to "ریال",
        "n_pay" to "✅ پرداخت {0} تأیید شد", "n_pay_hidden" to "✅ یک پرداخت جدید تأیید شد",
        "n_big" to "💰 پرداخت بزرگ {0} تأیید شد", "n_big_hidden" to "💰 یک پرداخت بزرگ تأیید شد",
        "snd_title" to "صدای پرداخت و حالت نمایش مخفی",
        "snd_cb" to "🔊 صدای اختصاصی برای پرداخت، مبلغ بزرگ و هشدار بررسی",
        "hide_cb" to "🙈 نمایش مخفی: مبلغ هرگز در اعلان و صفحه‌ی قفل نیاید",
        "snd_big_hint" to "مبلغ بزرگ از (ریال)", "snd_big_save" to "ذخیره‌ی سقف مبلغ بزرگ", "snd_saved" to "ذخیره شد",
        "snd_test_pay" to "🔔 تست صدای پرداخت", "snd_test_big" to "🔔 تست صدای مبلغ بزرگ", "snd_test_alert" to "🔔 تست صدای هشدار",
        "w_today" to "امروز: {0} پیامک", "w_last" to "آخرین: {0}", "w_online" to "● متصل", "w_offline" to "○ آفلاین", "w_stopped" to "■ دریافت متوقف", "w_queue" to "{0} در صف",
        "consent_title" to "رضایت‌نامه و مجوزها",
        "consent_h_read" to "چه چیزی خوانده می‌شود",
        "consent_p_read" to "فقط پیامک‌هایی که از فرستنده‌های مجاز بانکی (فهرست مدیر فروشگاه) به این گوشی می‌رسد. پیامک‌های شخصی، رمزهای یک‌بارمصرف سایر برنامه‌ها و فرستنده‌های غیرمجاز ذخیره یا ارسال نمی‌شوند. اگر خودتان «اعلان برنامه‌ی بانک» را روشن کنید، اعلان‌های فقط همان برنامه‌هایی که نام بسته‌شان را وارد کرده‌اید (و مدیر فرستنده‌ی آن را مجاز کرده) هم مثل پیامک خوانده می‌شود.",
        "consent_h_sent" to "چه چیزی به سرور ارسال می‌شود",
        "consent_p_sent" to "متن پیامک‌های فرستنده‌ی مجاز، نام فرستنده، زمان دریافت، تعداد پیام‌های در صف، آخرین خطا و نسخه‌ی برنامه به سرور فروشگاه شما ارسال می‌شود تا پرداخت‌ها با سفارش‌ها تطبیق داده شوند. اگر «یافتن فرستنده‌های بانکی» را بزنید، نام فرستنده‌های سرویس و تعداد پیام‌هایشان (بدون متن) هم به‌عنوان پیشنهاد ارسال می‌شود. مدیر فروشگاه هر زمان می‌تواند دسترسی این دستگاه را لغو کند. همچنین شماره‌ی سیم‌کارت دریافت‌کننده (سیم ۱ یا ۲) و نام نمایشی سیم‌کارت‌ها، در صورت دادن مجوز تلفن. شماره‌ی تلفن سیم‌کارت خوانده نمی‌شود.",
        "consent_h_local" to "چه چیزی روی این گوشی می‌ماند",
        "consent_p_local" to "صف ارسال در حافظه‌ی خود برنامه نگه داشته می‌شود و پیامک‌های ارسال‌شده پس از ۳۰ روز پاک می‌شوند. توکن اتصال با Android Keystore رمزنگاری می‌شود.",
        "consent_h_perm" to "مجوزهایی که لازم است",
        "consent_p_perm" to "دریافت پیامک و خواندن پیامک (برای دریافت و بازیابی پیامک بانکی)، اعلان‌ها (هشدارها)، و اجرای پس‌زمینه/سرویس پایدار (تا برنامه توسط گوشی بسته نشود). همه‌ی مجوزها جداگانه و با توضیح درخواست می‌شوند و می‌توانید در تنظیمات گوشی لغوشان کنید. مجوز «وضعیت تلفن» (اختیاری، فقط برای تشخیص سیم ۱/۲) و دسترسی به اعلان‌ها (اختیاری، فقط اگر اعلان برنامه‌ی بانک را روشن کنید).",
        "consent_footer" to "با «می‌پذیرم» موافقت می‌کنید که برنامه طبق توضیحات بالا کار کند. با «نمی‌پذیرم» برنامه بسته می‌شود و هیچ پیامکی دریافت نمی‌شود.",
        "consent_accept" to "می‌پذیرم", "consent_decline" to "نمی‌پذیرم",
        // --- اعلان‌ها
        "ch_main" to "هشدارهای کینگ ولت پیامک", "ch_fg" to "کینگ ولت پیامک (فعال)", "fg_text" to "دریافت و ارسال پیامک‌های بانکی فعال است",
        "n_sms" to "{0} پیامک بانکی جدید دریافت شد", "n_lost" to "ارتباط با سرور قطع شد؛ پیامک‌ها در صف می‌مانند", "n_restored" to "ارتباط با سرور برقرار شد",
        "n_queue" to "صف ارسال پر شده است: {0} پیامک (آستانه {1})", "n_service_stopped" to "سرویس پایدار متوقف شده است؛ برنامه را باز کنید",
        "n_review" to "پیامکی نیازمند بررسی دستی شد", "n_revoked" to "دسترسی این دستگاه لغو شد؛ دوباره جفت کنید",
        "err_offline" to "اینترنت/سرور در دسترس نیست",
        // --- راهنما
        "help_title" to "راهنما",
        "support_title" to "🛟 پشتیبانی و ارتباط با مدیریت", "support_admin" to "👤 پشتیبانی و ارتباط با مدیریت", "support_shop" to "🤖 ربات فروش کانفیگ", "support_channel" to "📢 کانال اطلاعیه‌ها", "support_bot2" to "🎁 ربات فروش کانفیگ برای همه", "support_trial" to "🚀 تست رایگان ۳ روزه",
        "help_h1" to "۱) نصب و جفت‌سازی", "help_p1" to "برنامه را مستقیم (APK) نصب کنید. از مدیر فروشگاه «کد جفت‌سازی» یا QR بگیرید؛ آدرس سرور و کد را وارد کنید (یا QR را اسکن کنید) و «جفت‌سازی» را بزنید. وضعیت باید «🟢 جفت‌شده» شود.",
        "help_h2" to "۲) مجوزها", "help_p2" to "«درخواست مجوز پیامک و اعلان» را بزنید و هر سه مجوز را بدهید. بدون مجوز پیامک، دریافت خودکار کار نمی‌کند.",
        "help_h3" to "۳) باتری و حالت پایدار", "help_p3" to "در برخی گوشی‌ها (شیائومی، هوآوی، سامسونگ…) سیستم برنامه را در پس‌زمینه می‌بندد: برنامه را از بهینه‌سازی باتری مستثنی کنید، Autostart را روشن کنید و «حالت پایدار» را فعال کنید. بدون حالت پایدار همگام‌سازی دوره‌ای هر ۱۵ دقیقه یک‌بار است.",
        "help_h4" to "۴) شروع و توقف دریافت", "help_p4" to "دکمه‌ی «توقف دریافت» ذخیره‌ی پیامک‌های جدید را متوقف می‌کند (مثلاً هنگام تعویض سیم‌کارت). پیامک‌های داخل صف همچنان ارسال می‌شوند.",
        "help_h5" to "۵) معنی وضعیت‌ها", "help_p5" to "ارسال‌شده یعنی سرور پیامک را ثبت کرده؛ «تأییدشده» یعنی سرور پرداخت را با سفارش تطبیق داده است. «نیازمند بررسی» را مدیر در داشبورد یا ربات تلگرام بررسی می‌کند. «ردشده» یعنی فرستنده یا قالب مجاز نبوده است.",
        "help_h6" to "۶) گزارش", "help_p6" to "صفحه‌ی «گزارش» تعداد پیامک‌ها و مبلغ تأییدشده‌ی همین فروشگاه را برای امروز، دیروز، ۷ و ۳۰ روز نشان می‌دهد.",
        "help_h7" to "۷) عیب‌یابی", "help_p7" to "• «جفت نشده»: کد را دوباره بگیرید (هر کد یک‌بار مصرف است).\n• «دسترسی لغو شده»: مدیر دستگاه را لغو کرده؛ دوباره جفت کنید.\n• پیامک نمی‌آید: مجوز پیامک، دکمه‌ی «شروع دریافت» و مجاز بودن فرستنده را بررسی کنید.\n• صف بالا می‌رود: اینترنت را بررسی کنید و «همگام‌سازی همین حالا» را بزنید.\n• پیامک‌های از دست‌رفته: «بازیابی پیامک‌های ۷ روز اخیر».",
        "back" to "بازگشت",
    )

    val EN: Map<String, String> = mapOf(
        "app_name" to "King Wallet SMS",
        "status" to "Status", "st_unpaired" to "⚪ Not paired", "st_paired" to "🟢 Paired", "st_revoked" to "🔴 Access revoked",
        "st_queue" to "Send queue: {0}", "st_last_sync" to "Last sync: {0}", "st_receiving_on" to "SMS reception: on", "st_receiving_off" to "SMS reception: stopped",
        "st_old_version" to "⚠ This app version is outdated; please update",
        "st_health_ok" to "🟢 Phone health: all good", "st_health_warn" to "🟡 May silently stop: {0}", "st_health_bad" to "🔴 SMS are NOT being received now: {0}",
        "hi_no_sms_perm" to "SMS permission is off", "hi_no_net" to "No internet", "hi_battery_critical" to "Battery almost empty",
        "hi_battery_low" to "Battery low", "hi_battery_opt" to "Battery optimization is on (Android may kill the app)", "hi_no_notif_perm" to "Notification permission is off",
        "sync_now" to "Sync now", "sync_queued" to "Sync requested",
        "update_banner" to "Version {0} is available.", "update_btn" to "Download new version",
        "receive_title" to "SMS reception", "receive_stop" to "Stop receiving", "receive_start" to "Start receiving",
        "receive_note" to "While stopped, new messages are not stored and automatic inbox recovery is off; messages already in the queue are still sent.",
        "receive_stopped_toast" to "Reception stopped", "receive_started_toast" to "Reception started",
        "pairing" to "Activate with bot code", "server_hint" to "Server URL (…/functions/v1/king-sms-server)", "code_hint" to "Bot connection code (KSC1.… or KS-XXXX-XXXX-XXXX)", "name_hint" to "Device name",
        "pair_btn" to "Activate", "scan_btn" to "📷 Scan pairing QR from the dashboard", "scan_prompt" to "Scan the dashboard QR", "pair_confirm" to "This link connects the app to server \"{0}\" and bank SMS will be sent to it. Confirm only if it is yours/your bot's.", "scan_bad" to "This QR is not for King Wallet SMS",
        "pair_need" to "Enter the server URL and code", "pair_ok_bot" to "Activated. Bot: {0}", "st_bot" to "🤖 Bot: {0}", "locked_need_activation" to "Activate the app first with the activation code your bot gave you.", "pair_err_code" to "The activation code is invalid, already used or expired. Get a new one from the bot.", "pair_err_shop" to "This bot/shop is inactive. Contact support.", "pair_err_rate" to "Too many attempts; try again in a few minutes.", "pair_err_other" to "Unknown error; try again or contact support.", "pair_ok" to "Paired successfully", "pair_fail" to "Pairing failed: {0}", "pair_conn" to "connection",
        "perm_title" to "Permissions (required for automatic bank SMS capture)",
        "perm_note" to "Only messages from allowed bank senders are stored and sent; personal messages are not read.",
        "perm_btn" to "Request SMS and notification permissions",
        "perm_why_title" to "Why these permissions?",
        "perm_why_body" to "Receive SMS: to capture bank messages the moment they arrive.\nRead SMS: only to recover missed bank messages and to find bank sender names.\nNotifications: to warn about lost connection, a full queue and messages needing review.\n\nMessages from senders the manager has not allowed are never stored or sent.",
        "perm_continue" to "Continue",
        "cancel" to "Cancel",
        "battery_btn" to "Battery settings (exclude the app from optimization)",
        "settings_title" to "App settings", "lang_row" to "Language: {0}", "lang_name" to "English", "lang_en_name" to "English", "lang_pick" to "Language",
        "theme_row" to "Theme: {0}", "theme_pick" to "Theme", "theme_system" to "Follow phone", "theme_light" to "Light", "theme_dark" to "Dark",
        "notify_cb" to "Show notifications and alerts",
        "keepalive_cb" to "Persistent mode (foreground service with a permanent notification; for phones that kill the app)",
        "threshold_hint" to "Queue-full alert threshold (1 to {0})", "threshold_save" to "Save threshold", "threshold_bad" to "Enter a valid number between 1 and {0}", "threshold_ok" to "Saved",
        "backfill_btn" to "Recover bank messages from the phone inbox…", "backfill_pick" to "Recover messages from how many days back?", "days_n" to "Last {0} day(s)", "backfill_ok" to "{0} bank message(s) added to the queue", "backfill_none" to "Nothing new found (or SMS permission not granted)",
        "discover_btn" to "Find bank senders from the SMS inbox", "discover_title" to "Find bank senders",
        "discover_msg" to "The last 90 days of the inbox are scanned, and only service sender names and message counts are sent to the server so the manager can allow them. Message text and personal numbers are not sent.",
        "discover_none" to "No service senders found (or SMS permission/pairing is missing)", "discover_ok" to "{0} sender(s) suggested to the manager", "discover_fail" to "Sending the suggestions failed",
        "manual_title" to "Manual SMS entry", "manual_body_hint" to "Message text", "manual_btn" to "Preview and send", "manual_need" to "Sender and text are required",
        "preview" to "Preview", "manual_preview" to "Sender: {0}\n\n{1}\n\n(Manual entry does not confirm a payment; the server validates it)", "send" to "Send",
        "recent_title" to "Latest messages (local status/server status)",
        "report_btn" to "📊 Report", "help_btn" to "❓ Help",
        "report_title" to "Report", "rng_today" to "Today", "rng_yesterday" to "Yesterday", "rng_7d" to "7 days", "rng_30d" to "30 days",
        "rep_loading" to "Loading report…", "rep_not_paired" to "Pair this device first.",
        "rep_received" to "Received", "rep_confirmed" to "Confirmed", "rep_needs_review" to "Needs review", "rep_rejected" to "Rejected",
        "rep_duplicate" to "Duplicate", "rep_error" to "Error", "rep_confirmed_amount" to "Confirmed amount total (IRR)",
        "rep_period" to "Shop: {0} — {1} to {2}", "rep_device" to "This device's queue: {0}", "rep_daily" to "By day", "rep_day_line" to "{0}: received {1} · confirmed {2} · review {3}",
        "rep_err_offline" to "Could not reach the server.", "rep_err_unauthorized" to "This device is no longer authorized; pair again.",
        "rep_err_http_error" to "Server error ({0}).", "rep_err_bad_response" to "The server's response was invalid.",
        "sim_btn" to "📶 Allow SIM detection (dual SIM)",
        "sim_why_title" to "SIM detection",
        "sim_why_body" to "To show in the panel whether each message arrived on SIM 1 or SIM 2, Android asks for the \"phone state\" permission. Only the slot number and the SIM display name are read; your phone number is never read or sent. This permission is optional.",
        "notif_title" to "Bank app notifications (optional)",
        "notif_note" to "If your bank sometimes sends only an app notification and no SMS, enter the app's package name (e.g. ir.bank.app; comma separated). The manager must allow the sender APP-<PACKAGE NAME IN CAPITALS> in the panel. Only notifications of these apps are read.",
        "notif_pkgs_hint" to "Package names (comma separated)",
        "notif_save" to "Save apps",
        "notif_saved" to "{0} app(s) saved",
        "notif_on" to "Notification access: on ✅ (change)",
        "notif_off" to "Grant notification access",
        "ch_pay" to "Confirmed payment", "ch_big" to "Large payment", "ch_alert" to "Manual review alert", "rial" to "IRR",
        "n_pay" to "✅ Payment {0} confirmed", "n_pay_hidden" to "✅ A new payment was confirmed",
        "n_big" to "💰 Large payment {0} confirmed", "n_big_hidden" to "💰 A large payment was confirmed",
        "snd_title" to "Payment sounds and privacy mode",
        "snd_cb" to "🔊 Distinct sounds for payments, large payments and review alerts",
        "hide_cb" to "🙈 Privacy mode: never show amounts in notifications or on the lock screen",
        "snd_big_hint" to "Large payment from (IRR)", "snd_big_save" to "Save large-payment limit", "snd_saved" to "Saved",
        "snd_test_pay" to "🔔 Test payment sound", "snd_test_big" to "🔔 Test large-payment sound", "snd_test_alert" to "🔔 Test alert sound",
        "w_today" to "Today: {0} SMS", "w_last" to "Last: {0}", "w_online" to "● Online", "w_offline" to "○ Offline", "w_stopped" to "■ Receiving stopped", "w_queue" to "{0} queued",
        "consent_title" to "Consent and permissions",
        "consent_h_read" to "What is read",
        "consent_p_read" to "Only messages that arrive on this phone from allowed bank senders (the shop manager's list). Personal messages, one-time codes of other apps and unlisted senders are neither stored nor sent. If you turn on \"Bank app notifications\", notifications of only the apps whose package names you enter (and whose sender the manager has allowed) are read like SMS.",
        "consent_h_sent" to "What is sent to the server",
        "consent_p_sent" to "The text of allowed-sender messages, sender name, receive time, queue size, last error and app version are sent to your shop's server so payments can be matched to orders. If you use \"Find bank senders\", service sender names and their message counts (without text) are also sent as suggestions. The shop manager can revoke this device's access at any time. Also the SIM slot that received the message (SIM 1 or 2) and the SIM display names, if you grant the phone permission. The SIM phone number is never read.",
        "consent_h_local" to "What stays on this phone",
        "consent_p_local" to "The send queue is kept in the app's own storage and sent messages are deleted after 30 days. The connection token is encrypted with the Android Keystore.",
        "consent_h_perm" to "Permissions needed",
        "consent_p_perm" to "Receive SMS and Read SMS (to capture and recover bank messages), Notifications (alerts), and background/persistent service (so the phone does not kill the app). Each permission is requested separately with an explanation and can be revoked in the phone's settings. \"Phone state\" permission (optional, only to tell SIM 1/2) and notification access (optional, only if you turn on bank app notifications).",
        "consent_footer" to "By choosing \"Accept\" you agree that the app works as described above. \"Decline\" closes the app and no messages are captured.",
        "consent_accept" to "Accept", "consent_decline" to "Decline",
        "ch_main" to "King Wallet SMS alerts", "ch_fg" to "King Wallet SMS (active)", "fg_text" to "Bank SMS capture and sending is active",
        "n_sms" to "{0} new bank SMS received", "n_lost" to "Lost connection to the server; messages stay queued", "n_restored" to "Connection to the server restored",
        "n_queue" to "Send queue is full: {0} messages (threshold {1})", "n_service_stopped" to "The persistent service stopped; open the app",
        "n_review" to "A message needs manual review", "n_revoked" to "This device's access was revoked; pair again",
        "err_offline" to "Internet/server unreachable",
        "help_title" to "Help",
        "support_title" to "🛟 Support & contact", "support_admin" to "👤 Support / contact the admin", "support_shop" to "🤖 Config sales bot", "support_channel" to "📢 Announcements channel", "support_bot2" to "🎁 Config sales bot for everyone", "support_trial" to "🚀 Free 3-day trial",
        "help_h1" to "1) Install and pair", "help_p1" to "Install the app directly (APK). Get a pairing code or QR from the shop manager; enter the server URL and the code (or scan the QR) and tap Pair. The status should become \"🟢 Paired\".",
        "help_h2" to "2) Permissions", "help_p2" to "Tap \"Request SMS and notification permissions\" and grant all three. Without SMS permission automatic capture does not work.",
        "help_h3" to "3) Battery and persistent mode", "help_p3" to "Some phones (Xiaomi, Huawei, Samsung…) close background apps: exclude the app from battery optimization, enable Autostart and turn on \"Persistent mode\". Without it, periodic sync runs only every 15 minutes.",
        "help_h4" to "4) Start and stop receiving", "help_p4" to "\"Stop receiving\" stops storing new messages (for example while swapping SIM cards). Messages already in the queue are still sent.",
        "help_h5" to "5) What the statuses mean", "help_p5" to "Sent means the server recorded the message; \"Confirmed\" means the server matched the payment to an order. \"Needs review\" is checked by the manager in the dashboard or Telegram bot. \"Rejected\" means the sender or format was not allowed.",
        "help_h6" to "6) Report", "help_p6" to "The Report page shows message counts and the confirmed amount for this shop for today, yesterday, 7 and 30 days.",
        "help_h7" to "7) Troubleshooting", "help_p7" to "• \"Not paired\": get a new code (each code works once).\n• \"Access revoked\": the manager revoked the device; pair again.\n• No messages: check SMS permission, the \"Start receiving\" button and that the sender is allowed.\n• Queue keeps growing: check the internet and tap \"Sync now\".\n• Missed messages: \"Recover the last 7 days\".",
        "back" to "Back",
    )

    private fun fmt(raw: String, a: Array<out Any?>): String {
        var r = raw
        a.forEachIndexed { i, v -> r = r.replace("{$i}", v.toString()) }
        return r
    }

    /** lang: "fa" | "en" (هر مقدار دیگر → فارسی). */
    fun t(lang: String, key: String, vararg a: Any?): String {
        val raw = (if (lang == "en") EN else FA)[key] ?: FA[key] ?: key
        return if (a.isEmpty()) raw else fmt(raw, a)
    }

    fun isRtl(lang: String) = lang != "en"

    fun toFaDigits(s: String): String = buildString { for (ch in s) append(if (ch in '0'..'9') '۰' + (ch - '0') else ch) }

    /** عدد با جداکننده‌ی هزارگان؛ در فارسی با رقم فارسی. */
    fun num(lang: String, n: Long): String {
        val s = EdgeLogic.thousands(n)
        return if (lang == "en") s else toFaDigits(s.replace(",", "٬"))
    }

    /** هش متن رضایت‌نامه (هر دو زبان) برای قفل نسخه. */
    fun consentHash(): String {
        val md = java.security.MessageDigest.getInstance("SHA-256")
        for ((lang, m) in listOf("fa" to FA, "en" to EN))
            for (k in m.keys.filter { it.startsWith("consent_") }.sorted()) md.update("$lang:$k=${m[k]}\n".toByteArray(Charsets.UTF_8))
        return md.digest().joinToString("") { "%02x".format(it) }.take(16)
    }
}
