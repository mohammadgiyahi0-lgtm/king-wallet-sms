package ir.kingsms.connect

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.content.res.ColorStateList
import android.text.InputType
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/** متن به زبان انتخاب‌شده‌ی برنامه (Prefs.lang). مثال: s("st_queue", 3) */
fun Context.s(key: String, vararg a: Any?): String = Strings.t(Prefs.lang(this), key, *a)

/** سازنده‌ی ساده‌ی رابط (بدون XML) با جهت متناسب با زبان و سازگار با تم روشن/تاریک. */
class Ui(private val c: Context) {
    private val night = (c.resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES
    val primary = (if (night) 0xFF6FD3FF else 0xFF0A3D91).toInt()
    private val navy = 0xFF05060F.toInt()
    val bg = (if (night) 0xFF03040A else 0xFFFFFFFF).toInt()
    val surface = (if (night) 0xFF0D1022 else 0xFFEEF4FD).toInt()
    private val tint = (if (night) 0xFF191D3D else 0xFFE3ECFB).toInt()

    private val gold = Neon.CYAN

    private fun gradient(from: Int, to: Int, r: Int) = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(from, to))
        .apply { cornerRadius = dp(r).toFloat(); setStroke(dp(2), gold) }

    fun round(color: Int, r: Int = 20) = GradientDrawable().apply { setColor(color); cornerRadius = dp(r).toFloat() }

    /** کارت گوشه‌گرد؛ به parent اضافه و برگردانده می‌شود */
    fun card(parent: LinearLayout) = LinearLayout(c).apply {
        orientation = LinearLayout.VERTICAL; background = round(surface).apply { setStroke(dp(1), (gold and 0x00FFFFFF) or 0x80000000.toInt()) }
            elevation = dp(3).toFloat()
        setPadding(dp(16), dp(8), dp(16), dp(12)); layoutParams = lp(6, 6); parent.addView(this)
    }
    fun dp(x: Int) = (x * c.resources.displayMetrics.density).toInt()
    fun lp(top: Int = 8, bottom: Int = 8) = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        .apply { setMargins(0, dp(top), 0, dp(bottom)) }

    val red = 0xFFB3261E.toInt()
    val green = 0xFF067652.toInt()

    private fun text(t: String, size: Float, color: Int?, bold: Boolean = false) = TextView(c).apply {
        text = t; textSize = size; if (color != null) setTextColor(color); if (bold) setTypeface(typeface, Typeface.BOLD)
    }

    /** بنر بزرگ بالای صفحه */
    fun hero(parent: LinearLayout, title: String, sub: String, color: Int) = card(parent).apply {
        val end = when (color) { red -> 0xFF7A1F1F.toInt(); green -> 0xFF0B5A48.toInt(); else -> 0xFF3A1578.toInt() }
        background = gradient(navy, end, 28); setPadding(dp(20), dp(22), dp(20), dp(22))
        gravity = android.view.Gravity.CENTER_HORIZONTAL
        addView(ImageView(c).apply {
            setImageResource(R.drawable.logo_king)
            layoutParams = LinearLayout.LayoutParams(dp(128), dp(128))
        })
        addView(text(title, 24f, gold, true).apply { gravity = android.view.Gravity.CENTER; setPadding(0, dp(10), 0, dp(4)) })
        addView(text(sub, 14f, Color.WHITE).apply { gravity = android.view.Gravity.CENTER })
    }

    fun tv(t: String, bold: Boolean = false) = TextView(c).apply {
        text = t; textSize = if (bold) 17f else 15f
        if (bold) { setTypeface(typeface, Typeface.BOLD); setTextColor(primary) }
        layoutParams = lp(if (bold) 8 else 4, 4)
    }

    fun et(hint: String, multi: Boolean = false) = EditText(c).apply {
        this.hint = hint; layoutParams = lp(6, 6)
        if (multi) { minLines = 4; inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE }
    }

    /** دکمه‌ی رنگی با فاصله‌ی عمودی از اطراف */
    fun btn(t: String, f: () -> Unit) = Button(c).apply {
        text = t; isAllCaps = false; setTextColor(Color.WHITE)
        background = Neon.fill(dp(14).toFloat()); stateListAnimator = null
        layoutParams = lp(6, 6); setOnClickListener { f() }
    }

    /** کادر گوشه‌گرد با زمینه‌ی کم‌رنگ (سازگار با تم روشن و تاریک) */
    fun boxed(v: TextView) = v.apply {
        setPadding(dp(14), dp(12), dp(14), dp(12))
        background = GradientDrawable().apply { setColor(tint); cornerRadius = dp(16).toFloat() }
    }

