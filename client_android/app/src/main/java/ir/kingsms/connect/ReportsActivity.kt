package ir.kingsms.connect

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.graphics.pdf.PdfDocument
import android.os.Bundle
import android.widget.ProgressBar
import android.widget.Toast

object Meta {
    fun sp(c: Context) = c.getSharedPreferences("meta", Context.MODE_PRIVATE)
    fun tagBank(c: Context, sender: String) { History.all(c).lastOrNull()?.takeIf { System.currentTimeMillis() - it.first < 5000 }?.let { sp(c).edit().putString("b${it.first}", sender).apply() } }
}

/** گزارش ماه شمسی، جمع هر بانک، یادداشت، خروجی و پشتیبان */
class ReportsActivity : Activity() {
    private var back = 0
    private var pass = ""

    override fun onCreate(state: Bundle?) { super.onCreate(state); draw() }

    private fun month(): List<Pair<Long, Long>> {
        val all = History.all(this)
        val (y, m, _) = Fa.jalali(java.time.LocalDate.now())
        val n = y * 12 + m - 1 - back
        val key = "%04d/%02d".format(java.util.Locale.US, n / 12, n % 12 + 1)
        title = "گزارش $key"
        return all.filter { Fa.date(it.first).startsWith(key) }
    }
    private fun bank(t: Long) = Meta.sp(this).getString("b$t", null) ?: "نامشخص"
    private fun note(t: Long) = Meta.sp(this).getString("n$t", "").orEmpty()
    private fun money(v: Long) = if (Prefs.hideAmounts(this)) "••••••" else "%,d".format(v)

    private fun draw() {
        val ui = Ui(this); val (page, root) = ui.page(); setContentView(page)
        val items = month()
        ui.card(root).also { c ->
            c.addView(ui.tv("$title — جمع: ${money(items.sumOf { it.second })} ریال", true))
            c.addView(ui.btn("ماه قبل") { back++; draw() })
            if (back > 0) c.addView(ui.btn("ماه بعد") { back--; draw() })
        }
        ui.card(root).also { c ->
            c.addView(ui.tv("نمودار روزانه", true))
            val days = items.groupBy { Fa.date(it.first) }.mapValues { d -> d.value.sumOf { it.second } }.toSortedMap()
            val max = maxOf(1L, days.values.maxOrNull() ?: 1L)
            days.forEach { (d, v) ->
                c.addView(ui.tv("$d : ${money(v)}"))
                if (!Prefs.hideAmounts(this)) c.addView(ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply { this.max = 1000; progress = (v * 1000 / max).toInt() })
            }
        }
        ui.card(root).also { c ->
            c.addView(ui.tv("جمع هر بانک (ریال)", true))
            items.groupBy { bank(it.first) }.forEach { (b, l) -> c.addView(ui.tv("$b : ${money(l.sumOf { it.second })}")) }
        }
        ui.card(root).also { c ->
            c.addView(ui.tv("خروجی و پشتیبان", true))
            c.addView(ui.btn("خروجی اکسل (CSV)") { save("report.csv", 1) })
            c.addView(ui.btn("خروجی PDF") { save("report.pdf", 2) })
            c.addView(ui.btn("پشتیبان‌گیری رمزدار") { askPass { save("kingwallet.bak", 3) } })
            c.addView(ui.btn("برگرداندن پشتیبان") { askPass { startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE), 4) } })
        }
        ui.card(root).also { c ->
            c.addView(ui.tv("واریزها (برای یادداشت لمس کنید)", true))
            items.asReversed().take(100).forEach { (t, v) ->
                c.addView(ui.btn("${Fa.stamp(t)}\n${money(v)} ریال ${note(t)}") {
                    val e = ui.et("برچسب یا نام مشتری").apply { setText(note(t)) }
                    AlertDialog.Builder(this).setView(e).setPositiveButton("ذخیره") { _, _ -> Meta.sp(this).edit().putString("n$t", e.text.toString()).apply(); draw() }.show()
                })
            }
        }
    }

    private fun askPass(then: () -> Unit) {
        val e = Ui(this).et("رمز پشتیبان (حداقل ۶ حرف)")
        AlertDialog.Builder(this).setView(e).setPositiveButton("ادامه") { _, _ -> pass = e.text.toString(); if (pass.length >= 6) then() else toast("رمز کوتاه است") }.show()
    }
    private fun save(name: String, code: Int) = startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE, name), code)
    private fun toast(t: String) = Toast.makeText(this, t, Toast.LENGTH_LONG).show()

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        val uri = data?.data ?: return
        if (result != RESULT_OK) return
        runCatching {
            if (code == 4) {
                Backup.restore(this, pass, contentResolver.openInputStream(uri)!!.use { it.readBytes() })
                draw()
            } else contentResolver.openOutputStream(uri, "wt")!!.use { out ->
                val items = month()
                when (code) {
                    1 -> out.write(("\uFEFFتاریخ,مبلغ (ریال),بانک,یادداشت\n" + items.joinToString("\n") { (t, v) -> "${Fa.stamp(t)},$v,${safe(bank(t))},${safe(note(t))}" }).toByteArray())
                    2 -> {
                        val doc = PdfDocument(); val paint = android.graphics.Paint().apply { textSize = 12f }
                        (listOf("$title — جمع: ${"%,d".format(items.sumOf { it.second })}") + items.map { (t, v) -> "${Fa.stamp(t)}   ${"%,d".format(v)}   ${bank(t)}   ${note(t)}" })
                            .chunked(40).forEachIndexed { i, rows ->
                                val p = doc.startPage(PdfDocument.PageInfo.Builder(595, 842, i + 1).create())
                                rows.forEachIndexed { r, s -> p.canvas.drawText(s, 36f, 40f + r * 19, paint) }
                                doc.finishPage(p)
                            }
                        doc.writeTo(out); doc.close()
                    }
                    else -> out.write(Backup.make(this, pass))
                }
            }
            toast("انجام شد")
        }.onFailure { toast("انجام نشد؛ رمز یا فایل را بررسی کنید") }
    }
    private fun safe(s: String) = "\"" + (if (s.firstOrNull() in listOf('=', '+', '-', '@')) "'" else "") + s.replace("\"", "\"\"") + "\""
}
