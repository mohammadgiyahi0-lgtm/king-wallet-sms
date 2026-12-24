package ir.kingsms.connect

import android.app.Activity
import android.app.AlertDialog
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.net.Uri
import android.os.Bundle
import android.provider.DocumentsContract
import android.widget.CheckBox
import android.widget.Toast
import androidx.core.content.FileProvider
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.io.File
import java.util.concurrent.TimeUnit

private fun jMonth(back: Int): String {
    val (y, m, _) = Fa.jalali(java.time.LocalDate.now()); val n = y * 12 + m - 1 - back
    return "%04d/%02d".format(java.util.Locale.US, n / 12, n % 12 + 1)
}
private fun money(c: Context, v: Long) = if (Prefs.hideAmounts(c)) "••••••" else "%,d".format(v)

/** هزینه‌ها در meta با کلید e<زمان> = «مبلغ|عنوان» */
private fun expenses(c: Context) = Meta.sp(c).all.mapNotNull { (k, v) ->
    val t = k.removePrefix("e").toLongOrNull()
    val p = (v as? String)?.split("|", limit = 2)
    if (!k.startsWith("e") || t == null || p?.size != 2) null else Triple(t, p[0].toLongOrNull() ?: 0L, p[1])
}

/** کار روزانه: گزارش شبانه و پشتیبان هفتگی */
class DailyWorker(c: Context, p: WorkerParameters) : Worker(c, p) {
    override fun doWork(): Result {
        val c = applicationContext
        val sp = Meta.sp(c)
        if (sp.getBoolean("nightly", false)) {
            val today = History.today(c)
            notify(c, 7002, "گزارش امشب", "${today.size} واریز، جمع ${money(c, today.sumOf { it.second })} ریال")
        }
        val folder = sp.getString("folder", null)
        if (folder != null && System.currentTimeMillis() - sp.getLong("lastbak", 0) >= 7 * 86_400_000L) runCatching {
            val tree = Uri.parse(folder)
            val dir = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
            val name = "kingwallet-" + Fa.date(System.currentTimeMillis()).replace('/', '-') + ".bak"
            val file = DocumentsContract.createDocument(c.contentResolver, dir, "application/octet-stream", name)!!
            c.contentResolver.openOutputStream(file)!!.use { it.write(Backup.make(c, Crypto.dec(sp.getString("bakpass", "")!!))) }
            sp.edit().putLong("lastbak", System.currentTimeMillis()).apply()
        }.onFailure { notify(c, 7003, "پشتیبان خودکار انجام نشد", "پوشه را دوباره انتخاب کنید") }
        return Result.success()
    }

    companion object {
        fun schedule(c: Context) {
            val now = java.time.LocalDateTime.now()
            var at = now.toLocalDate().atTime(22, 0)
            if (!at.isAfter(now)) at = at.plusDays(1)
            val req = PeriodicWorkRequestBuilder<DailyWorker>(24, TimeUnit.HOURS)
                .setInitialDelay(java.time.Duration.between(now, at).toMinutes(), TimeUnit.MINUTES).build()
            WorkManager.getInstance(c).enqueueUniquePeriodicWork("daily", ExistingPeriodicWorkPolicy.KEEP, req)
        }
        fun notify(c: Context, id: Int, title: String, text: String) {
            val nm = c.getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel("daily", "گزارش و پشتیبان", NotificationManager.IMPORTANCE_DEFAULT))
            nm.notify(id, android.app.Notification.Builder(c, "daily").setSmallIcon(R.drawable.ic_notify).setContentTitle(title).setContentText(text).build())
        }
    }
}

class PlusActivity : Activity() {
    override fun onCreate(state: Bundle?) { super.onCreate(state); draw() }

    private fun toast(t: String) = Toast.makeText(this, t, Toast.LENGTH_LONG).show()

