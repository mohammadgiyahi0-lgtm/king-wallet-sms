package ir.kingsms.connect

import android.os.Bundle
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

/** گزارش فروشگاه از GET /report (امروز، دیروز، ۷ و ۳۰ روز). مبالغ ریال؛ فقط نتیجه‌ی اعلام‌شده‌ی سرور. */
class ReportActivity : AppCompatActivity() {
    private lateinit var ui: Ui
    private lateinit var statusTv: TextView
    private lateinit var out: LinearLayout
    private var seq = 0 // پاسخ درخواست قدیمی روی نتیجه‌ی جدید نمی‌نشیند

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        title = s("report_title")
        supportActionBar?.hide()
        ui = Ui(this); val (sv, root) = ui.page(); setContentView(sv)
        root.fitsSystemWindows = true
        ui.hero(root, s("report_title"), Prefs.bot(this), ui.primary)
        val bar = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; layoutParams = ui.lp(6, 6) }
        root.addView(bar)
        fun pick(i: Int) {
            bar.removeAllViews()
            ui.chips(bar, ReportLogic.RANGES.map { s("rng_$it") }, i) { pick(it) }
            load(ReportLogic.RANGES[i])
        }
        bar.orientation = LinearLayout.VERTICAL
        statusTv = ui.tv(""); root.addView(statusTv)
        out = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }; root.addView(out)
        events(ui.card(root))
        root.addView(ui.btn(s("back")) { finish() })
        pick(ReportLogic.RANGES.indexOf("today").coerceAtLeast(0))
    }

    /** گزارش فنی گوشی: رویدادهای ارسال با فیلتر و کپی بدون متن پیامک */
    private fun events(card: LinearLayout) {
        val fa = Strings.isRtl(Prefs.lang(this))
        fun l(f: String, e: String) = if (fa) f else e
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        card.addView(box)
        fun draw(i: Int) {
            box.removeAllViews()
            box.addView(ui.tv(l("گزارش فنی گوشی", "Phone log"), true))
            ui.chips(box, listOf(l("همه", "All"), l("فرستاده‌شده", "Sent"), l("مشکل‌ها", "Problems")), i) { draw(it) }
            val all = Db.get(this).recent(30)
            val items = all.filter {
                val st = it.substringAfterLast(" · ").substringBefore('/')
                i == 0 || (i == 1 && st == "sent") || (i == 2 && st != "sent")
            }
            if (items.isEmpty()) ui.row(box, l("موردی نیست", "Nothing here"), "—")
            else items.forEach { val p = it.split(" · "); ui.row(box, p[1], p[0], p.last().substringBefore('/')) }
            box.addView(ui.btn(l("کپی گزارش برای پشتیبانی", "Copy report for support")) {
                val text = "v${BuildConfig.VERSION_NAME} · Android ${android.os.Build.VERSION.RELEASE}\n" + all.joinToString("\n")
                (getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager)
                    .setPrimaryClip(android.content.ClipData.newPlainText("report", text))
            })
        }
        draw(0)
    }

    private fun load(range: String) {
        val token = Prefs.token(this); val server = Prefs.server(this)
        out.removeAllViews()
        if (token == null || server.isEmpty()) { statusTv.text = s("rep_not_paired"); return }
        statusTv.text = s("rep_loading")
        val my = ++seq
        Thread {
            val (code, j) = Api.call(server, ReportLogic.path(range), token)
            val res = ReportLogic.interpret(code, j?.let { Json.toMap(it) })
            runOnUiThread { if (my == seq && !isFinishing && !isDestroyed) show(res) }
        }.start()
    }

    private fun show(res: ReportLogic.Result) {
        val lang = Prefs.lang(this)
        fun n(v: Long) = Strings.num(lang, v)
        when (res) {
            is ReportLogic.Result.Err -> statusTv.text = Strings.t(lang, "rep_err_" + res.kind, res.status)
            is ReportLogic.Result.Ok -> {
                val r = res.report
                statusTv.text = ""
                out.addView(ui.tv(s("rep_period", r.shop.ifEmpty { "—" }, Fa.day(r.from), Fa.day(r.to))))
                ReportLogic.TOTAL_KEYS.chunked(2).forEach { pair ->
                    ui.stats(out, *pair.map { s("rep_$it") to n(r.totals.getValue(it)) }.toTypedArray())
                }
                out.addView(ui.tv(s("rep_device", n(r.queue))))
                if (r.daily.isNotEmpty()) {
                    out.addView(ui.tv(s("rep_daily"), true))
                    out.addView(ui.tv(r.daily.joinToString("\n") { d -> s("rep_day_line", Fa.day(d.date), n(d.received), n(d.confirmed), n(d.needsReview)) }))
                }
            }
        }
    }
}
