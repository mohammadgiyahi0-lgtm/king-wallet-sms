package ir.kingsms.connect

/** منطق خالص «اعلان برنامه‌ی بانک» (بدون وابستگی به اندروید؛ تست‌پذیر). */
object NotifLogic {
    private val PKG = Regex("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z0-9_]+)+$")
    const val MAX_PKGS = 10

    /** نام بسته‌های اندروید را از متن کاربر درمی‌آورد؛ نامعتبرها و موارد بیش از سقف دور ریخته می‌شوند. */
    fun parsePackages(raw: String): Set<String> =
        raw.split(',', '،', ';', '\n', ' ').map { it.trim() }.filter { it.length <= 80 && PKG.matches(it) }.take(MAX_PKGS).toSet()

    /** نام «فرستنده»ی مجازی؛ مدیر همین نام را در پنل به فرستنده‌های مجاز اضافه می‌کند (حداکثر ۳۲ نویسه). */
    fun senderFor(pkg: String) = "APP-" + pkg.uppercase().take(28)

    /** عنوان و متن اعلان را یکی می‌کند (بدون تکرار)؛ خالی → null. */
    fun body(title: String?, text: String?, big: String?): String? {
        val parts = LinkedHashSet<String>()
        for (p in listOf(title, if (!big.isNullOrBlank()) big else text)) { val t = p?.trim().orEmpty(); if (t.isNotEmpty()) parts.add(t) }
        return parts.joinToString(" — ").take(1000).ifBlank { null }
    }

    /** اعلان‌ها هنگام به‌روزرسانی دوباره می‌آیند؛ همان متن در این بازه تکراری حساب می‌شود. */
    fun isDuplicate(seen: MutableMap<String, Long>, key: String, now: Long, windowMs: Long = 60_000): Boolean {
        val last = seen[key]
        if (last != null && now - last < windowMs) return true
        seen[key] = now
        return false
    }
}
