package ir.kingsms.connect

/** اتصال مستقیم به وب‌هوک SMS2Telegram ربات: https://…/api/public/s2t/<id>?k=<راز> */
object Hook {
    private val re = Regex("^(https://[^?#]+/api/public/s2t/[0-9a-fA-F-]{36})\\?k=([A-Za-z0-9_-]{16,})$")
    /** فاصله‌هایی که هنگام کپی داخل لینک می‌افتند حذف می‌شوند */
    fun parse(text: String): Pair<String, String>? =
        re.find(text.filterNot { it.isWhitespace() })?.let { it.groupValues[1] to it.groupValues[2] }
    fun isHook(server: String) = "/api/public/s2t/" in server
}
