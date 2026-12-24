package ir.kingsms.connect

import android.content.Context
import androidx.work.*
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/** ارسال صف به سرور + heartbeat. با قطع اینترنت، صف حفظ و بعداً خودکار ارسال می‌شود. */
class SyncWorker(private val ctx: Context, p: WorkerParameters) : CoroutineWorker(ctx, p) {
    override suspend fun doWork(): Result {
        if (!Prefs.consented(ctx)) return Result.success() // بدون رضایت‌نامه هیچ‌چیز ارسال نمی‌شود
        val server = Prefs.server(ctx); val token = Prefs.token(ctx)
        if (server.isEmpty() || token == null || Prefs.revoked(ctx)) return Result.success()
        val db = Db.get(ctx)
        if (Prefs.receiving(ctx)) runCatching { Backfill.auto(ctx) } // پیامک‌های از دست‌رفته‌ی صندوق گوشی را وارد صف می‌کند (با «توقف دریافت» انجام نمی‌شود)
        checkKeepAlive()
        if (Hook.isHook(server)) return sendToHook(server, token, db)
        Notifier.queueCheck(ctx, db.pending()) // صف هنگام قطع اینترنت هم پر می‌شود؛ پس قبل از تماس شبکه بررسی می‌شود

        // heartbeat_interval_sec: سرور آستانه‌ی «آفلاین» را از همین می‌سازد (بدون آن هشدار آفلاین کاذب می‌آمد)
        val hb = Api.call(server, "/heartbeat", token, JSONObject()
            .put("queue_size", db.pending()).put("sms_source", "phone").put("app_version", BuildConfig.VERSION_NAME)
            .put("health", HealthProbe.json(HealthProbe.snapshot(ctx))).put("last_error", Prefs.lastError(ctx)).put("heartbeat_interval_sec", EdgeLogic.heartbeatInterval(Prefs.keepAlive(ctx)))
            .also { j -> SimProbe.active(ctx)?.let { j.put("sims", it) } })
        var tok: String = token
        when (TokenLogic.decide(hb.first, hb.second?.let { Json.toMap(it) })) {
            TokenLogic.Action.REVOKED -> { Alert.down(ctx, "اتصال گوشی لغو شده"); revoked(); return Result.success() }
            TokenLogic.Action.ROTATE -> when (val r = rotate(server, tok)) {
                is TokenLogic.Rotation.Token -> { tok = r.value; if (hb.first == 401) return Result.retry() } // با ۴۰۱: دور بعد با توکن تازه
                TokenLogic.Rotation.Revoked -> { revoked(); return Result.success() }
                TokenLogic.Rotation.Failed -> if (hb.first == 401) return Result.retry()
            }
            TokenLogic.Action.OK -> {}
        }
        if (hb.first == -1) { Prefs.setLastError(ctx, ctx.s("err_offline")); Notifier.netEdge(ctx, false); Alert.down(ctx, "سرور یا اینترنت در دسترس نیست"); return Result.retry() }
        Notifier.netEdge(ctx, true)
        if (hb.first == 200) Alert.up(ctx) else Alert.down(ctx, "خطای سرور ${hb.first}")
        hb.second?.optJSONArray("allowed_senders")?.let { a -> Prefs.setSenders(ctx, (0 until a.length()).map { a.getString(it) }) }
        Prefs.setLastError(ctx, "")
        Prefs.setUpdateRequired(ctx, hb.second?.optBoolean("update_required") == true)
        hb.second?.let { j -> Prefs.setUpdateInfo(ctx, j.optBoolean("update_available"), j.optString("latest_version"), j.optString("update_url")) }

        var retry = false
        for (m in db.due()) {
            val (code, j) = Api.call(server, "/sms", tok, JSONObject()
                .put("sender", m.sender).put("body", m.body).put("received_at", m.receivedAt)
                .put("source", m.source).put("client_id", m.clientId).also { j -> m.sim?.let { j.put("sim_slot", it) } })
            when {
                code == 200 -> {
                    db.mark(m.id, "sent", j?.optString("status")); Prefs.setLastSync(ctx)
                    Notifier.paymentResult(ctx, j?.optString("status"), j?.optLong("amount", 0L) ?: 0L)
                }
                code == 401 -> {
                    if (TokenLogic.decide(401, j?.let { Json.toMap(it) }) == TokenLogic.Action.ROTATE) {
                        if (rotate(server, tok) is TokenLogic.Rotation.Revoked) { revoked(); return Result.success() }
                        return Result.retry()
                    }
                    revoked(); return Result.success()
                }
                code == 400 || code == 403 -> db.mark(m.id, "rejected", err = j?.optString("error")) // خطای دائمی
                else -> { db.mark(m.id, "pending", err = "http $code", attempts = m.attempts + 1); retry = true; Alert.down(ctx, "خطای $code") }
            }
        }
        db.cleanup()
        Notifier.queueCheck(ctx, db.pending())
        Notifier.flushReceived(ctx)
        KingWidget.refresh(ctx)
        return if (retry) Result.retry() else Result.success()
    }