    /** صفحه‌ی اسکرول‌پذیر؛ جهت چیدمان طبق زبان (فارسی راست‌به‌چپ، انگلیسی چپ‌به‌راست). */
    fun page(): Pair<ScrollView, LinearLayout> {
        val root = LinearLayout(c).apply {
            orientation = LinearLayout.VERTICAL; setPadding(dp(18), dp(14), dp(18), dp(32))
            layoutDirection = if (Strings.isRtl(Prefs.lang(c))) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        }
        root.addView(logoBar())
        // برند پشت همه‌ی صفحه‌ها (ثابت؛ با اسکرول جابه‌جا نمی‌شود)
        return ScrollView(c).apply { if (night) setBackgroundColor(bg) else background = android.graphics.drawable.LayerDrawable(arrayOf(android.graphics.drawable.ColorDrawable(bg), c.getDrawable(R.drawable.bg_eagle_light)!!)).apply { setLayerGravity(1, android.view.Gravity.CENTER); setLayerSize(1, dp(340), dp(220)) }; addView(root) } to root
    }

    /** نوار برند بالای هر صفحه: لوگو + نام برنامه */
    fun logoBar() = LinearLayout(c).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = android.view.Gravity.CENTER_VERTICAL
        layoutParams = lp(0, 6)
        addView(ImageView(c).apply { setImageResource(R.drawable.logo_king); layoutParams = LinearLayout.LayoutParams(dp(56), dp(56)) })
        addView(TextView(c).apply { text = "کینگ ولت پیامک"; textSize = 20f; setTypeface(typeface, Typeface.BOLD); setTextColor(primary); setPadding(dp(12), 0, dp(10), 0) })
    }

    /** ردیف عنوان + توضیح (و برچسب اختیاری)؛ با f قابل لمس می‌شود */
    fun row(parent: LinearLayout, title: String, sub: String, badge: String? = null, f: (() -> Unit)? = null) = LinearLayout(c).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = android.view.Gravity.CENTER_VERTICAL
        setPadding(dp(4), dp(10), dp(4), dp(10)); layoutParams = lp(2, 2)
        val col = LinearLayout(c).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            addView(text(title, 15f, primary, true))
            if (sub.isNotEmpty()) addView(text(sub, 13f, null))
        }
        addView(col)
        if (!badge.isNullOrEmpty()) addView(text(badge, 13f, Color.WHITE, true).apply {
            setPadding(dp(10), dp(4), dp(10), dp(4)); background = round(primary, 12)
        })
        if (f != null) {
            addView(text("›", 22f, primary, true).apply { setPadding(dp(10), 0, dp(4), 0); if (Strings.isRtl(Prefs.lang(c))) scaleX = -1f })
            isClickable = true; isFocusable = true
            val tv = android.util.TypedValue(); c.theme.resolveAttribute(android.R.attr.selectableItemBackground, tv, true)
            if (tv.resourceId != 0) foreground = c.getDrawable(tv.resourceId)
            setOnClickListener { f() }
        }
        parent.addView(this)
    }

    /** ردیف کارت‌های عددی کوچک: عنوان to مقدار */
    fun stats(parent: LinearLayout, vararg items: Pair<String, String>) = LinearLayout(c).apply {
        orientation = LinearLayout.HORIZONTAL; layoutParams = lp(6, 6)
        items.forEachIndexed { i, (label, value) ->
            addView(LinearLayout(c).apply {
                orientation = LinearLayout.VERTICAL; gravity = android.view.Gravity.CENTER
                background = round(surface, 16).apply { setStroke(dp(1), (gold and 0x00FFFFFF) or 0x80000000.toInt()) }
                setPadding(dp(10), dp(12), dp(10), dp(12))
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { if (i > 0) marginStart = dp(8) }
                addView(text(value, 20f, primary, true).apply { gravity = android.view.Gravity.CENTER })
                addView(text(label, 12f, null).apply { gravity = android.view.Gravity.CENTER })
            })
        }
        parent.addView(this)
    }

    /** دکمه‌های انتخابی (فیلتر)؛ selected شماره‌ی گزینه‌ی فعال است */
    fun chips(parent: LinearLayout, labels: List<String>, selected: Int, f: (Int) -> Unit) = android.widget.HorizontalScrollView(c).apply {
        isHorizontalScrollBarEnabled = false; layoutParams = lp(4, 4)
        val bar = LinearLayout(c).apply { orientation = LinearLayout.HORIZONTAL }
        labels.forEachIndexed { i, t ->
            val on = i == selected
            bar.addView(text(t, 14f, if (on) Color.WHITE else primary, on).apply {
                setPadding(dp(14), dp(8), dp(14), dp(8))
                background = round(if (on) primary else tint, 18)
                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { marginEnd = dp(8) }
                setOnClickListener { f(i) }
            })
        }
        addView(bar); parent.addView(this)
    }
}
