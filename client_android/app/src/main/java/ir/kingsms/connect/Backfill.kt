package ir.kingsms.connect

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.provider.Telephony
import androidx.core.content.ContextCompat
import java.time.Instant

/**
 * بازیابی پیامک‌هایی که Receiver آن‌ها را نگرفته (گوشی خاموش بوده، برنامه کشته شده بوده، مجوز بعداً داده شده، ...).
 * صندوق پیامک گوشی را از [sinceMillis] به بعد می‌خواند و فقط پیامک فرستنده‌های مجاز را وارد صف می‌کند.
 * تکراری‌ها خودکار حذف می‌شوند (شناسه یکتا = هش فرستنده + زمان ارسال + متن) و سرور هم تکرار را می‌شناسد.
 */
object Backfill {
    fun run(ctx: Context, sinceMillis: Long): Int {
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_SMS) != PackageManager.PERMISSION_GRANTED) return 0
        val allowed = Prefs.senders(ctx)
        if (allowed.isEmpty()) return 0
        val db = Db.get(ctx)
        var added = 0
        var newest = sinceMillis
        ctx.contentResolver.query(
            Telephony.Sms.Inbox.CONTENT_URI,
            arrayOf(Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE, Telephony.Sms.DATE_SENT),
            "${Telephony.Sms.DATE} > ?", arrayOf(sinceMillis.toString()), "${Telephony.Sms.DATE} ASC",
        )?.use { c ->
            while (c.moveToNext()) {
                val date = c.getLong(2)
                newest = maxOf(newest, date)
                val sender = c.getString(0)?.trim()?.uppercase() ?: continue
                if (sender !in allowed) continue // پیامک شخصی هرگز خوانده/ذخیره نمی‌شود
                val sent = c.getLong(3)
                val ts = if (sent > 0) sent else date // DATE_SENT = زمان مرکز پیام، هم‌ارز با Receiver
                if (db.enqueue(sender, c.getString(1) ?: "", Instant.ofEpochMilli(ts).toString(), "phone")) added++
            }
        }
        Prefs.setLastBackfill(ctx, BackfillLogic.nextCheckpoint(Prefs.lastBackfill(ctx), newest)) // نقطه‌ی بازیابی هرگز عقب نمی‌رود
        return added
    }

    private val SERVICE = Regex("^(?:[A-Za-z][A-Za-z0-9 ._-]{1,31}|\\d{3,8})$") // فقط فرستنده‌ی سرویس؛ شماره موبایل افراد هرگز

    /** فرستنده‌های «سرویس» (حروفی/کدکوتاه) ۹۰ روز اخیر و تعداد پیام‌هایشان؛ فقط برای پیشنهاد به مدیر (بدون متن پیامک). */
    fun discover(ctx: Context): Map<String, Int> {
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_SMS) != PackageManager.PERMISSION_GRANTED) return emptyMap()
        val since = System.currentTimeMillis() - 90L * 86_400_000L
        val out = HashMap<String, Int>()
        ctx.contentResolver.query(Telephony.Sms.Inbox.CONTENT_URI, arrayOf(Telephony.Sms.ADDRESS), "${Telephony.Sms.DATE} > ?",
            arrayOf(since.toString()), "${Telephony.Sms.DATE} DESC LIMIT 3000")?.use { c ->
            while (c.moveToNext()) {
                val a = c.getString(0)?.trim() ?: continue
                if (SERVICE.matches(a)) out.merge(a.uppercase(), 1, Int::plus)
            }
        }
        return out
    }

    /** اجرای خودکار قبل از هر همگام‌سازی؛ اولین بار ۲۴ ساعت گذشته. */
    fun auto(ctx: Context): Int {
        val last = Prefs.lastBackfill(ctx)
        return run(ctx, if (last > 0) last else System.currentTimeMillis() - 24 * 3_600_000L)
    }
}
