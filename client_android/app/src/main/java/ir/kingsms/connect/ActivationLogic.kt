package ir.kingsms.connect

/**
 * منطق خالص قفل و فعال‌سازی (هم‌ارز client_windows/activation_logic.py):
 * تا کد فعال‌سازیِ ساخته‌ی ربات وارد نشده، دریافت پیامک و ارسال هیچ‌کاری نمی‌کنند.
 */
object ActivationLogic {
    /** فقط دستگاه فعال‌شده و لغو‌نشده اجازه‌ی دریافت/ارسال دارد. */
    fun canReceive(hasToken: Boolean, revoked: Boolean) = hasToken && !revoked

    /** خطای سرور → کلید متن قابل‌فهم برای کاربر (متن خام سرور هرگز نمایش داده نمی‌شود). */
    fun errorKey(err: String?): String = when (err) {
        "invalid_or_expired_code", "bad_request" -> "pair_err_code"
        "shop_inactive" -> "pair_err_shop"
        "rate_limited" -> "pair_err_rate"
        else -> "pair_err_other"
    }

    data class Bot(val name: String, val username: String)

    private val USER = Regex("^[A-Za-z0-9_]{5,32}$")

    /** پاسخ /pair: bot={name,username}. مقدار نامعتبر/ناموجود نادیده گرفته می‌شود و طول‌ها محدود می‌شوند. */
    fun parseBot(body: Map<String, Any?>?): Bot? {
        val b = body?.get("bot") as? Map<*, *> ?: return null
        val name = (b["name"] as? String).orEmpty().filter { it >= ' ' }.take(60)
        val user = (b["username"] as? String).orEmpty().let { if (USER.matches(it)) it else "" }
        return if (name.isEmpty() && user.isEmpty()) null else Bot(name, user)
    }

    fun label(bot: Bot): String = listOf(bot.name.takeIf { it.isNotEmpty() }, bot.username.takeIf { it.isNotEmpty() }?.let { "@$it" }).filterNotNull().joinToString(" ")

    // ---- لینک/QR فعال‌سازی: kingsms://pair?server=https://…&code=KS-XXXX-XXXX-XXXX ----
    data class PairLink(val server: String, val code: String)

    private val SERVER = Regex("^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?(/[A-Za-z0-9._~/-]*)?$")
    private val CODE = Regex("^[A-Z0-9]{6,20}$")

    /** فقط https، بدون نام‌کاربری/@، کد فقط حروف/ارقام؛ هر چیز دیگر null. server خالی = همان سرور تنظیم‌شده‌ی برنامه. */
    fun parsePairUri(txt: String?): PairLink? {
        val t = txt?.trim() ?: return null
        if (!t.startsWith("kingsms://pair?", ignoreCase = true)) return null
        val q = t.substring(t.indexOf('?') + 1).split('&').mapNotNull {
            val i = it.indexOf('='); if (i <= 0) null else it.substring(0, i) to runCatching { java.net.URLDecoder.decode(it.substring(i + 1), "UTF-8") }.getOrNull()
        }.toMap()
        val code = (q["code"] ?: return null).replace("-", "").replace(" ", "").uppercase()
        if (!CODE.matches(code)) return null
        val server = (q["server"] ?: "").trim().trimEnd('/')
        if (server.isNotEmpty() && !SERVER.matches(server)) return null
        return PairLink(server, code)
    }

    /** «کد اتصال» تک‌رشته‌ای که ربات می‌دهد (مثل توکن ربات): KSC1. + base64url(آدرس سرور|کد). آدرس سرور داخل خود کد است؛ لینک نیست. هر چیز نامعتبر null. */
    fun parseConnectCode(txt: String?): PairLink? {
        val t = txt?.trim() ?: return null
        if (!t.startsWith("KSC1.")) return null
        val raw = runCatching { String(java.util.Base64.getUrlDecoder().decode(t.substring(5)), Charsets.UTF_8) }.getOrNull() ?: return null
        val i = raw.indexOf('|'); if (i <= 0) return null
        val server = raw.substring(0, i).trim().trimEnd('/')
        val code = raw.substring(i + 1).replace("-", "").replace(" ", "").uppercase()
        if (!SERVER.matches(server) || !CODE.matches(code)) return null
        return PairLink(server, code)
    }

    /** میزبان برای نمایش در پنجره‌ی تأیید. */
    fun hostOf(server: String): String = server.removePrefix("https://").substringBefore('/')
}
