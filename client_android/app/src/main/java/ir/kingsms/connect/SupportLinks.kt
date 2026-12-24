package ir.kingsms.connect

/** پیوندهای پشتیبانی (هم‌ارز client_windows/support_links.py). فقط شناسه‌ی معتبر تلگرام به آدرس تبدیل می‌شود. */
object SupportLinks {
    /** (کلید متن، شناسه‌ی تلگرام) */
    val LINKS = listOf(
        "support_admin" to "Kingadminvpnn",
        "support_shop" to "Kingvppnbot",
        "support_channel" to "kingvppnn",
        "support_bot2" to "KINGRobattbot",
    )
    private val OK = Regex("^[A-Za-z0-9_]{5,32}$")

    fun url(handle: String): String {
        val h = handle.removePrefix("@")
        require(OK.matches(h)) { "bad handle" }
        return "https://t.me/$h"
    }
}
