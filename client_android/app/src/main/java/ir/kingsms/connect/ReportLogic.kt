package ir.kingsms.connect

/**
 * منطق خالص صفحه‌ی گزارش (هم‌ارز client_windows/report_logic.py): مسیر درخواست و تفسیر امن پاسخ GET /report.
 * ورودی به‌صورت Map/List است (تبدیل JSONObject در [Json] انجام می‌شود) تا بدون Android تست شود.
 */
object ReportLogic {
    val RANGES = listOf("today", "yesterday", "7d", "30d")
    val TOTAL_KEYS = listOf("received", "confirmed", "needs_review", "rejected", "duplicate", "error", "confirmed_amount")

    data class Day(val date: String, val received: Long, val confirmed: Long, val needsReview: Long)
    data class Report(
        val shop: String, val range: String, val from: String, val to: String,
        val totals: Map<String, Long>, val daily: List<Day>, val queue: Long, val lastSeen: String,
    )

    sealed class Result {
        data class Ok(val report: Report) : Result()
        /** kind: offline | unauthorized | http_error | bad_response */
        data class Err(val kind: String, val status: Int = 0) : Result()
    }

    fun path(range: String): String {
        require(range in RANGES) { "bad range" }
        return "/report?range=$range"
    }

    private fun long(v: Any?): Long = when (v) {
        is Number -> if (v.toDouble().isFinite()) v.toLong() else 0L
        is String -> v.trim().toDoubleOrNull()?.takeIf { it.isFinite() }?.toLong() ?: 0L
        else -> 0L
    }

    private fun str(v: Any?, max: Int): String = (v as? String ?: v?.toString() ?: "").take(max)

    /** code: کد HTTP (‎-1 = خطای شبکه). */
    fun interpret(code: Int, body: Map<String, Any?>?): Result {
        if (code == -1) return Result.Err("offline")
        if (code == 401) return Result.Err("unauthorized")
        if (code != 200) return Result.Err("http_error", code)
        if (body == null || body["ok"] != true) return Result.Err("bad_response")
        @Suppress("UNCHECKED_CAST")
        val tot = body["totals"] as? Map<String, Any?> ?: return Result.Err("bad_response")
        val totals = TOTAL_KEYS.associateWith { long(tot[it]) }
        val daily = (body["daily"] as? List<*>).orEmpty().mapNotNull { d ->
            (d as? Map<*, *>)?.let {
                Day(str(it["date"], 10), long(it["received"]), long(it["confirmed"]), long(it["needs_review"]))
            }
        }
        val dev = body["device"] as? Map<*, *>
        // from/to سرور ISO به UTC است (شروع روز تهران = ۲۰:۳۰ روز قبل)؛ برای نمایش، تاریخ‌های تهرانِ ردیف‌های روزانه معتبرترند.
        val from = daily.firstOrNull()?.date?.takeIf { it.isNotEmpty() } ?: str(body["from"], 10)
        val to = daily.lastOrNull()?.date?.takeIf { it.isNotEmpty() } ?: str(body["to"], 10)
        return Result.Ok(Report(
            shop = str(body["shop_name"], 80), range = str(body["range"], 10), from = from, to = to,
            totals = totals, daily = daily, queue = long(dev?.get("queue_size")), lastSeen = str(dev?.get("last_seen_at"), 40),
        ))
    }
}
