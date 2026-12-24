package ir.kingsms.connect

import java.net.URI

/** منطق خالص (بدون وابستگی به Android) برای تشخیص لبه‌ی رویدادها؛ با JUnit ساده تست می‌شود. */
object EdgeLogic {
    const val DEFAULT_QUEUE_THRESHOLD = 100
    const val MAX_QUEUE_THRESHOLD = 100_000

    data class QueueDecision(val alerted: Boolean, val notify: Boolean)

    /** سطح بازنشانی هشدار (هیسترزیس): ۸۰٪ آستانه؛ همیشه کوچک‌تر از آستانه. */
    fun resetLevel(threshold: Int): Int = (threshold.coerceAtLeast(1).toLong() * 4 / 5).toInt()

    /** فقط هنگام «عبور» از آستانه یک‌بار اعلان؛ تا پایین‌آمدن به سطح بازنشانی دوباره اعلان نمی‌شود. */
    fun queue(size: Int, threshold: Int, alerted: Boolean): QueueDecision {
        val t = threshold.coerceAtLeast(1)
        return when {
            !alerted && size >= t -> QueueDecision(alerted = true, notify = true)
            alerted && size <= resetLevel(t) -> QueueDecision(alerted = false, notify = false)
            else -> QueueDecision(alerted, false)
        }
    }

    enum class NetEvent { NONE, LOST, RESTORED }
    data class NetDecision(val online: Boolean, val event: NetEvent)

    /** prevOnline == null یعنی هنوز وضعیتی ثبت نشده (فرض: وصل). */
    fun net(prevOnline: Boolean?, nowOnline: Boolean): NetDecision {
        val prev = prevOnline ?: true
        val ev = when {
            prev && !nowOnline -> NetEvent.LOST
            !prev && nowOnline -> NetEvent.RESTORED
            else -> NetEvent.NONE
        }
        return NetDecision(nowOnline, ev)
    }

    fun netFromState(state: Int): Boolean? = when (state) { 1 -> true; 0 -> false; else -> null }

    /** محدودسازی نرخ اعلان؛ اگر ساعت گوشی عقب رفته باشد هم اجازه می‌دهد. */
    fun rateAllow(lastAt: Long, now: Long, minGapMs: Long): Boolean = lastAt <= 0L || now < lastAt || now - lastAt >= minGapMs

    /** فاصله‌ی heartbeat که به سرور گزارش می‌شود (سرور آستانه‌ی آفلاین را از همین می‌سازد). */
    fun heartbeatInterval(keepAlive: Boolean): Int = if (keepAlive) 300 else 900

    /** فقط آدرس https معتبر (برای دکمه‌ی به‌روزرسانی)؛ در غیر این صورت null. */
    fun safeHttpsUrl(s: String?): String? {
        val u = s?.trim() ?: return null
        if (u.isEmpty() || u.length > 2048 || u.any { it.isWhitespace() || it.isISOControl() }) return null
        return try {
            val uri = URI(u)
            if (uri.scheme.equals("https", ignoreCase = true) && !uri.host.isNullOrEmpty()) u else null
        } catch (e: Exception) { null }
    }

    /** آستانه‌ی صف از ورودی کاربر: عدد صحیح ۱ تا MAX یا null. */
    fun parseThreshold(s: String): Int? {
        val n = s.trim().toIntOrNull() ?: return null
        return if (n in 1..MAX_QUEUE_THRESHOLD) n else null
    }

    /** جداکننده‌ی هزارگان (۱۲۳۴۵۶ ← 123,456). */
    fun thousands(n: Long): String {
        val d = n.toString().removePrefix("-")
        val sb = StringBuilder()
        d.forEachIndexed { i, ch -> if (i > 0 && (d.length - i) % 3 == 0) sb.append(','); sb.append(ch) }
        return (if (n < 0) "-" else "") + sb.toString()
    }
}
