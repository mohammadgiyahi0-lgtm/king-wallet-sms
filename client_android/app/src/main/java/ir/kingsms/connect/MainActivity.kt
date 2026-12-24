package ir.kingsms.connect

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.widget.*
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.time.Instant
import java.util.*

/** صفحه‌ی اصلی: فارسی/انگلیسی (راست‌چین/چپ‌چین)، تم روشن/تاریک/سیستم، شروع/توقف دریافت، گزارش و راهنما. */
class MainActivity : AppCompatActivity() {
    // اسکن QR جفت‌سازی (kingsms://pair?server=…&code=…) که داشبورد نشان می‌دهد
    private val scanLauncher = registerForActivityResult(com.journeyapps.barcodescanner.ScanContract()) { r ->
        val txt = r.contents ?: return@registerForActivityResult
        val link = ActivationLogic.parsePairUri(txt)
        if (link != null) offerPair(link) else toast(s("scan_bad"))
    }
    private lateinit var ui: Ui
    private lateinit var status: TextView
    private lateinit var recent: TextView
    private lateinit var sender: Spinner
    private lateinit var updateBox: LinearLayout
    private lateinit var receiveBtn: Button

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        if (!Prefs.consented(this)) { // اول رضایت‌نامه
            startActivity(Intent(this, ConsentActivity::class.java)); finish(); return
        }
        title = s("app_name")
        ui = Ui(this)
        supportActionBar?.hide()
        window.statusBarColor = 0xFF05060F.toInt()
        val (sv, root) = ui.page()
        val tabs = List(7) { LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; root.addView(this) } }
        val (home, receipts, more, connect, banks) = tabs
        mismatchPage = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; tabs[5].addView(this) }
        formatsPage(tabs[6])
        dash = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; home.addView(this) }
        stats = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; receipts.addView(this) }
        subscription = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; home.addView(this) }
        today = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; home.addView(this) }
        week = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; receipts.addView(this) }
        ui.card(home).also { card ->
            card.addView(ui.tv(l("تست اتصال", "Connection test"), true))
            card.addView(ui.tv(l("ارتباط با سرور را بررسی می‌کند؛ واریزی ثبت نمی‌شود.", "Checks the server link; records no deposit.")))
            card.addView(ui.btn(l("شروع تست", "Run test")) { healthTest() })
        }
        Neon.searchCard(this, ui, receipts)
        if (!Hook.isHook(Prefs.server(this))) reviewCard(ui.card(receipts))
        bankList = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; banks.addView(this) }
        menu = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; more.addView(this) }
        access = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; connect.addView(this) }
        setContentView(withBottomNav(sv, tabs, state?.getInt("tab") ?: 0))
        var box = ui.card(home)

        status = ui.boxed(ui.tv(""))
        box.addView(ui.tv(s("status"), true)); box.addView(status)
        updateBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }; box.addView(updateBox)
        box.addView(ui.btn(s("sync_now")) { SyncWorker.kick(this); toast(s("sync_queued")) })
        box = ui.card(more)
        val nav = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; layoutParams = ui.lp(0, 0) }
        for ((label, cls) in listOf(s("report_btn") to ReportActivity::class.java, s("help_btn") to HelpActivity::class.java)) {
            nav.addView(ui.btn(label) { startActivity(Intent(this, cls)) }.apply {
                layoutParams = LinearLayout.LayoutParams(0, android.view.ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { setMargins(ui.dp(3), ui.dp(10), ui.dp(3), ui.dp(10)) }
            })
        }
        box.addView(nav)

        // --- شروع/توقف دریافت
        box = ui.card(home)
        box.addView(ui.tv(s("receive_title"), true))
        receiveBtn = ui.btn("") { toggleReceiving() }; box.addView(receiveBtn)
        box.addView(ui.tv(s("receive_note")))

        // --- جفت‌سازی
        box = ui.card(connect)
        box.addView(ui.tv(l("اتصال با لینک ربات", "Connect with the bot link"), true))
        val link = ui.et(l("لینک ربات را اینجا بچسبانید", "Paste the bot link")).apply { inputType = InputType.TYPE_TEXT_VARIATION_URI }
        box.addView(link)
        box.addView(ui.btn(l("اتصال", "Connect")) { connectHook(link.text.toString()) })
        box = ui.card(connect)
        box.addView(ui.tv(s("perm_title"), true))
        box.addView(ui.tv(s("perm_note")))
        box.addView(ui.btn(s("perm_btn")) {
            AlertDialog.Builder(this).setTitle(s("perm_why_title")).setMessage(s("perm_why_body"))
                .setPositiveButton(s("perm_continue")) { _, _ ->
                    ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS, Manifest.permission.POST_NOTIFICATIONS), 1)
                }.setNegativeButton(s("cancel"), null).show()
        })
        box.addView(ui.btn(s("battery_btn")) { startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) })

        // --- صدای پرداخت و حالت نمایش مخفی
        box = ui.card(more)
        box.addView(ui.tv(s("snd_title"), true))
        box.addView(CheckBox(this).apply {
            layoutParams = ui.lp(8, 8); text = s("snd_cb"); isChecked = Prefs.sound(this@MainActivity)
            setOnCheckedChangeListener { _, v -> Prefs.setSound(this@MainActivity, v) }
        })
        box.addView(CheckBox(this).apply {
            layoutParams = ui.lp(8, 8); text = s("hide_cb"); isChecked = Prefs.hideAmounts(this@MainActivity)
            setOnCheckedChangeListener { _, v -> Prefs.setHideAmounts(this@MainActivity, v) }
        })
        val bigEt = ui.et(s("snd_big_hint")).apply { setText(Prefs.bigAmount(this@MainActivity).toString()) }
        box.addView(bigEt)
        box.addView(ui.btn(s("snd_big_save")) { Prefs.setBigAmount(this, SoundLogic.parseBig(bigEt.text.toString())); toast(s("snd_saved")) })
        box.addView(ui.btn(s("snd_test_pay")) { Notifier.testSound(this, SoundLogic.Kind.PAY) })
        box.addView(ui.btn(s("snd_test_big")) { Notifier.testSound(this, SoundLogic.Kind.BIG) })
        box.addView(ui.btn(s("snd_test_alert")) { Notifier.testSound(this, SoundLogic.Kind.ALERT) })

        // --- اختیاری: تشخیص سیم‌کارت (دو سیم‌کارت) و اعلان برنامه‌ی بانک
        box.addView(ui.btn(s("sim_btn")) {
            AlertDialog.Builder(this).setTitle(s("sim_why_title")).setMessage(s("sim_why_body"))
                .setPositiveButton(s("perm_continue")) { _, _ -> ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.READ_PHONE_STATE), 2) }
                .setNegativeButton(s("cancel"), null).show()
        })
        box = ui.card(connect)
        box.addView(ui.tv(s("notif_title"), true))
        box.addView(ui.tv(s("notif_note")))
        val pk = ui.et(s("notif_pkgs_hint")).apply { setText(Prefs.notifPackages(this@MainActivity).joinToString(",")) }
        box.addView(pk)
        box.addView(ui.btn(s("notif_save")) {
            val n = NotifLogic.parsePackages(pk.text.toString()); Prefs.setNotifPackages(this, n); toast(s("notif_saved", n.size))
        })
        val notifOn = androidx.core.app.NotificationManagerCompat.getEnabledListenerPackages(this).contains(packageName)
        box.addView(ui.btn(s(if (notifOn) "notif_on" else "notif_off")) { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) })

        // --- تنظیمات برنامه: زبان، تم، اعلان‌ها، حالت پایدار، آستانه‌ی صف
        box = ui.card(more)
        box.addView(ui.tv(s("settings_title"), true))
        box.addView(ui.btn(s("lang_row", s("lang_name"))) {
            AlertDialog.Builder(this).setTitle(s("lang_pick"))
                .setSingleChoiceItems(arrayOf("فارسی", "English"), if (Prefs.lang(this) == "en") 1 else 0) { d, which ->
                    Prefs.setLang(this, if (which == 1) "en" else "fa"); d.dismiss(); recreate()
                }.show()
        })
        val themeKeys = listOf("system", "light", "dark")
        box.addView(ui.btn(s("theme_row", s("theme_" + Prefs.theme(this)))) {
            AlertDialog.Builder(this).setTitle(s("theme_pick"))
                .setSingleChoiceItems(themeKeys.map { s("theme_$it") }.toTypedArray(), themeKeys.indexOf(Prefs.theme(this))) { d, which ->
                    Prefs.setTheme(this, themeKeys[which]); d.dismiss(); KingApp.applyTheme(themeKeys[which]); recreate()
                }.show()
        })
        box.addView(CheckBox(this).apply {
            layoutParams = ui.lp(8, 8); text = s("notify_cb"); isChecked = Prefs.notify(this@MainActivity)
            setOnCheckedChangeListener { _, v -> Prefs.setNotify(this@MainActivity, v) }
        })
        box.addView(CheckBox(this).apply {
            layoutParams = ui.lp(8, 8); text = s("keepalive_cb"); isChecked = Prefs.keepAlive(this@MainActivity)
            setOnCheckedChangeListener { _, v ->
                Prefs.setKeepAlive(this@MainActivity, v)
                if (v) KeepAliveService.start(this@MainActivity) else KeepAliveService.stop(this@MainActivity)
            }
        })
        val thr = ui.et(s("threshold_hint", EdgeLogic.MAX_QUEUE_THRESHOLD)).apply {
            inputType = InputType.TYPE_CLASS_NUMBER; setText(Prefs.queueThreshold(this@MainActivity).toString())
        }
        box.addView(thr)
        box.addView(ui.btn(s("threshold_save")) {
            val v = EdgeLogic.parseThreshold(thr.text.toString())
            if (v == null) toast(s("threshold_bad", EdgeLogic.MAX_QUEUE_THRESHOLD))
            else { Prefs.setQueueThreshold(this, v); Prefs.setQueueAlerted(this, false); toast(s("threshold_ok")) }
        })

        // --- بازیابی و کشف فرستنده
        box.addView(ui.btn(s("backfill_btn")) {
            val labels = BackfillLogic.DAYS.map { s("days_n", it) }.toTypedArray()
            AlertDialog.Builder(this).setTitle(s("backfill_pick")).setItems(labels) { _, i ->
                val days = BackfillLogic.DAYS[i]
                Thread {
                    val n = Backfill.run(this, BackfillLogic.since(System.currentTimeMillis(), days))
                    runOnUiThread { toast(if (n > 0) s("backfill_ok", n) else s("backfill_none")); if (n > 0) SyncWorker.kick(this); refresh() }
                }.start()
            }.show()
        })
        box.addView(ui.btn(s("discover_btn")) {
            AlertDialog.Builder(this).setTitle(s("discover_title")).setMessage(s("discover_msg"))
                .setPositiveButton(s("perm_continue")) { _, _ ->
                    Thread {
                        val found = Backfill.discover(this)
                        val token = Prefs.token(this)
                        val res = if (found.isEmpty() || token == null) -1 else Api.call(Prefs.server(this), "/senders/suggest", token, JSONObject().put("items",
                            JSONArray().also { a -> found.forEach { (sn, n) -> a.put(JSONObject().put("sender", sn).put("count", n)) } })).first
                        runOnUiThread { toast(if (found.isEmpty() || token == null) s("discover_none") else if (res == 200) s("discover_ok", found.size) else s("discover_fail")) }
                    }.start()
                }.setNegativeButton(s("cancel"), null).show()
        })

        // --- ورود دستی
        box = ui.card(receipts)
        box.addView(ui.tv(s("manual_title"), true))
        sender = Spinner(this).apply { layoutParams = ui.lp(6, 6) }; box.addView(sender)
        val body = ui.et(s("manual_body_hint"), multi = true); box.addView(body)
        box.addView(ui.btn(s("manual_btn")) {
            val sd = sender.selectedItem?.toString().orEmpty(); val b = body.text.toString().trim()
            if (sd.isEmpty() || b.isEmpty()) return@btn toast(s("manual_need"))
            AlertDialog.Builder(this).setTitle(s("preview")).setMessage(s("manual_preview", sd, b.take(300)))
                .setPositiveButton(s("send")) { _, _ -> Db.get(this).enqueue(sd, b, Instant.now().toString(), "manual"); body.setText(""); SyncWorker.kick(this); refresh() }
                .setNegativeButton(s("cancel"), null).show()
        })

        recent = ui.tv("")
        box.addView(CheckBox(this).apply {
            text = l("سکوت شبانه (۲۳ تا ۷)", "Quiet hours (23 to 7)"); isChecked = Prefs.sp(this@MainActivity).getBoolean("quiet", false)
            setOnCheckedChangeListener { _, v -> Prefs.sp(this@MainActivity).edit().putBoolean("quiet", v).apply() }
        })
        SyncWorker.schedule(this)
        if (Prefs.keepAlive(this) && Prefs.token(this) != null) KeepAliveService.start(this)
    }

    private var tab = 0
    private var filter = 0
    private var newSender: EditText? = null
    private var go: (Int) -> Unit = {}
    private lateinit var dash: LinearLayout
    private lateinit var stats: LinearLayout
    private lateinit var bankList: LinearLayout
    private lateinit var menu: LinearLayout
    private lateinit var access: LinearLayout

    private fun l(fa: String, en: String) = if (Strings.isRtl(Prefs.lang(this))) fa else en

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { if (tab != 0) go(0) else super.onBackPressed() }

    private fun screens() {
        val lang = Prefs.lang(this)
        val paired = Prefs.token(this) != null && !Prefs.revoked(this)
        val sms = checkSelfPermission(Manifest.permission.RECEIVE_SMS) == android.content.pm.PackageManager.PERMISSION_GRANTED
        val queue = Strings.num(lang, Db.get(this).pending().toLong())
        val senders = Prefs.senders(this).sorted()
        val count = Strings.num(lang, senders.size.toLong())
        val report = { startActivity(Intent(this, ReportActivity::class.java)) }
        val ask = { ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS, Manifest.permission.POST_NOTIFICATIONS), 1) }

        dash.removeAllViews()
        if (!sms) ui.hero(dash, l("دسترسی پیامک غیرفعال است", "SMS access is off"), l("بدون این اجازه پیامک بانکی تازه دریافت نمی‌شود.", "New bank SMS will not be received."), ui.red)
        else if (!paired) ui.hero(dash, l("گوشی متصل نیست", "Not connected"), l("کد اتصال ربات را وارد کنید.", "Enter the bot connection code."), ui.red)
        else ui.hero(dash, l("آماده‌ی دریافت", "Ready"), Prefs.bot(this), ui.green)
        Neon.todayCard(this, ui, dash)
        Extras.card(this, ui, dash)
        if (!sms || !paired) ui.card(dash).also { card ->
            card.addView(ui.tv(l("اقدامات موردنیاز", "Actions needed"), true))
            if (!sms) ui.row(card, l("مجوز دریافت پیامک", "SMS permission"), s("perm_why_title"), l("اجازه بده", "Allow"), ask)
            if (!paired) ui.row(card, s("pairing"), l("اتصال به ربات", "Connect to the bot")) { go(3) }
        }
        ui.stats(dash, l("صف ارسال", "Queue") to queue, l("شماره‌های بانک", "Bank senders") to count)
        ui.card(dash).also { card ->
            card.addView(ui.tv(l("سلامت ارسال", "Delivery health"), true))
            ui.row(card, l("ارتباط ربات", "Bot link"), Prefs.lastError(this).ifEmpty { if (paired) l("برقرار", "Connected") else l("قطع", "Offline") })
            ui.row(card, l("شماره‌های بانک", "Bank senders"), count) { go(4) }
            ui.row(card, l("رویدادهای گوشی", "Phone events"), l("گزارش کامل", "Full report"), f = report)
        }

        val battery = (getSystemService(POWER_SERVICE) as android.os.PowerManager).isIgnoringBatteryOptimizations(packageName)
        val ready = listOf(sms, paired, battery, Prefs.receiving(this)).count { it }
        ui.card(dash).also { card ->
            ui.row(card, l("آماده‌سازی گوشی", "Phone setup"), l("${Strings.num(lang, ready.toLong())} از ۴ مورد انجام شده", "$ready of 4 done")) { go(3) }
        }
        ui.card(dash).also { card ->
            card.addView(ui.tv(l("آخرین پیامک‌های گوشی", "Latest phone messages"), true))
            val last = Db.get(this).recent(5)
            if (last.isEmpty()) ui.row(card, l("هنوز موردی نیست", "Nothing yet"), "—")
            else last.forEach { val p = it.split(" · "); ui.row(card, p[1], p[0], p.last().substringBefore('/')) }
        }

        ui.card(dash).also { card ->
            card.addView(ui.tv(l("رویدادهای ارتباط", "Connection events"), true))
            val log = Prefs.sp(this).getString("events", "").orEmpty().split("\n").filter { it.isNotEmpty() }
            if (log.isEmpty()) ui.row(card, l("هنوز رویدادی نیست", "No events yet"), "—")
            else log.forEach { ui.row(card, it.substringAfter(" · "), it.substringBefore(" · ")) }
        }

        access.removeAllViews()
        ui.hero(access, l("امنیت و دسترسی‌ها", "Security and permissions"), l("وضعیت دسترسی‌های این گوشی", "What this phone allows"), ui.primary)
        ui.card(access).also { card ->
            fun state(on: Boolean) = if (on) l("فعال", "On") else l("غیرفعال", "Off")
            ui.row(card, l("دریافت پیامک", "Receive SMS"), l("برای ارسال پیامک بانکی", "Needed to forward bank SMS"), state(sms))
            ui.row(card, l("اتصال به ربات", "Bot connection"), l("کد اتصال روی گوشی", "Connection code on this phone"), state(paired))
            ui.row(card, l("کار در پس‌زمینه", "Background work"), l("بدون محدودیت باتری", "No battery restriction"), state(battery))
        }

        stats.removeAllViews()
        ui.stats(stats, l("در صف", "Queued") to queue, l("فرستنده‌ها", "Senders") to count)
        ui.chips(stats, listOf(l("همه", "All"), l("ارسال‌شده", "Sent"), l("در صف", "Queued"), l("ردشده", "Rejected")), filter) { filter = it; refresh() }
        val key = listOf("", "sent", "pending", "rejected")[filter]
        val items = Db.get(this).recent(50).filter { key.isEmpty() || it.substringAfterLast(" · ").startsWith("$key/") }
        ui.card(stats).also { card ->
            if (items.isEmpty()) ui.row(card, l("موردی نیست", "Nothing here"), l("پیامکی با این وضعیت ثبت نشده است.", "No SMS with this status."))
            else items.forEach { val p = it.split(" · "); ui.row(card, p[1], p[0], p.last().substringBefore('/')) }
        }

        bankList.removeAllViews()
        ui.hero(bankList, l("شماره‌های بانک", "Bank senders"), l("فقط پیامک این فرستنده‌ها ارسال می‌شود. فرستنده‌ی تازه را در ربات اضافه کنید.", "Only these senders are forwarded. Add new ones in the bot."), ui.primary)
        ui.card(bankList).also { card ->
            if (senders.isEmpty()) ui.row(card, l("هنوز شماره‌ای ندارید", "No senders yet"), "/addsender")
            else senders.forEach { ui.row(card, it, l("فعال", "Active")) }
        }

        ui.card(bankList).also { card ->
            card.addView(ui.tv(l("افزودن شمارهٔ بانک", "Add a bank sender"), true))
            val old = newSender?.text?.toString().orEmpty()
            val input = ui.et(l("شماره یا شناسهٔ پیامک", "Number or sender ID")).apply { setText(old) }
            newSender = input; card.addView(input)
            card.addView(ui.tv(l("در اتصال با لینک، همین‌جا ذخیره می‌شود.", "With a bot link it is saved on this phone.")))
            card.addView(ui.btn(l("افزودن", "Add")) { suggest(input.text.toString().trim()) })
        }

        ui.card(bankList).also { card ->
            card.addView(ui.tv(l("شماره را از کجا پیدا کنم؟", "Where do I find the number?"), true))
            ui.row(card, l("۱. برنامهٔ پیامک را باز کنید", "1. Open your SMS app"), l("یک پیامک واریز بانک را پیدا کنید", "Find a bank deposit message"))
            ui.row(card, l("۲. فرستنده را ببینید", "2. Check the sender"), l("نام یا شمارهٔ بالای گفتگو", "The name or number at the top"))
            ui.row(card, l("۳. همان را بالا بنویسید", "3. Type it above"), l("بی‌کم‌وکاست", "Exactly as shown"))
        }

        ui.card(bankList).also { card ->
            card.addView(ui.tv(l("قالب‌های بانک", "Bank formats"), true))
            card.addView(ui.tv(l("خواندن متن پیامک در سرور انجام می‌شود. اگر پیامک بانکی خوانده نشد، متن آن را بدون اطلاعات حساس برای پشتیبانی بفرستید.", "The server parses messages. If one is not read, send its text to support without sensitive details.")))
        }

        menu.removeAllViews()
        ui.hero(menu, Prefs.bot(this).ifEmpty { "کینگ ولت پیامک" }, l("اتصال این گوشی و تنظیمات آن", "This phone's connection and settings"), ui.primary)
        ui.card(menu).also { card ->
            val on = Prefs.sp(this).getBoolean("lock", false)
            ui.row(card, l("قفل با اثر انگشت", "Fingerprint lock"), if (on) l("روشن", "On") else l("خاموش", "Off")) {
                val able = androidx.biometric.BiometricManager.from(this).canAuthenticate(androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK or androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL) == androidx.biometric.BiometricManager.BIOMETRIC_SUCCESS
                if (!on && !able) toast(l("اول برای گوشی قفل صفحه بگذارید", "Set a screen lock first"))
                else { LockActivity.unlocked = true; Prefs.sp(this).edit().putBoolean("lock", !on).apply(); recreate() }
            }
            ui.row(card, l("امنیت و اتصال", "Security and connection"), l("کد اتصال و دسترسی‌ها", "Code and permissions")) { go(3) }
            ui.row(card, l("شماره‌های بانک", "Bank senders"), count) { go(4) }
            ui.row(card, l("گزارش پشتیبانی", "Support report"), l("بدون متن پیامک‌ها", "Without SMS text"), f = report)
            ui.row(card, l("اعلان‌ها، ظاهر و زبان", "Notifications, theme and language"), l("در پایین همین صفحه", "Further down this page"))
            ui.row(card, l("کانال اخبار و آموزش", "News channel"), "@kingvppnn") { open("https://t.me/kingvppnn") }
            ui.row(card, l("ربات فروش", "Sales bot"), "@Kingvppnbot") { open("https://t.me/Kingvppnbot") }
            ui.row(card, l("پشتیبانی", "Support"), "@Kingadminvpnn") { open("https://t.me/Kingadminvpnn") }
            ui.row(card, l("قالب‌های بانک", "Bank formats"), l("آموزش خواندن پیامک", "How SMS reading works")) { go(6) }
            ui.row(card, l("راهنما", "Help"), l("آموزش و پشتیبانی", "Guides and support")) { startActivity(Intent(this, HelpActivity::class.java)) }
        }
    }

    override fun onSaveInstanceState(out: Bundle) { super.onSaveInstanceState(out); out.putInt("tab", tab) }

    /** منوی پایین: خانه، اتصال، گزارش، بیشتر */
    private fun withBottomNav(content: android.view.View, tabs: List<LinearLayout>, first: Int): LinearLayout {
        val fa = Strings.isRtl(Prefs.lang(this))
        val bar = LinearLayout(this).apply {
            setBackgroundColor(ui.surface); setPadding(ui.dp(6), ui.dp(6), ui.dp(6), ui.dp(6))
        }
        val items = mutableListOf<TextView>()
        fun show(i: Int) {
            tab = i
            tabs.forEachIndexed { n, v -> v.visibility = if (n == i) android.view.View.VISIBLE else android.view.View.GONE }
            items.forEachIndexed { n, v -> v.background = if (n == (when (i) { 3, 6 -> 2; 4 -> 0; 5 -> 1; else -> i })) ui.round((ui.primary and 0x00FFFFFF) or 0x22000000) else null }
            content.scrollTo(0, 0)
        }
        fun item(label: String, f: () -> Unit) = TextView(this).apply {
            text = label; gravity = android.view.Gravity.CENTER; textSize = 13f; setTextColor(ui.primary); setShadowLayer(18f, 0f, 0f, Neon.CYAN)
            setPadding(0, ui.dp(8), 0, ui.dp(8)); setOnClickListener { f() }
            bar.addView(this, LinearLayout.LayoutParams(0, -2, 1f))
        }
        items.add(item(if (fa) "⌂\nخانه" else "⌂\nHome") { show(0) })
        items.add(item(if (fa) "≣\nرسیدها" else "≣\nReceipts") { show(1) })
        item(if (fa) "▤\nگزارش" else "▤\nReport") { startActivity(Intent(this, ReportActivity::class.java)) }
        items.add(item(if (fa) "⋯\nبیشتر" else "⋯\nMore") { show(2) })
        go = { show(it) }
        show(first)
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; fitsSystemWindows = true; setBackgroundColor(ui.bg)
            layoutDirection = if (fa) android.view.View.LAYOUT_DIRECTION_RTL else android.view.View.LAYOUT_DIRECTION_LTR
            addView(content, LinearLayout.LayoutParams(-1, 0, 1f)); addView(bar)
        }
    }

    override fun onResume() {
        super.onResume(); if (::status.isInitialized) { refresh(); loadStats() }
        val d = intent?.data // لینک فعال‌سازی که از دوربین/مرورگر باز شده (kingsms://pair?…)
        if (d != null && d.scheme == "kingsms") { intent.data = null; ActivationLogic.parsePairUri(d.toString())?.let { offerPair(it) } ?: toast(s("scan_bad")) }
    }

    /** هرگز بدون تأیید کاربر سرور را عوض نمی‌کند (QR بد می‌توانست پیامک‌های بانکی را به سرور مهاجم بفرستد). */
    private fun offerPair(link: ActivationLogic.PairLink) {
        if (link.server.isEmpty() || link.server == Prefs.server(this).trimEnd('/')) return pair(Prefs.server(this), link.code, Prefs.deviceName(this))
        AlertDialog.Builder(this).setMessage(s("pair_confirm", ActivationLogic.hostOf(link.server)))
            .setPositiveButton(android.R.string.ok) { _, _ -> pair(link.server, link.code, Prefs.deviceName(this)) }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    private fun toggleReceiving() {
        val on = !Prefs.receiving(this)
        if (on && !ActivationLogic.canReceive(Prefs.token(this) != null, Prefs.revoked(this))) return toast(s("locked_need_activation")) // قفل: بدون کد فعال‌سازی ربات دریافت شروع نمی‌شود
        Prefs.setReceiving(this, on)
        toast(s(if (on) "receive_started_toast" else "receive_stopped_toast")); refresh()
    }

    private fun pair(server: String, code: String, name: String) {
        if (server.isBlank() || code.isBlank()) return toast(s("pair_need"))
        Prefs.setServer(this, server); Prefs.setDeviceName(this, name)
        Thread {
            val (c, j) = Api.call(Prefs.server(this), "/pair", null, JSONObject()
                .put("code", code.trim().uppercase()).put("name", name).put("platform", "android")
                .put("app_version", BuildConfig.VERSION_NAME).put("os_version", "Android ${android.os.Build.VERSION.RELEASE}"))
            runOnUiThread {
                if (c == 200 && j != null) {
                    Prefs.setToken(this, j.getString("token"))
                    j.optJSONArray("allowed_senders")?.let { a -> Prefs.setSenders(this, (0 until a.length()).map { a.getString(it) }) }
                    val bot = ActivationLogic.parseBot(Json.toMap(j))?.let { ActivationLogic.label(it) }.orEmpty()
                    Prefs.setBot(this, bot)
                    toast(if (bot.isNotEmpty()) s("pair_ok_bot", bot) else s("pair_ok")); SyncWorker.kick(this)
                } else toast(s("pair_fail", if (c == -1) s("pair_conn") else s(ActivationLogic.errorKey(j?.optString("error")))))
                refresh()
            }
        }.start()
    }

    private fun refresh() {
        val ls = Prefs.lastSync(this)
        status.text = buildString {
            append(if (Prefs.token(this@MainActivity) == null) s("st_unpaired") else if (Prefs.revoked(this@MainActivity)) s("st_revoked") else s("st_paired"))
            Prefs.bot(this@MainActivity).takeIf { it.isNotEmpty() && Prefs.token(this@MainActivity) != null }?.let { append("\n" + s("st_bot", it)) }
            append("\n" + s(if (Prefs.receiving(this@MainActivity)) "st_receiving_on" else "st_receiving_off"))
            append("\n" + s("st_queue", Strings.num(Prefs.lang(this@MainActivity), Db.get(this@MainActivity).pending().toLong())))
            append("\n" + s("st_last_sync", if (ls == 0L) "—" else Fa.stamp(ls)))
            if (Prefs.token(this@MainActivity) != null && !Prefs.revoked(this@MainActivity)) { // نگهبان سلامت
                val hi = HealthLogic.issues(HealthProbe.snapshot(this@MainActivity))
                val txt = hi.joinToString("، ") { s(it.key) }
                append("\n" + when (HealthLogic.level(hi)) { HealthLogic.Level.OK -> s("st_health_ok"); HealthLogic.Level.WARN -> s("st_health_warn", txt); HealthLogic.Level.BAD -> s("st_health_bad", txt) })
            }
            if (Prefs.updateRequired(this@MainActivity)) append("\n" + s("st_old_version"))
            Prefs.lastError(this@MainActivity).takeIf { it.isNotEmpty() }?.let { append("\n⚠ $it") }
        }
        receiveBtn.text = s(if (Prefs.receiving(this)) "receive_stop" else "receive_start")

        screens()
        updateBox.removeAllViews() // اطلاع از نسخه‌ی جدید؛ فقط لینک https
        val link = EdgeLogic.safeHttpsUrl(Prefs.updateUrl(this))
        if (Prefs.updateAvailable(this)) {
            updateBox.addView(ui.boxed(ui.tv("⬆ " + s("update_banner", Prefs.latestVersion(this)))).apply { layoutParams = ui.lp(8, 4) })
            if (link != null) updateBox.addView(ui.btn(s("update_btn")) { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(link))) })
        }

        val list = Prefs.senders(this).sorted()
        sender.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, list)
        recent.text = Db.get(this).recent().joinToString("\n").ifEmpty { "—" }
    }

    /** رسیدهای نیازمند بررسی؛ کد مدیریت ذخیره نمی‌شود */
    private fun reviewCard(card: LinearLayout) {
        card.addView(ui.tv(l("تأیید و رد رسید", "Review receipts"), true))
        val code = ui.et(l("کد مدیریت", "Management code")).apply { inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD }
        val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        fun call(path: String, body: JSONObject, done: (JSONObject) -> Unit) {
            val token = Prefs.token(this) ?: return toast(s("rep_not_paired"))
            body.put("manage_code", code.text.toString())
            Thread {
                val (c, j) = Api.call(Prefs.server(this), path, token, body)
                runOnUiThread {
                    if (c == 200 && j != null) done(j)
                    else toast(l("انجام نشد", "Failed") + " ($c ${j?.optString("error").orEmpty()})")
                }
            }.start()
        }
        fun load() {
            list.removeAllViews()
            call("/receipts", JSONObject()) { j ->
                list.removeAllViews()
                val items = j.getJSONArray("receipts"); val orders = j.getJSONArray("orders")
                val pending = (0 until orders.length()).map { orders.getJSONObject(it) }
                ui.stats(list, l("خودکار (۷ روز)", "Automatic (7 days)") to Strings.num(Prefs.lang(this), j.optLong("auto")))
                val bad = j.optJSONArray("mismatches") ?: JSONArray()
                ui.row(list, l("مغایرت‌ها", "Mismatches"), l("واریز تطبیق‌نشده و پیامک خوانده‌نشده", "Unmatched deposits and unread SMS"), Strings.num(Prefs.lang(this), bad.length().toLong())) {
                    mismatchPage.removeAllViews()
                    ui.hero(mismatchPage, l("مغایرت‌ها", "Mismatches"), l("موارد ۷ روز اخیر", "Last 7 days"), ui.red)
                    val card = ui.card(mismatchPage)
                    if (bad.length() == 0) ui.row(card, l("مغایرتی نیست", "None"), "")
                    for (n in 0 until bad.length()) {
                        val x = bad.getJSONObject(n)
                        val amount = if (x.isNull("parsed_amount")) "—" else x.getLong("parsed_amount").toString()
                        ui.row(card, "$amount · ${x.getString("sender")}", Fa.iso(x.getString("received_at")), x.optString("match_result"))
                    }
                    go(5)
                }
                if (items.length() == 0) ui.row(list, l("موردی برای بررسی نیست", "Nothing to review"), "")
                for (i in 0 until items.length()) {
                    val r = items.getJSONObject(i)
                    val amount = if (r.isNull("parsed_amount")) "—" else r.getLong("parsed_amount").toString()
                    val title = "$amount · ${r.getString("sender")}"
                    fun ask(msg: String, action: String, order: String?) {
                        AlertDialog.Builder(this).setTitle(title).setMessage(msg)
                            .setPositiveButton(android.R.string.ok) { _, _ ->
                                call("/receipts/decide", JSONObject().put("sms", r.getString("id")).put("action", action).put("order", order)) { load() }
                            }.setNegativeButton(android.R.string.cancel, null).show()
                    }
                    ui.row(list, title, Fa.iso(r.getString("received_at"))) {
                        val labels = pending.map { l("تأیید سفارش ", "Confirm order ") + it.getString("short_id") + " · " + it.getLong("amount") } + l("رد رسید", "Reject")
                        AlertDialog.Builder(this).setTitle(title).setItems(labels.toTypedArray()) { _, k ->
                            if (k < pending.size) ask(labels[k], "confirm", pending[k].getString("id")) else ask(labels[k], "reject", null)
                        }.show()
                    }
                }
            }
        }
        card.addView(code); card.addView(ui.btn(l("نمایش رسیدها", "Show receipts")) { load() }); card.addView(list)
    }

    private lateinit var today: LinearLayout
    private lateinit var week: LinearLayout
    private lateinit var subscription: LinearLayout

    /** آمار امروز و ۷ روز از سرور؛ بدون پاسخ «—» نشان داده می‌شود، نه صفر */
    private fun loadStats() {
        if (Hook.isHook(Prefs.server(this))) return
        fun fetch(range: String, show: (Map<String, Long>?) -> Unit) {
            show(null)
            val token = Prefs.token(this) ?: return
            Thread {
                val (c, j) = Api.call(Prefs.server(this), ReportLogic.path(range), token)
                val res = ReportLogic.interpret(c, j?.let { Json.toMap(it) })
                runOnUiThread { if (res is ReportLogic.Result.Ok) show(res.report.totals) }
            }.start()
        }
        fun n(t: Map<String, Long>?, vararg k: String) = if (t == null) "—" else Strings.num(Prefs.lang(this), k.sumOf { t[it] ?: 0L })
        subscription.removeAllViews()
        Prefs.token(this)?.let { token ->
            Thread {
                val (c, j) = Api.call(Prefs.server(this), "/subscription", token)
                val sub = j?.optJSONObject("subscription")
                runOnUiThread { if (c == 200) showSubscription(sub) }
            }.start()
        }
        fetch("today") { t ->
            today.removeAllViews()
            ui.stats(today, l("تأیید امروز", "Confirmed today") to n(t, "confirmed"), l("نیازمند بررسی", "To review") to n(t, "needs_review"))
            ui.stats(today, l("واریزی امروز (ریال)", "Deposits today (IRR)") to if (Prefs.hideAmounts(this)) "••••••" else n(t, "confirmed_amount"))
        }
        fetch("7d") { t ->
            week.removeAllViews()
            ui.stats(week, l("کل هفته", "This week") to n(t, "received"), l("تأییدشده", "Confirmed") to n(t, "confirmed"))
            ui.stats(week, l("منتظر", "Waiting") to n(t, "needs_review"), l("مغایرت", "Mismatch") to n(t, "rejected", "duplicate", "error"))
        }
    }

    private lateinit var mismatchPage: LinearLayout

    private fun formatsPage(page: LinearLayout) {
        ui.hero(page, l("آموزش قالب‌های بانک", "Bank formats guide"), l("کاری کنید پیامک بانک درست خوانده شود", "Get bank SMS read correctly"), ui.primary)
        val card = ui.card(page)
        ui.row(card, l("۱. فرستنده را اضافه کنید", "1. Add the sender"), l("از صفحهٔ شماره‌های بانک", "On the bank senders page")) { go(4) }
        ui.row(card, l("۲. یک واریز کوچک بزنید", "2. Make a small deposit"), l("تا پیامک واقعی برسد", "So a real SMS arrives"))
        ui.row(card, l("۳. نتیجه را ببینید", "3. Check the result"), l("در تب رسیدها و مغایرت‌ها", "In receipts and mismatches")) { go(1) }
        ui.row(card, l("۴. اگر خوانده نشد", "4. If it was not read"), l("متن را بدون شمارهٔ کارت و مانده برای پشتیبانی بفرستید", "Send the text to support without card number or balance")) { open("https://t.me/Kingadminvpnn") }
    }

    private fun showSubscription(sub: JSONObject?) {
        subscription.removeAllViews()
        val card = ui.card(subscription)
        val until = runCatching { java.time.LocalDate.parse(sub!!.getString("until")) }.getOrNull()
        if (sub == null || until == null) return run { ui.row(card, l("اشتراک", "Subscription"), l("ثبت نشده", "Not set")); Unit }
        val left = java.time.temporal.ChronoUnit.DAYS.between(java.time.LocalDate.now(), until)
        val state = when {
            left >= 0 -> l("فعال، $left روز مانده", "Active, $left days left")
            -left <= sub.optInt("grace_days", 0) -> l("در مهلت تسویه؛ تمدید کنید", "In grace period, please renew")
            else -> l("تمام شده", "Expired")
        }
        ui.row(card, l("اشتراک", "Subscription") + " " + sub.optString("plan"), state)
    }

    private fun healthTest() {
        val token = Prefs.token(this) ?: return toast(s("rep_not_paired"))
        val server = Prefs.server(this)
        if (Hook.isHook(server)) return connectHook("$server?k=$token")
        Thread {
            val ssl = try {
                (java.net.URL(server).openConnection() as java.net.HttpURLConnection).run { connectTimeout = 10000; readTimeout = 10000; responseCode; disconnect() }
                false
            } catch (e: javax.net.ssl.SSLException) { true } catch (e: Exception) { false }
            val reply = if (ssl) null else Api.call(server, "/selftest", token, JSONObject().put("body", "KING SMS TEST"))
            val ok = reply?.first == 200 && reply.second?.optBoolean("ok") == true
            val msg = if (ssl) l("گواهی امن (SSL) سرور مشکل دارد", "Server SSL certificate problem")
                else if (ok) l("ارتباط با ربات برقرار است", "Connected to the bot") else l("ارتباط با ربات برقرار نشد", "Could not reach the bot")
            val time = Fa.stamp(System.currentTimeMillis())
            val sp = Prefs.sp(this)
            val log = (listOf("$time · $msg") + sp.getString("events", "").orEmpty().split("\n")).filter { it.isNotEmpty() }.take(10)
            sp.edit().putString("events", log.joinToString("\n")).apply()
            runOnUiThread { toast(msg); refresh() }
        }.start()
    }

    private fun open(url: String) {
        runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
    }

    /** پیام خالی: ربات بعد از تأیید راز «۴۰۰» می‌دهد و چیزی ثبت نمی‌شود */
    private fun connectHook(text: String) {
        val (url, secret) = Hook.parse(text) ?: return toast(l("لینک کامل نیست؛ باید ?k= و راز داشته باشد", "The link must include ?k= and the secret"))
        Thread {
            val code = Api.call(url, "", secret, JSONObject().put("text", "")).first
            runOnUiThread {
                if (code == 400) {
                    Prefs.setServer(this, url); Prefs.setToken(this, secret); Prefs.setBot(this, "SMS2Telegram")
                    Prefs.setReceiving(this, true); Prefs.setLastError(this, "")
                    toast(l("وصل شد. حالا شمارهٔ بانک را اضافه کنید", "Connected. Now add your bank sender")); SyncWorker.kick(this); recreate()
                } else toast(when (code) {
                    401 -> l("راز لینک درست نیست", "Wrong secret")
                    404 -> l("در ربات SMS2Telegram و وب‌هوک را روشن کنید", "Turn on SMS2Telegram and the webhook in the bot")
                    else -> l("اتصال برقرار نشد", "Could not connect") + " ($code)"
                })
            }
        }.start()
    }

    private fun suggest(sender: String) {
        val token = Prefs.token(this)
        if (sender.isNotEmpty() && Hook.isHook(Prefs.server(this))) { // فهرست فرستنده‌ها روی خود گوشی است
            Prefs.setSenders(this, Prefs.senders(this) + sender); newSender?.setText(""); refresh()
            return toast(l("اضافه شد", "Added"))
        }
        if (sender.isEmpty() || token == null) return toast(l("شماره را بنویسید و گوشی را متصل کنید", "Enter a sender and pair the phone"))
        Thread {
            val body = JSONObject().put("items", JSONArray().put(JSONObject().put("sender", sender).put("count", 1)))
            val (code, j) = Api.call(Prefs.server(this), "/senders/suggest", token, body)
            val ok = code == 200 && (j?.optInt("accepted") ?: 0) > 0
            runOnUiThread {
                if (ok) newSender?.setText("")
                toast(if (ok) l("پیشنهاد ثبت شد", "Suggestion sent") else if (code == 200) l("فقط نام لاتین بانک یا شمارهٔ ۳ تا ۸ رقمی پذیرفته می‌شود", "Use a Latin bank name or a 3 to 8 digit number") else s("discover_fail"))
            }
        }.start()
    }

    override fun onRequestPermissionsResult(code: Int, p: Array<out String>, r: IntArray) {
        super.onRequestPermissionsResult(code, p, r); if (::dash.isInitialized) refresh()
    }

    private fun toast(t: String) = Toast.makeText(this, t, Toast.LENGTH_SHORT).show()
}
