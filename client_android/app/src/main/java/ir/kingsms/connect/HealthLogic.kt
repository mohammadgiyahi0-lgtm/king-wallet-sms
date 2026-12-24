package ir.kingsms.connect

/**
 * نگهبان سلامت گوشی (منطق خالص، هم‌قاعده با سرور: supabase/.../health.ts).
 * null = «نمی‌دانم» و هرگز مشکل حساب نمی‌شود.
 */
data class HealthSnapshot(
    val battery: Int?, val charging: Boolean?, val net: Boolean?,
    val smsPerm: Boolean?, val batteryOpt: Boolean?, val notifPerm: Boolean?,
)

object HealthLogic {
    enum class Level { OK, WARN, BAD }
    /** ترتیب = اولویت نمایش؛ کلید رشته = "hi_" + name */
    enum class Issue(val key: String) {
        NO_SMS_PERM("hi_no_sms_perm"), NO_NET("hi_no_net"), BATTERY_CRITICAL("hi_battery_critical"),
        BATTERY_LOW("hi_battery_low"), BATTERY_OPT("hi_battery_opt"), NO_NOTIF_PERM("hi_no_notif_perm"),
    }

    fun issues(h: HealthSnapshot): List<Issue> {
        val bad = ArrayList<Issue>(); val warn = ArrayList<Issue>()
        if (h.smsPerm == false) bad += Issue.NO_SMS_PERM
        if (h.net == false) bad += Issue.NO_NET
        val b = h.battery
        if (b != null && h.charging != true) { if (b <= 5) bad += Issue.BATTERY_CRITICAL else if (b <= 15) warn += Issue.BATTERY_LOW }
        if (h.batteryOpt == true) warn += Issue.BATTERY_OPT
        if (h.notifPerm == false) warn += Issue.NO_NOTIF_PERM
        return bad + warn
    }

    fun level(i: List<Issue>): Level = when {
        i.any { it == Issue.NO_SMS_PERM || it == Issue.NO_NET || it == Issue.BATTERY_CRITICAL } -> Level.BAD
        i.isNotEmpty() -> Level.WARN
        else -> Level.OK
    }

    /** بدنه‌ی فیلد health در heartbeat (کلیدهای سرور: battery, charging, net, sms_perm, battery_opt, notif_perm). null ها حذف می‌شوند. */
    fun toMap(h: HealthSnapshot): Map<String, Any> = buildMap {
        h.battery?.let { put("battery", it.coerceIn(0, 100)) }; h.charging?.let { put("charging", it) }; h.net?.let { put("net", it) }
        h.smsPerm?.let { put("sms_perm", it) }; h.batteryOpt?.let { put("battery_opt", it) }; h.notifPerm?.let { put("notif_perm", it) }
    }
}
