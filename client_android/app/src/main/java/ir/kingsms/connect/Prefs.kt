package ir.kingsms.connect

import android.content.Context

/** تنظیمات محلی؛ توکن دستگاه رمزنگاری‌شده با Keystore ذخیره می‌شود. */
object Prefs {
    internal fun sp(c: Context) = c.getSharedPreferences("king", Context.MODE_PRIVATE)
    fun server(c: Context) = sp(c).getString("server", "") ?: ""
    fun setServer(c: Context, v: String) = sp(c).edit().putString("server", v.trim().trimEnd('/')).apply()
    fun token(c: Context): String? = sp(c).getString("token", null)?.let { runCatching { Crypto.dec(it) }.getOrNull() }
    fun setToken(c: Context, v: String) = sp(c).edit().putString("token", Crypto.enc(v)).putBoolean("revoked", false).apply()
    fun revoked(c: Context) = sp(c).getBoolean("revoked", false)
    fun setRevoked(c: Context, v: Boolean) = sp(c).edit().putBoolean("revoked", v).apply()
    fun senders(c: Context): Set<String> = sp(c).getStringSet("senders", emptySet()) ?: emptySet()
    fun setSenders(c: Context, s: Collection<String>) = sp(c).edit().putStringSet("senders", s.map { it.uppercase() }.toSet()).apply()
    fun notifPackages(c: Context): Set<String> = sp(c).getStringSet("notif_pkgs", emptySet()) ?: emptySet()
    fun setNotifPackages(c: Context, s: Collection<String>) = sp(c).edit().putStringSet("notif_pkgs", s.toSet()).apply()
    fun deviceName(c: Context) = sp(c).getString("name", android.os.Build.MODEL) ?: "android"
    fun setDeviceName(c: Context, v: String) = sp(c).edit().putString("name", v).apply()
    fun bot(c: Context) = sp(c).getString("bot", "") ?: ""
    fun setBot(c: Context, v: String) = sp(c).edit().putString("bot", v).apply()
    fun lastSync(c: Context) = sp(c).getLong("last_sync", 0)
    fun setLastSync(c: Context) = sp(c).edit().putLong("last_sync", System.currentTimeMillis()).apply()
    fun sound(c: Context) = sp(c).getBoolean("sound", true)
    fun setSound(c: Context, v: Boolean) = sp(c).edit().putBoolean("sound", v).apply()
    fun hideAmounts(c: Context) = sp(c).getBoolean("hide_amounts", false)
    fun setHideAmounts(c: Context, v: Boolean) = sp(c).edit().putBoolean("hide_amounts", v).apply()
    fun bigAmount(c: Context) = sp(c).getLong("big_amount", SoundLogic.DEFAULT_BIG)
    fun setBigAmount(c: Context, v: Long) = sp(c).edit().putLong("big_amount", v).apply()
    fun notify(c: Context) = sp(c).getBoolean("notify", true)
    fun setNotify(c: Context, v: Boolean) = sp(c).edit().putBoolean("notify", v).apply()
    fun keepAlive(c: Context) = sp(c).getBoolean("keep_alive", false)
    fun setKeepAlive(c: Context, v: Boolean) = sp(c).edit().putBoolean("keep_alive", v).apply()
    fun lastBackfill(c: Context) = sp(c).getLong("last_backfill", 0)
    fun setLastBackfill(c: Context, v: Long) = sp(c).edit().putLong("last_backfill", v).apply()
    fun updateRequired(c: Context) = sp(c).getBoolean("update_required", false)
    fun setUpdateRequired(c: Context, v: Boolean) = sp(c).edit().putBoolean("update_required", v).apply()
    fun lastError(c: Context) = sp(c).getString("last_err", "") ?: ""
    fun setLastError(c: Context, v: String) = sp(c).edit().putString("last_err", v).apply()

    // ---- زبان و تم ----
    fun lang(c: Context): String = if (sp(c).getString("lang", "fa") == "en") "en" else "fa"
    fun setLang(c: Context, v: String) = sp(c).edit().putString("lang", if (v == "en") "en" else "fa").apply()
    fun theme(c: Context): String { val t = sp(c).getString("theme", "system") ?: "system"; return if (t == "light" || t == "dark") t else "system" }
    fun setTheme(c: Context, v: String) = sp(c).edit().putString("theme", if (v == "light" || v == "dark") v else "system").apply()

    // ---- شروع/توقف دریافت ----
    fun receiving(c: Context) = sp(c).getBoolean("receiving", true)
    fun setReceiving(c: Context, v: Boolean) = sp(c).edit().putBoolean("receiving", v).apply()

    // ---- رضایت‌نامه (نسخه‌ی پذیرفته‌شده) ----
    const val CONSENT_VERSION = 2
    fun consentVersion(c: Context) = sp(c).getInt("consent_version", 0)
    fun setConsentVersion(c: Context, v: Int) = sp(c).edit().putInt("consent_version", v).apply()
    /** تا رضایت‌نامه‌ی همین نسخه پذیرفته نشده، هیچ پیامکی دریافت/ارسال نمی‌شود. */
    fun consented(c: Context) = consentVersion(c) == CONSENT_VERSION

    // ---- سرویس پایدار: ضربان آخرین tick و آخرین هشدار توقف ----
    fun keepAliveBeat(c: Context) = sp(c).getLong("keepalive_beat", 0)
    fun setKeepAliveBeat(c: Context, v: Long) = sp(c).edit().putLong("keepalive_beat", v).apply()
    fun svcAlertAt(c: Context) = sp(c).getLong("svc_alert_at", 0)
    fun setSvcAlertAt(c: Context, v: Long) = sp(c).edit().putLong("svc_alert_at", v).apply()

    // ---- اعلان‌ها ----
    fun queueThreshold(c: Context) = sp(c).getInt("queue_threshold", EdgeLogic.DEFAULT_QUEUE_THRESHOLD)
    fun setQueueThreshold(c: Context, v: Int) = sp(c).edit().putInt("queue_threshold", v).apply()
    fun queueAlerted(c: Context) = sp(c).getBoolean("queue_alerted", false)
    fun setQueueAlerted(c: Context, v: Boolean) = sp(c).edit().putBoolean("queue_alerted", v).apply()
    /** آخرین وضعیت شبکه‌ی اعلام‌شده: -1 نامعلوم، 0 قطع، 1 وصل */
    fun netState(c: Context) = sp(c).getInt("net_state", -1)
    fun setNetState(c: Context, v: Int) = sp(c).edit().putInt("net_state", v).apply()
    fun recvPending(c: Context) = sp(c).getInt("recv_pending", 0)
    fun setRecvPending(c: Context, v: Int) = sp(c).edit().putInt("recv_pending", v).apply()
    fun recvLastNotify(c: Context) = sp(c).getLong("recv_last_notify", 0)
    fun setRecvLastNotify(c: Context, v: Long) = sp(c).edit().putLong("recv_last_notify", v).apply()

    // ---- اطلاع از نسخه‌ی جدید (پاسخ heartbeat) ----
    fun updateAvailable(c: Context) = sp(c).getBoolean("update_available", false)
    fun latestVersion(c: Context) = sp(c).getString("latest_version", "") ?: ""
    fun updateUrl(c: Context) = sp(c).getString("update_url", "") ?: ""
    fun setUpdateInfo(c: Context, available: Boolean, version: String, url: String) =
        sp(c).edit().putBoolean("update_available", available).putString("latest_version", version.take(40)).putString("update_url", url).apply()
}
