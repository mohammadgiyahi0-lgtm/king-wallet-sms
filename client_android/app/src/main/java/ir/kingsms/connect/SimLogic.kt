package ir.kingsms.connect

/** منطق خالص سیم‌کارت (بدون وابستگی به اندروید؛ تست‌پذیر). */
object SimLogic {
    /** اندیس فیزیکی سیم (۰ یا ۱) → شماره‌ی ۱ یا ۲؛ هر مقدار دیگر (اسلات سوم، نامشخص، −۱) → null. */
    fun slotNumber(simSlotIndex: Int): Int? = if (simSlotIndex == 0 || simSlotIndex == 1) simSlotIndex + 1 else null
}
