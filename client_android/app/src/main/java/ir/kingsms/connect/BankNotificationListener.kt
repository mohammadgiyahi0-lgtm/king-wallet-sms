package ir.kingsms.connect

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.time.Instant

/**
 * اختیاری: بعضی بانک‌ها فقط اعلان برنامه می‌دهند. فقط اعلان برنامه‌هایی که کاربر نام بسته‌شان را وارد کرده
 * و مدیر فرستنده‌ی APP-<بسته> را در پنل مجاز کرده خوانده می‌شود؛ بقیه‌ی اعلان‌ها هرگز دیده/ذخیره نمی‌شوند.
 * بدون رضایت‌نامه، بدون توکن فعال یا هنگام «توقف دریافت» هیچ‌چیز ذخیره نمی‌شود.
 */
class BankNotificationListener : NotificationListenerService() {
    private val seen = LinkedHashMap<String, Long>()

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val ctx = applicationContext
        if (!Prefs.consented(ctx) || !Prefs.receiving(ctx) || !ActivationLogic.canReceive(Prefs.token(ctx) != null, Prefs.revoked(ctx))) return
        val pkg = sbn.packageName ?: return
        if (pkg !in Prefs.notifPackages(ctx)) return
        if (sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
        val ex = sbn.notification.extras ?: return
        val body = NotifLogic.body(
            ex.getCharSequence(Notification.EXTRA_TITLE)?.toString(),
            ex.getCharSequence(Notification.EXTRA_TEXT)?.toString(),
            ex.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString(),
        ) ?: return
        val sender = NotifLogic.senderFor(pkg)
        if (sender !in Prefs.senders(ctx)) return // مثل پیامک: فقط فرستنده‌ی تأییدشده‌ی مدیر
        synchronized(seen) {
            if (seen.size > 100) seen.clear()
            if (NotifLogic.isDuplicate(seen, "$pkg|$body", System.currentTimeMillis())) return
        }
        if (Db.get(ctx).enqueue(sender, body, Instant.ofEpochMilli(sbn.postTime).toString(), "phone")) { Notifier.smsReceived(ctx); SyncWorker.kick(ctx); KingWidget.refresh(ctx) }
    }
}
