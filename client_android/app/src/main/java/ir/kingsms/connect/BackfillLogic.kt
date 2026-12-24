package ir.kingsms.connect

/** انتخاب بازه‌ی «بازیابی از صندوق پیامک» (منطق خالص). فقط مقادیر مجاز پذیرفته می‌شوند تا بازه‌ی نامعقول خوانده نشود. */
object BackfillLogic {
    val DAYS = listOf(1, 7, 30)
    const val DAY_MS = 86_400_000L

    fun valid(days: Int) = days in DAYS

    /** زمان شروع (میلی‌ثانیه). days نامعتبر → IllegalArgumentException. */
    fun since(nowMs: Long, days: Int): Long {
        require(valid(days)) { "bad days" }
        return nowMs - days * DAY_MS
    }

    /**
     * نقطه‌ی بازیابی خودکار هرگز عقب نمی‌رود؛ ولی بازیابی دستیِ بازه‌ی بلندتر باید بتواند از نقطه‌ی ذخیره‌شده عقب‌تر بخواند
     * (تکراری‌ها با شناسه‌ی یکتا حذف می‌شوند)، پس نقطه‌ی ذخیره‌شده فقط جلو می‌رود: max(قبلی، جدیدترین پیامک دیده‌شده).
     */
    fun nextCheckpoint(saved: Long, newestSeen: Long) = maxOf(saved, newestSeen)
}
