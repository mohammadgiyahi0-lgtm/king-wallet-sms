package ir.kingsms.connect

/** بررسی رسید فقط با پیامک واقعی بانک. منطق خالص تا بعداً ربات هم از همین استفاده کند. */
object ReceiptCheck {
    enum class Result { APPROVE, REJECT, MANUAL }
    class Verdict(val result: Result, val reason: String, val deposit: Long? = null)

    /** deposits = (زمان، ریال)؛ used = واریزهایی که قبلاً برای رسیدی مصرف شده‌اند؛ at = ساعت روی رسید */
    fun check(amount: Long, at: Long, deposits: List<Pair<Long, Long>>, used: Set<Long>): Verdict {
        if (amount <= 0) return Verdict(Result.REJECT, "مبلغ نامعتبر است")
        val same = deposits.filter { it.second == amount && kotlin.math.abs(it.first - at) <= 30 * 60_000L }
        val free = same.filter { it.first !in used }
        return when {
            same.isEmpty() -> Verdict(Result.REJECT, "پیامک واریزی با این مبلغ در نیم ساعتِ قبل یا بعد از ساعت رسید نیامده است")
            free.isEmpty() -> Verdict(Result.REJECT, "این واریز قبلاً برای یک رسید دیگر تأیید شده (رسید تکراری)")
            free.size > 1 -> Verdict(Result.MANUAL, "چند واریز هم‌مبلغ هست؛ خودتان بررسی کنید")
            else -> Verdict(Result.APPROVE, "پیامک بانک با مبلغ و ساعت رسید می‌خواند", free[0].first)
        }
    }
}
