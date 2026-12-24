package ir.kingsms.connect

import android.app.Activity
import android.app.AlertDialog
import android.app.Dialog
import android.content.Context
import android.graphics.Color
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.util.Calendar

/** تاریخچه‌ی واریزهای دیده‌شده روی همین گوشی (ریال) */
object History {
    private fun sp(c: Context) = c.getSharedPreferences("history", Context.MODE_PRIVATE)
    fun all(c: Context) = sp(c).getString("h", "").orEmpty().lines().mapNotNull {
        val p = it.split(","); if (p.size == 2) p[0].toLong() to p[1].toLong() else null
    }
    fun add(c: Context, rial: Long) {
        val list = (all(c) + (System.currentTimeMillis() to rial)).takeLast(2000)
        sp(c).edit().putString("h", list.joinToString("\n") { "${it.first},${it.second}" }).apply()
        val tones = if (rial < 1_000_000) 1 else if (rial < 10_000_000) 2 else 3
        val g = runCatching { ToneGenerator(AudioManager.STREAM_NOTIFICATION, 90) }.getOrNull() ?: return
        val h = Handler(Looper.getMainLooper())
        repeat(tones) { i -> h.postDelayed({ g.startTone(ToneGenerator.TONE_PROP_BEEP, 150) }, i * 250L) }
        h.postDelayed({ g.release() }, 1200)
    }
    fun today(c: Context): List<Pair<Long, Long>> {
        val start = Calendar.getInstance().apply { set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0) }.timeInMillis
        return all(c).filter { it.first >= start }
    }
    fun goal(c: Context) = sp(c).getLong("goal", 0)
    fun setGoal(c: Context, v: Long) = sp(c).edit().putLong("goal", v).apply()
}

class MoreActivity : Activity() {
    private val h = Handler(Looper.getMainLooper())
    private var tick: Runnable? = null

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; layoutDirection = LinearLayout.LAYOUT_DIRECTION_RTL; setPadding(40, 80, 40, 80) }
        fun text(s: String) = TextView(this).apply { text = s; textSize = 17f; setPadding(0, 20, 0, 20); box.addView(this) }
        fun btn(s: String, f: () -> Unit) = box.addView(Button(this).apply { text = s; setOnClickListener { f() } })
        val day = History.today(this)
        val sum = day.sumOf { it.second }
        val goal = History.goal(this)
        if (goal > 0) text("👑 هدف فروش: ${minOf(100, sum * 100 / goal)}٪" + if (sum >= goal) " — به هدف رسیدید!" else "")
        btn("هدف فروش امروز") { ask("هدف (ریال)") { History.setGoal(this, it); recreate() } }
        btn("منتظر واریز") { ask("مبلغ دقیق (ریال)") { waitFor(it) } }
        btn("شکار رسید جعلی") {
            ask("مبلغ روی رسید (ریال)") { v ->
                val hit = History.all(this).lastOrNull { it.second == v }
                alert(if (hit == null) "در واریزهای ثبت‌شده‌ی این گوشی پیدا نشد. از حساب بانک هم بررسی کنید."
                else "واریزی با همین مبلغ هست: ${Fa.stamp(hit.first)}\nساعت آن را با رسید مقایسه کنید.")
            }
        }
        btn("نمایشگر مشتری") {
            val last = History.all(this).lastOrNull()
            full(if (last == null) "هنوز واریزی نیست" else "✅\n${Extras.words(last.second)} ریال", Color.rgb(0, 120, 80))
        }
        btn("حالت پیشخوان") { counter() }
        btn("قصه‌ی امروز") {
            val peak = day.groupBy { Calendar.getInstance().apply { timeInMillis = it.first }.get(Calendar.HOUR_OF_DAY) }.maxByOrNull { it.value.size }?.key
            val story = if (peak == null) "امروز هنوز واریزی ثبت نشده است." else "امروز ${day.size} واریز داشتی، جمعاً ${Extras.words(sum)} ریال. شلوغ‌ترین ساعت ${peak} بود."
            alert(story); Extras.say(this, story)
        }
        text("دفترچه‌ی افتخارات")
        val perDay = History.all(this).groupBy { android.text.format.DateFormat.format("yyyyMMdd", it.first).toString() }
        text((if (perDay.isNotEmpty()) "🏅" else "🔒") + " اولین واریز")
        text((if (perDay.values.any { it.size >= 100 }) "🏅" else "🔒") + " صد واریز در یک روز")
        text((if (goal > 0 && sum >= goal) "🏅" else "🔒") + " رسیدن به هدف امروز")
        setContentView(ScrollView(this).apply { addView(box) })
    }

    private fun alert(s: String) { AlertDialog.Builder(this).setMessage(s).setPositiveButton("باشه", null).show() }

    private fun ask(title: String, f: (Long) -> Unit) {
        val e = EditText(this).apply { inputType = InputType.TYPE_CLASS_NUMBER }
        AlertDialog.Builder(this).setTitle(title).setView(e)
            .setPositiveButton("تأیید") { _, _ -> e.text.toString().toLongOrNull()?.let(f) }.show()
    }

    private fun full(s: String, color: Int): Pair<Dialog, TextView> {
        val v = TextView(this).apply { text = s; textSize = 34f; gravity = Gravity.CENTER; setTextColor(Color.WHITE); setBackgroundColor(color) }
        val d = Dialog(this, android.R.style.Theme_Black_NoTitleBar_Fullscreen)
        d.setContentView(v); v.setOnClickListener { d.dismiss() }
        d.window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        d.setOnDismissListener { tick?.let(h::removeCallbacks) }
        d.show()
        return d to v
    }

    private fun loop(f: () -> Unit) {
        tick?.let(h::removeCallbacks)
        tick = object : Runnable { override fun run() { f(); h.postDelayed(this, 2000) } }.also { it.run() }
    }

    private fun waitFor(amount: Long) {
        val since = System.currentTimeMillis()
        val (_, v) = full("منتظر ${Extras.words(amount)} ریال", Color.rgb(20, 40, 75))
        loop { if (History.all(this).any { it.first >= since && it.second == amount }) { v.text = "✅ رسید"; v.setBackgroundColor(Color.rgb(0, 140, 70)) } }
    }

    private fun counter() {
        val (_, v) = full("", Color.rgb(20, 40, 75))
        loop {
            val last = History.all(this).lastOrNull()?.let { "${Extras.words(it.second)} ریال" } ?: "—"
            v.text = "👑\n${android.text.format.DateFormat.format("HH:mm", System.currentTimeMillis())}\n\nآخرین واریز\n$last"
        }
    }

    override fun onDestroy() { tick?.let(h::removeCallbacks); super.onDestroy() }
}
