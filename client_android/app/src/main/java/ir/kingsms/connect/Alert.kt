package ir.kingsms.connect

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent

/** اعلان «از دسترس خارج شده» وقتی ارسال ممکن نیست */
object Alert {
    fun down(c: Context, why: String) = runCatching {
        val nm = c.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("down", "قطع ارسال", NotificationManager.IMPORTANCE_HIGH))
        val open = PendingIntent.getActivity(c, 9, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        nm.notify(7001, Notification.Builder(c, "down").setSmallIcon(R.drawable.ic_notify).setContentTitle("از دسترس خارج شده")
            .setContentText("ارسال انجام نمی‌شود: $why. برنامه را باز کنید و درست کنید.").setContentIntent(open).setOnlyAlertOnce(true).build())
    }
    fun up(c: Context) = runCatching { c.getSystemService(NotificationManager::class.java).cancel(7001) }
}
