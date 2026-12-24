package ir.kingsms.connect

/** منطق خالص صدای پرداخت و ویجت (بدون وابستگی به اندروید؛ تست‌پذیر). */
object SoundLogic {
    enum class Kind { PAY, BIG, ALERT }
    const val DEFAULT_BIG = 50_000_000L

    /** پاسخ سرور → کدام صدا؟ (null = بی‌صدا؛ تکراری/ثبت‌شده/ردشده صدا ندارند). نیازمند بررسی = هشدار؛ تأییدشده ≥ سقف = مبلغ بزرگ. */
    fun kind(status: String?, amount: Long, bigLimit: Long): Kind? = when (status) {
        "needs_review" -> Kind.ALERT
        "confirmed" -> if (bigLimit > 0 && amount >= bigLimit) Kind.BIG else Kind.PAY
        else -> null
    }

    /** مبلغ سقف از ورودی کاربر (ارقام فارسی/عربی/جداکننده مجاز)؛ نامعتبر → پیش‌فرض. */
    fun parseBig(raw: String): Long {
        val d = raw.map { when (it) { in '۰'..'۹' -> '0' + (it - '۰'); in '٠'..'٩' -> '0' + (it - '٠'); else -> it } }.filter { it.isDigit() }.take(13)
        return d.toString().toLongOrNull() ?: DEFAULT_BIG
    }
}

object WidgetLogic {
    /** ۰ = دریافت متوقف، ۱ = متصل/نامشخص، ۲ = آفلاین. netState: ‎−۱ نامشخص، ۰ قطع، ۱ وصل. */
    fun state(receiving: Boolean, netState: Int): Int = if (!receiving) 0 else if (netState == 0) 2 else 1
}
