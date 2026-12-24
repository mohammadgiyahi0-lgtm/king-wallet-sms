package ir.kingsms.connect

import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

object Neon {
    const val CYAN = 0xFF19D3FF.toInt()
    const val PURPLE = 0xFF8B2CF5.toInt()
    const val RED = 0xFFFF3B5C.toInt()

    fun fill(radius: Float) = GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, intArrayOf(0xFF0A7BD8.toInt(), PURPLE)).apply { cornerRadius = radius }

    private fun day(ms: Long) = Instant.ofEpochMilli(ms).atZone(ZoneId.systemDefault()).toLocalDate()

    /** کارت «واریزی امروز» با نمودار هفت روز و دکمه‌ی مخفی‌کردن مبلغ */
    fun todayCard(a: MainActivity, ui: Ui, parent: LinearLayout) {
        val card = ui.card(parent)
        val hide = Prefs.hideAmounts(a)
        val now = LocalDate.now()
        val all = History.all(a)
        val sums = (6 downTo 0).map { n -> now.minusDays(n.toLong()).let { d -> d to all.filter { day(it.first) == d }.sumOf { it.second } } }
        fun money(v: Long) = if (hide) "••••••" else "%,d".format(v)
        card.addView(ui.tv("واریزی امروز (ریال)", true))
        card.addView(TextView(a).apply { text = money(sums.last().second); textSize = 32f; setTextColor(ui.primary); setShadowLayer(24f, 0f, 0f, CYAN) })
        val chart = LinearLayout(a).apply { gravity = Gravity.BOTTOM; layoutDirection = View.LAYOUT_DIRECTION_LTR }
        val max = maxOf(1L, sums.maxOf { it.second })
        val names = listOf("د", "س", "چ", "پ", "ج", "ش", "ی")
        sums.forEach { (d, v) ->
            chart.addView(LinearLayout(a).apply {
                orientation = LinearLayout.VERTICAL; gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
                contentDescription = "${Fa.jalali(d).third}: ${money(v)}"
                addView(View(a).apply { background = fill(ui.dp(6).toFloat()) }, LinearLayout.LayoutParams(ui.dp(18), ui.dp(4) + if (hide) 0 else (v * ui.dp(80) / max).toInt()))
                addView(TextView(a).apply { text = names[d.dayOfWeek.value - 1]; gravity = Gravity.CENTER })
            }, LinearLayout.LayoutParams(0, ui.dp(110), 1f))
        }
        card.addView(chart)
        val goal = History.goal(a)
        if (goal > 0) {
            val pct = minOf(100L, sums.last().second * 100 / goal).toInt()
            card.addView(ui.tv(if (hide) "هدف امروز" else "هدف امروز: $pct٪"))
            if (!hide) card.addView(android.widget.ProgressBar(a, null, android.R.attr.progressBarStyleHorizontal).apply { progress = pct })
        }
        card.addView(ui.btn("مشتری، هزینه، رسید و تنظیمات بیشتر") { a.startActivity(android.content.Intent(a, PlusActivity::class.java)) })
        card.addView(ui.btn("بررسی رسید و ابزارهای هوشمند") { a.startActivity(android.content.Intent(a, SmartActivity::class.java)) })
        card.addView(ui.btn("گزارش ماهانه و پشتیبان") { a.startActivity(android.content.Intent(a, ReportsActivity::class.java)) })
        card.addView(ui.btn(if (hide) "👁 نمایش مبلغ‌ها" else "🙈 مخفی کردن مبلغ‌ها") { Prefs.setHideAmounts(a, !hide); a.recreate() })
    }

    /** جستجو در پیامک‌های ذخیره‌شده‌ی گوشی بر اساس بانک، مبلغ و تاریخ */
    fun searchCard(a: MainActivity, ui: Ui, parent: LinearLayout) {
        val card = ui.card(parent)
        card.addView(ui.tv("جستجوی پیامک‌ها", true))
        val bank = ui.et("شماره یا نام فرستنده‌ی بانک"); val amount = ui.et("مبلغ"); val date = ui.et("تاریخ شمسی، مثل 1405/10/03")
        val out = LinearLayout(a).apply { orientation = LinearLayout.VERTICAL }
        card.addView(bank); card.addView(amount); card.addView(date)
        card.addView(ui.btn("جستجو") {
            out.removeAllViews()
            val found = Db.get(a).search(latin(bank.text.toString()).trim(), latin(amount.text.toString()).filter { it.isDigit() }, latin(date.text.toString()).trim())
            if (found.isEmpty()) out.addView(ui.tv("موردی پیدا نشد"))
            else found.forEach { ui.row(out, it.first, it.second) }
        })
        card.addView(out)
    }

    fun latin(s: String) = s.map { when (it) { in '۰'..'۹' -> '0' + (it - '۰'); in '٠'..'٩' -> '0' + (it - '٠'); else -> it } }.joinToString("")
}
