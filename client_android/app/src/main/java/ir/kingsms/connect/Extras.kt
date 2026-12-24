package ir.kingsms.connect

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.view.animation.Animation
import android.view.animation.TranslateAnimation
import android.widget.ImageView
import android.widget.LinearLayout
import java.util.Locale

/** امکانات نمایشی. به ارسال و تأیید پرداخت دست نمی‌زند. */
object Extras {
    private fun sp(c: Context) = c.getSharedPreferences("extras", Context.MODE_PRIVATE)
    private fun on(c: Context, k: String) = sp(c).getBoolean(k, true)
    private fun flip(c: Context, k: String) = sp(c).edit().putBoolean(k, !on(c, k)).apply()

    fun online(c: Context): Boolean {
        val cm = c.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val n = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
        return n.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    /** مبلغ واریزی و واحد آن؛ اگر مطمئن نباشد null */
    fun deposit(c: Context, body: String): Pair<Long, String>? {
        val t = body.map { ch -> when (ch) { in '۰'..'۹' -> '0' + (ch - '۰'); in '٠'..'٩' -> '0' + (ch - '٠'); '٬', '،' -> ','; else -> ch } }.joinToString("")
        if (t.contains("برداشت") || t.contains("رمز")) return null
        val m = listOf("(?:واریز|مبلغ)\\s*:?\\s*\\+?\\s*([0-9][0-9,]{3,16})(?![0-9*])",
            "\\+\\s*([0-9][0-9,]{3,16})", "([0-9][0-9,]{3,16})\\s*\\+")
            .firstNotNullOfOrNull { Regex(it).find(t) } ?: return null
        val n = m.groupValues[1].replace(",", "").toLongOrNull() ?: return null
        val after = t.substring(m.range.last + 1).take(10)
        val toman = after.contains("تومان") || m.value.contains("تومان")
        if (!toman) return n to "ریال"
        return if (on(c, "rial")) n * 10 to "ریال" else n to "تومان"
    }

    private val ones = listOf("", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه", "ده", "یازده", "دوازده", "سیزده", "چهارده", "پانزده", "شانزده", "هفده", "هجده", "نوزده")
    private val tens = listOf("", "", "بیست", "سی", "چهل", "پنجاه", "شصت", "هفتاد", "هشتاد", "نود")
    private val hundreds = listOf("", "صد", "دویست", "سیصد", "چهارصد", "پانصد", "ششصد", "هفتصد", "هشتصد", "نهصد")

    private fun three(n: Int): String {
        val r = n % 100
        val low = if (r < 20) listOf(ones[r]) else listOf(tens[r / 10], ones[r % 10])
        return (listOf(hundreds[n / 100]) + low).filter { it.isNotEmpty() }.joinToString(" و ")
    }

    fun words(n: Long): String {
        if (n == 0L) return "صفر"
        var x = n
        val parts = mutableListOf<String>()
        for (unit in listOf("", "هزار", "میلیون", "میلیارد", "هزار میلیارد")) {
            val g = (x % 1000).toInt()
            if (g > 0) parts.add(0, "${three(g)} $unit".trim())
            x /= 1000
        }
        return parts.joinToString(" و ")
    }

    /** بعد از ثبت پیامک در صف صدا زده می‌شود؛ done حتماً یک بار اجرا می‌شود */
    fun onSms(c: Context, body: String, done: () -> Unit) {
        if (!online(c)) runCatching {
            val nm = c.getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel("offline", "اتصال", NotificationManager.IMPORTANCE_HIGH))
            nm.notify(7001, android.app.Notification.Builder(c, "offline").setSmallIcon(R.drawable.ic_notify)
                .setContentTitle("از دسترس خارج شده").setContentText("پیام در صف ماند و هنوز به ربات نرسیده است.").build())
        }
        val d = deposit(c, body)
        if (d == null || !on(c, "voice") || (Meta.sp(c).getBoolean("voice_big", false) && (if (d.second == "تومان") d.first * 10 else d.first) < Prefs.bigAmount(c))) return done()
        say(c, "${words(d.first)} ${d.second} واریز شد", done)
    }

    /** گوینده؛ برگرداندن گوشی روی صفحه آن را ساکت می‌کند */
    fun say(c: Context, text: String, done: () -> Unit = {}) {
        val h = Handler(Looper.getMainLooper())
        val sm = c.getSystemService(Context.SENSOR_SERVICE) as SensorManager
        var tts: TextToSpeech? = null
        var flip: SensorEventListener? = null
        var finished = false
        val end = Runnable { if (!finished) { finished = true; flip?.let { sm.unregisterListener(it) }; tts?.stop(); tts?.shutdown(); done() } }
        flip = object : SensorEventListener {
            override fun onSensorChanged(e: SensorEvent) { if (e.values[2] < -8f) h.post(end) }
            override fun onAccuracyChanged(s: Sensor?, a: Int) {}
        }
        sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)?.let { sm.registerListener(flip, it, SensorManager.SENSOR_DELAY_NORMAL) }
        h.postDelayed(end, 9000)
        tts = TextToSpeech(c.applicationContext) { status ->
            val t = tts
            if (status == TextToSpeech.SUCCESS && t != null && t.setLanguage(Locale("fa", "IR")) >= 0)
                t.speak(text, TextToSpeech.QUEUE_FLUSH, null, "dep")
            else h.post(end)
        }
    }

    fun card(a: MainActivity, ui: Ui, parent: LinearLayout) = ui.card(parent).also { card ->
        val up = online(a)
        card.addView(android.view.View(a).apply {
            val dot = if (up) Neon.CYAN else Neon.RED
            background = android.graphics.drawable.GradientDrawable().apply { shape = android.graphics.drawable.GradientDrawable.OVAL; setColor(dot); setStroke(ui.dp(5), (dot and 0x00FFFFFF) or 0x55000000) }
            layoutParams = LinearLayout.LayoutParams(ui.dp(28), ui.dp(28))
        })
        card.addView(ui.tv(if (up) "اتصال برقرار است" else "اتصال قطع شده است", true))
        fun toggle(title: String, k: String) = ui.row(card, title, if (on(a, k)) "روشن" else "خاموش") { flip(a, k); a.recreate() }
        ui.row(card, "امکانات ویژه", "منتظر واریز، پیشخوان و…") { a.startActivity(android.content.Intent(a, MoreActivity::class.java)) }
        toggle("تبدیل تومان به ریال", "rial")
        toggle("گوینده‌ی فارسی", "voice")
        sp(a).getString("last", null)?.let { ui.row(card, "آخرین واریز", if (Prefs.hideAmounts(a)) "••••••" else it) }
    }

    fun remember(c: Context, body: String) {
        val d = deposit(c, body) ?: return
        History.add(c, if (d.second == "تومان") d.first * 10 else d.first)
        sp(c).edit().putString("last", "${words(d.first)} ${d.second}").apply()
    }
}
