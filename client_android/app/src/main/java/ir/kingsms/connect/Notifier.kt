package ir.kingsms.connect

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.net.Uri
import androidx.core.app.NotificationCompat

/**
 * اعلان‌های برنامه (همه با Prefs.notify قابل خاموش‌شدن‌اند). منطق «چه موقع» در [EdgeLogic] است تا اعلان تکراری نیاید:
 * دریافت پیامک تجمیعی (حداکثر یکی در ۳۰ ثانیه)، قطع/وصل ارتباط فقط روی «لبه»، پر شدن صف فقط هنگام عبور از آستانه.
 */
object Notifier {
    private const val CH = "king"
    private const val ID_SMS = 11; private const val ID_NET = 12; private const val ID_QUEUE = 13
    private const val ID_SERVICE = 14; private const val ID_REVIEW = 15; private const val ID_REVOKED = 16
    private const val ID_PAY = 17
    private const val SMS_GAP_MS = 30_000L
    private const val SERVICE_ALERT_GAP_MS = 3_600_000L

    private fun quiet(c: Context): Boolean {
        val h = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)
        return Prefs.sp(c).getBoolean("quiet", false) && (h >= 23 || h < 7)
    }

    private fun post(c: Context, id: Int, text: String) {
        if (!Prefs.notify(c) || quiet(c)) return
        runCatching { // بدون مجوز اعلان یا با خطای سیستم، فقط بی‌صدا رد می‌شود
            val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(NotificationChannel(CH, c.s("ch_main"), NotificationManager.IMPORTANCE_DEFAULT))
            val pi = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            nm.notify(id, NotificationCompat.Builder(c, CH).setSmallIcon(R.drawable.ic_notify)
                .setContentTitle(c.s("app_name")).setContentText(text).setContentIntent(pi).setAutoCancel(true).build())
        }
    }

    /** یک پیامک بانکی ذخیره شد. */
    fun smsReceived(c: Context) {
        Prefs.setRecvPending(c, Prefs.recvPending(c) + 1)
        flushReceived(c)
    }

    /** اگر پیامک‌های اعلان‌نشده هست و فاصله‌ی مجاز گذشته، یک اعلان تجمیعی می‌دهد (از SyncWorker هم صدا زده می‌شود). */
    fun flushReceived(c: Context) {
        val n = Prefs.recvPending(c)
        val now = System.currentTimeMillis()
        if (n <= 0 || !EdgeLogic.rateAllow(Prefs.recvLastNotify(c), now, SMS_GAP_MS)) return
        post(c, ID_SMS, c.s("n_sms", Strings.num(Prefs.lang(c), n.toLong())))
        Prefs.setRecvPending(c, 0); Prefs.setRecvLastNotify(c, now)
    }

    /** وضعیت ارتباط با سرور؛ فقط تغییر وضعیت اعلان می‌دهد. */
    fun netEdge(c: Context, online: Boolean) {
        val d = EdgeLogic.net(EdgeLogic.netFromState(Prefs.netState(c)), online)
        Prefs.setNetState(c, if (d.online) 1 else 0)
        when (d.event) {
            EdgeLogic.NetEvent.LOST -> post(c, ID_NET, c.s("n_lost"))
            EdgeLogic.NetEvent.RESTORED -> post(c, ID_NET, c.s("n_restored"))
            EdgeLogic.NetEvent.NONE -> {}
        }
    }

    /** اندازه‌ی صف؛ فقط هنگام عبور از آستانه یک‌بار اعلان (بازتنظیم در ۸۰٪ آستانه). */
    fun queueCheck(c: Context, size: Int) {
        val th = Prefs.queueThreshold(c)
        val d = EdgeLogic.queue(size, th, Prefs.queueAlerted(c))
        Prefs.setQueueAlerted(c, d.alerted)
        if (d.notify) post(c, ID_QUEUE, c.s("n_queue", Strings.num(Prefs.lang(c), size.toLong()), Strings.num(Prefs.lang(c), th.toLong())))
    }

    /** توقف سرویس پایدار؛ حداکثر یک‌بار در ساعت. */
    fun serviceStopped(c: Context) {
        val now = System.currentTimeMillis()
        if (!EdgeLogic.rateAllow(Prefs.svcAlertAt(c), now, SERVICE_ALERT_GAP_MS)) return
        Prefs.setSvcAlertAt(c, now); post(c, ID_SERVICE, c.s("n_service_stopped"))
    }

    /** کانال با صدای اختصاصی؛ شناسه‌ی نسخه‌دار است چون صدای کانال بعد از ساخت قابل‌تغییر نیست. */
    private fun soundChannel(c: Context, nm: NotificationManager, kind: SoundLogic.Kind): String {
        val (id, name, raw) = when (kind) {
            SoundLogic.Kind.PAY -> Triple("king_pay_v1", c.s("ch_pay"), R.raw.pay_ok)
            SoundLogic.Kind.BIG -> Triple("king_big_v1", c.s("ch_big"), R.raw.pay_big)
            SoundLogic.Kind.ALERT -> Triple("king_alert_v1", c.s("ch_alert"), R.raw.alert)
        }
        nm.createNotificationChannel(NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH).apply {
            setSound(Uri.parse("android.resource://${c.packageName}/$raw"), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            enableVibration(true)
        })
        return id
    }

    private fun soundPost(c: Context, kind: SoundLogic.Kind, amount: Long) {
        runCatching {
            val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val ch = soundChannel(c, nm, kind)
            val hide = Prefs.hideAmounts(c) || amount <= 0 // «حالت نمایش مخفی»: مبلغ هرگز در اعلان نمی‌آید
            val shown = Strings.num(Prefs.lang(c), amount) + " " + c.s("rial")
            val text = when (kind) {
                SoundLogic.Kind.ALERT -> c.s("n_review")
                SoundLogic.Kind.BIG -> if (hide) c.s("n_big_hidden") else c.s("n_big", shown)
                SoundLogic.Kind.PAY -> if (hide) c.s("n_pay_hidden") else c.s("n_pay", shown)
            }
            val pi = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val pub = NotificationCompat.Builder(c, ch).setSmallIcon(R.drawable.ic_notify).setContentTitle(c.s("app_name")).setContentText(c.s("n_pay_hidden")).build()
            val b = NotificationCompat.Builder(c, ch).setSmallIcon(R.drawable.ic_notify).setContentTitle(c.s("app_name")).setContentText(text)
                .setContentIntent(pi).setAutoCancel(true).setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_MESSAGE)
            if (Prefs.hideAmounts(c)) b.setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(pub)
            nm.notify(ID_PAY, b.build())
        }
    }

    /** نتیجه‌ی همگام‌سازی یک پیامک: تأییدشده (صدای پرداخت یا مبلغ بزرگ) یا نیازمند بررسی (هشدار). با خاموش‌بودن صدا فقط هشدار بررسی (قدیمی) می‌آید. */
    fun paymentResult(c: Context, status: String?, amount: Long) {
        if (!Prefs.sound(c)) { if (status == "needs_review") needsReview(c); return }
        val kind = SoundLogic.kind(status, amount, Prefs.bigAmount(c)) ?: return
        if (Prefs.notify(c) && !quiet(c)) soundPost(c, kind, amount)
    }

    /** دکمه‌ی «تست صدا» در تنظیمات (مستقل از خاموش/روشن بودن). */
    fun testSound(c: Context, kind: SoundLogic.Kind) = soundPost(c, kind, 1_500_000L)

    fun needsReview(c: Context) = post(c, ID_REVIEW, c.s("n_review"))
    fun revoked(c: Context) = post(c, ID_REVOKED, c.s("n_revoked"))
}
