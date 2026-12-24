package ir.kingsms.connect

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.speech.RecognizerIntent
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.Toast
import com.google.zxing.BarcodeFormat
import com.journeyapps.barcodescanner.BarcodeEncoder
import java.util.Calendar

class SmartActivity : Activity() {
    private var photo: Uri? = null

    override fun onCreate(state: Bundle?) { super.onCreate(state); draw() }

    private fun toast(t: String) = Toast.makeText(this, t, Toast.LENGTH_LONG).show()
    private fun digits(s: CharSequence) = Neon.latin(s.toString()).filter { it.isDigit() }.take(16)

    private fun draw() {
        val ui = Ui(this); val (page, root) = ui.page(); setContentView(page)
        val sp = Meta.sp(this)
        val all = History.all(this)

        ui.card(root).also { c ->
            c.addView(ui.tv("بررسی رسید", true))
            c.addView(ui.btn("انتخاب عکس رسید") { startActivityForResult(Intent(Intent.ACTION_GET_CONTENT).setType("image/*"), 1) })
            photo?.let { u -> c.addView(ImageView(this).apply { setImageURI(u); adjustViewBounds = true; maxHeight = ui.dp(320) }) }
            val amount = ui.et("مبلغ روی رسید (ریال)"); val time = ui.et("ساعت رسید امروز، مثل 14:35")
            val out = ui.tv("")
            c.addView(amount); c.addView(time)
            c.addView(ui.btn("بررسی") {
                val t = Neon.latin(time.text.toString()).trim().split(":").mapNotNull { it.toIntOrNull() }
                if (t.size != 2 || t[0] !in 0..23 || t[1] !in 0..59) { toast("ساعت را درست وارد کنید"); return@btn }
                val at = Calendar.getInstance().apply { set(Calendar.HOUR_OF_DAY, t[0]); set(Calendar.MINUTE, t[1]) }.timeInMillis
                val used = sp.all.keys.filter { it.startsWith("u") }.mapNotNull { it.drop(1).toLongOrNull() }.toSet()
                val v = ReceiptCheck.check(digits(amount.text).toLongOrNull() ?: 0L, at, History.all(this), used)
                v.deposit?.let { sp.edit().putBoolean("u$it", true).apply() }
                out.text = when (v.result) { ReceiptCheck.Result.APPROVE -> "✅ تأیید"; ReceiptCheck.Result.REJECT -> "❌ رد"; else -> "⚠️ بررسی دستی" } + "\n" + v.reason
            })
            c.addView(out)
        }
        ui.card(root).also { c ->
            c.addView(ui.tv("QR شماره کارت", true))
            val card = ui.et("شماره کارت ۱۶ رقمی").apply { setText(sp.getString("card", "")) }
            val amount = ui.et("مبلغ (اختیاری)")
            val img = ImageView(this)
            c.addView(card); c.addView(amount)
            c.addView(ui.btn("ساخت QR") {
                val n = digits(card.text)
                if (n.length != 16) toast("شماره کارت ۱۶ رقم است") else {
                    sp.edit().putString("card", n).apply()
                    val a = digits(amount.text)
                    img.setImageBitmap(BarcodeEncoder().encodeBitmap(n + if (a.isEmpty()) "" else "\nمبلغ: $a ریال", BarcodeFormat.QR_CODE, 700, 700, mapOf(com.google.zxing.EncodeHintType.CHARACTER_SET to "UTF-8")))
                }
            })
            c.addView(img)
        }
        ui.card(root).also { c ->
            c.addView(ui.tv("دستیار صوتی", true))
            c.addView(ui.btn("🎤 بپرس: امروز چقدر واریز شد؟") {
                runCatching { startActivityForResult(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE, "fa-IR"), 2) }
                    .onFailure { toast("تشخیص گفتار روی این گوشی نیست") }
            })
        }
        ui.card(root).also { c ->
            c.addView(ui.tv("هشدار مشکوک", true))
            val sorted = all.sortedBy { it.first }.takeLast(100)
            val odd = sorted.zipWithNext().filter { (a, b) -> a.second == b.second && b.first - a.first < 10 * 60_000L }
            if (odd.isEmpty()) c.addView(ui.tv("مورد مشکوکی نیست"))
            else odd.takeLast(5).forEach { (_, b) -> c.addView(ui.tv("⚠️ دو واریز هم‌مبلغ پشت سر هم: ${"%,d".format(b.second)} · ${Fa.stamp(b.first)}")) }
        }
        ui.card(root).also { c ->
            c.addView(ui.tv("پیش‌بینی فروش این ماه", true))
            val today = java.time.LocalDate.now()
            val (_, month, day) = Fa.jalali(today)
            val prefix = Fa.date(System.currentTimeMillis()).take(7)
            val sum = all.filter { Fa.date(it.first).startsWith(prefix) }.sumOf { it.second }
            val length = if (month <= 6) 31 else if (month <= 11) 30 else 29
            c.addView(ui.tv(if (day < 3) "بعد از چند روز کار قابل پیش‌بینی است" else "حدود ${"%,d".format(sum / day * length)} ریال (تخمین از میانگین روزها)"))
        }
        ui.card(root).also { c ->
            c.addView(ui.tv("باشگاه مشتریان", true))
            val top = all.groupBy { sp.getString("n${it.first}", "").orEmpty().trim() }.filterKeys { it.isNotEmpty() }
                .mapValues { e -> e.value.size }.entries.sortedByDescending { it.value }.take(10)
            if (top.isEmpty()) c.addView(ui.tv("اسم مشتری را روی واریزها یادداشت کنید"))
            top.forEach { c.addView(ui.tv((if (it.value >= 5) "🥇 " else if (it.value >= 3) "🥈 " else "• ") + "${it.key}: ${it.value} خرید")) }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        if (result != RESULT_OK) return
        if (code == 1) { photo = data?.data; draw() }
        if (code == 2) {
            val q = data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull().orEmpty()
            val today = History.today(this)
            val answer = if ("امروز" in q) "امروز ${today.size} واریز، جمعاً ${Extras.words(today.sumOf { it.second })} ریال" else "فعلاً فقط واریز امروز را می‌دانم"
            Extras.say(this, answer)
            AlertDialog.Builder(this).setTitle(q).setMessage(answer).show()
        }
    }
}
