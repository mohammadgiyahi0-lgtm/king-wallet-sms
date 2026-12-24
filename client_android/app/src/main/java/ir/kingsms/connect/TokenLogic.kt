package ir.kingsms.connect

/**
 * تصمیم‌گیری درباره‌ی پاسخ احراز هویت سرور (منطق خالص؛ هم‌ارز client_windows/token_logic.py).
 * سرور با device_token_max_age_days توکن را در ۸۰٪ عمر با token_rotate_due اعلام می‌کند و بعد از انقضا تا ۷ روز فقط /rotate را می‌پذیرد.
 */
object TokenLogic {
    enum class Action { OK, ROTATE, REVOKED }

    /** code = -1 یعنی خطای شبکه (هیچ‌چیز تغییر نمی‌کند). */
    fun decide(code: Int, body: Map<String, Any?>?): Action = when {
        code == 401 -> if (body?.get("error") == "token_expired") Action.ROTATE else Action.REVOKED
        code == 200 && body?.get("token_rotate_due") == true -> Action.ROTATE
        else -> Action.OK
    }

    sealed class Rotation {
        data class Token(val value: String) : Rotation()
        /** سرور ۴۰۱ داد: مهلت تمام شده یا دسترسی لغو شده → جفت‌سازی دوباره */
        object Revoked : Rotation()
        /** خطای موقت (شبکه/سرور): بعداً دوباره */
        object Failed : Rotation()
    }

    fun rotateResult(code: Int, body: Map<String, Any?>?): Rotation {
        val t = body?.get("token")
        return when {
            code == 200 && t is String && t.length >= 16 -> Rotation.Token(t)
            code == 401 -> Rotation.Revoked
            else -> Rotation.Failed
        }
    }
}