    private fun draw() {
        val ui = Ui(this); val (page, root) = ui.page(); setContentView(page)
        val sp = Meta.sp(this)
        val all = History.all(this)
        fun month(back: Int) = jMonth(back).let { key -> all.filter { Fa.date(it.first).startsWith(key) }.sumOf { it.second } }
        fun check(c: android.widget.LinearLayout, title: String, key: String) = c.addView(CheckBox(this).apply {
            text = title; isChecked = sp.getBoolean(key, false)
            setOnCheckedChangeListener { _, v -> sp.edit().putBoolean(key, v).apply() }
        })

        ui.card(root).also { c ->
            c.addView(ui.tv("مقایسه‌ی ماه‌ها", true))
            val now = month(0); val old = month(1)
            c.addView(ui.tv("این ماه: ${money(this, now)}\nماه قبل: ${money(this, old)}"))
            if (old > 0 && !Prefs.hideAmounts(this)) c.addView(ui.tv("تغییر: ${(now - old) * 100 / old}٪"))
        }
        ui.card(root).also { c ->
            val key = jMonth(0)
            val list = expenses(this).filter { Fa.date(it.first).startsWith(key) }.sortedByDescending { it.first }
            val spent = list.sumOf { it.second }
            c.addView(ui.tv("هزینه‌ها و سود این ماه", true))
            c.addView(ui.tv("هزینه: ${money(this, spent)}\nسود خالص: ${money(this, month(0) - spent)} ریال"))
            val title = ui.et("عنوان هزینه"); val amount = ui.et("مبلغ (ریال)")
            c.addView(title); c.addView(amount)
            c.addView(ui.btn("ثبت هزینه") {
                val v = Neon.latin(amount.text.toString()).filter { it.isDigit() }.take(13).toLongOrNull()
                if (v == null) toast("مبلغ را وارد کنید") else { sp.edit().putString("e${System.currentTimeMillis()}", "$v|${title.text}").apply(); draw() }
            })
            list.forEach { (t, v, name) ->
                c.addView(ui.btn("${Fa.date(t)} · $name · ${money(this, v)}") {
                    AlertDialog.Builder(this).setMessage("این هزینه حذف شود؟").setNegativeButton("نه", null)
                        .setPositiveButton("حذف") { _, _ -> sp.edit().remove("e$t").apply(); draw() }.show()
                })
            }
        }
        ui.card(root).also { c ->
            c.addView(ui.tv("دفتر مشتری (از روی یادداشت واریزها)", true))
            val customers = all.groupBy { sp.getString("n${it.first}", "").orEmpty().trim() }.filterKeys { it.isNotEmpty() }
            if (customers.isEmpty()) c.addView(ui.tv("در گزارش ماهانه روی واریز بزنید و اسم مشتری را بنویسید."))
            customers.entries.sortedByDescending { e -> e.value.sumOf { it.second } }.forEach { (name, l) ->
                c.addView(ui.tv("$name: ${money(this, l.sumOf { it.second })} · آخرین خرید ${Fa.date(l.maxOf { it.first })}"))
            }
        }
        ui.card(root).also { c ->
            c.addView(ui.tv("رسید تصویری (۲۰ واریز آخر)", true))
            all.takeLast(20).asReversed().forEach { (t, v) -> c.addView(ui.btn("${Fa.stamp(t)} · ${money(this, v)}") { share(t, v) }) }
        }
        ui.card(root).also { c ->
            c.addView(ui.tv("اعلان و صدا", true))
            check(c, "گوینده فقط واریزهای بزرگ را بخواند", "voice_big")
            check(c, "گزارش شبانه (حدود ساعت ۲۲)", "nightly")
            c.addView(ui.btn("تست اعلان قطع") {
                if (!getSystemService(NotificationManager::class.java).areNotificationsEnabled()) toast("اعلان برنامه در تنظیمات گوشی خاموش است")
                else Alert.down(this, "این فقط آزمایش است")
            })
        }
        ui.card(root).also { c ->
            c.addView(ui.tv("پشتیبان خودکار هفتگی", true))
            c.addView(ui.tv(if (sp.getString("folder", null) == null) "خاموش" else "روشن"))
            val pass = ui.et("رمز پشتیبان (حداقل ۶ حرف)")
            c.addView(pass)
            c.addView(ui.btn("انتخاب پوشه و روشن کردن") {
                if (pass.text.length < 6) toast("رمز کوتاه است")
                else { sp.edit().putString("bakpass", Crypto.enc(pass.text.toString())).apply(); startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), 5) }
            })
            c.addView(ui.btn("خاموش کردن") { sp.edit().remove("folder").remove("bakpass").apply(); draw() })
        }
    }

    private fun share(t: Long, v: Long) {
        val bmp = Bitmap.createBitmap(1080, 1080, Bitmap.Config.ARGB_8888)
        val cv = Canvas(bmp); cv.drawColor(0xFF03040A.toInt())
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
        p.style = Paint.Style.STROKE; p.strokeWidth = 8f; p.color = Neon.PURPLE; cv.drawRoundRect(40f, 40f, 1040f, 1040f, 48f, 48f, p); p.style = Paint.Style.FILL
        fun line(s: String, y: Float, size: Float, color: Int) { p.textSize = size; p.color = color; cv.drawText(s, 540f, y, p) }
        line("کینگ ولت پیامک", 220f, 64f, Neon.CYAN)
        line("رسید واریز", 340f, 48f, Color.WHITE)
        line("${"%,d".format(v)} ریال", 560f, 92f, Color.WHITE)
        line(Fa.stamp(t), 700f, 48f, Color.WHITE)
        line(Meta.sp(this).getString("n$t", "").orEmpty().take(40), 820f, 48f, Neon.CYAN)
        val file = File(cacheDir, "receipt.png")
        file.outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
        val uri = FileProvider.getUriForFile(this, "$packageName.files", file)
        val send = Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        send.clipData = android.content.ClipData.newRawUri("", uri)
        startActivity(Intent.createChooser(send, "ارسال رسید"))
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        val uri = data?.data ?: return
        if (code != 5 || result != RESULT_OK) return
        contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        Meta.sp(this).edit().putString("folder", uri.toString()).putLong("lastbak", 0).apply()
        DailyWorker.schedule(this); draw()
        toast("روشن شد؛ اولین پشتیبان در اجرای شبانه‌ی بعدی ساخته می‌شود")
    }
}