    /** حالت لینک ربات: فقط ارسال پیامک؛ تطبیق و تأیید خودکار در خود ربات انجام می‌شود */
    private fun sendToHook(url: String, secret: String, db: Db): Result {
        var retry = false
        for (m in db.due()) {
            val at = runCatching { java.time.Instant.parse(m.receivedAt).toEpochMilli() }.getOrDefault(System.currentTimeMillis())
            val (code, j) = Api.call(url, "", secret, JSONObject().put("from", m.sender).put("text", m.body).put("timestamp", at), m.clientId)
            if (code == 200) { db.mark(m.id, "sent", j?.optString("result")); Prefs.setLastSync(ctx); Prefs.setLastError(ctx, ""); Alert.up(ctx) }
            else if (code == 400 || code == 413) db.mark(m.id, "rejected", err = "http $code")
            else { // پیامک در صف می‌ماند تا اتصال یا تنظیم ربات درست شود
                db.mark(m.id, "pending", err = "http $code", attempts = m.attempts + 1); retry = true
                Prefs.setLastError(ctx, "http $code"); Alert.down(ctx, "خطای $code")
            }
        }
        db.cleanup(); KingWidget.refresh(ctx)
        return if (retry) Result.retry() else Result.success()
    }

    /** توکن را عوض و فوراً ذخیره می‌کند (توکن قدیمی در سرور همان لحظه باطل می‌شود). */
    private fun rotate(server: String, tok: String): TokenLogic.Rotation {
        val (code, j) = Api.call(server, "/rotate", tok, JSONObject())
        val r = TokenLogic.rotateResult(code, j?.let { Json.toMap(it) })
        if (r is TokenLogic.Rotation.Token) Prefs.setToken(ctx, r.value)
        return r
    }

    private fun revoked() { Prefs.setRevoked(ctx, true); Notifier.revoked(ctx) }

    /**
     * سرویس پایدار هر ۵ دقیقه ضربان می‌زند. Handler در Doze عمیق می‌خوابد، پس فقط وقتی ضربان بیش از ۳ ساعت قدیمی است
     * (نه چند دقیقه) هشدار «سرویس متوقف شد» می‌دهیم تا هشدار کاذب نیاید؛ سپس راه‌اندازی دوباره امتحان می‌شود.
     */
    private fun checkKeepAlive() {
        if (!Prefs.keepAlive(ctx) || !Prefs.receiving(ctx)) return
        val beat = Prefs.keepAliveBeat(ctx)
        if (beat > 0 && System.currentTimeMillis() - beat > 3 * 3_600_000L) {
            Notifier.serviceStopped(ctx)
            runCatching { KeepAliveService.start(ctx) } // اندروید ۱۲+ ممکن است از پس‌زمینه اجازه ندهد
        }
    }

    companion object {
        private val net = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        fun kick(c: Context) = WorkManager.getInstance(c).enqueueUniqueWork("king_now", ExistingWorkPolicy.APPEND_OR_REPLACE,
            OneTimeWorkRequestBuilder<SyncWorker>().setConstraints(net).setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS).build())
        fun schedule(c: Context) = WorkManager.getInstance(c).enqueueUniquePeriodicWork("king_periodic", ExistingPeriodicWorkPolicy.KEEP,
            PeriodicWorkRequestBuilder<SyncWorker>(15, TimeUnit.MINUTES).setConstraints(net).build())
    }
}
