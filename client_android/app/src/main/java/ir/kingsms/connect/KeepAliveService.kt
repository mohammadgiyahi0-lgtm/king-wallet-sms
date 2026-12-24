package ir.kingsms.connect

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/**
 * «حالت پایدار» (اختیاری): سرویس Foreground با اعلان دائمی.
 * روی گوشی‌هایی که پردازش پس‌زمینه را سخت می‌بندند (شیائومی، هوآوی، …) جلوی کشته‌شدن برنامه را می‌گیرد
 * و هر ۵ دقیقه صف ارسال را خالی می‌کند (WorkManager حداقل فاصله‌اش ۱۵ دقیقه است).
 * همچنین قطع/وصل اینترنت گوشی را می‌بیند و (با تأخیر ۲۰ ثانیه برای جلوگیری از اعلان‌های پشت‌سرهم) اعلان می‌دهد.
 */
class KeepAliveService : Service() {
    private val h = Handler(Looper.getMainLooper())
    private var cm: ConnectivityManager? = null
    private var cb: ConnectivityManager.NetworkCallback? = null

    private val tick = object : Runnable {
        override fun run() {
            Prefs.setKeepAliveBeat(this@KeepAliveService, System.currentTimeMillis())
            SyncWorker.kick(this@KeepAliveService); h.postDelayed(this, 5 * 60_000L)
        }
    }
    private val lostCheck = Runnable { if (!online()) Notifier.netEdge(this, false) }

    private fun online(): Boolean {
        val m = cm ?: return true
        val caps = m.getNetworkCapabilities(m.activeNetwork) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    override fun onStartCommand(i: Intent?, flags: Int, startId: Int): Int {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(NotificationChannel("king_fg", s("ch_fg"), NotificationManager.IMPORTANCE_LOW))
        val n: Notification = NotificationCompat.Builder(this, "king_fg")
            .setSmallIcon(R.drawable.ic_notify)
            .setContentTitle(s("app_name"))
            .setContentText(s("fg_text"))
            .setOngoing(true).build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(1, n)
        h.removeCallbacks(tick); h.post(tick)
        watchNetwork()
        return START_STICKY
    }

    private fun watchNetwork() {
        if (cb != null) return
        runCatching {
            val m = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            cm = m
            val c = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) { h.removeCallbacks(lostCheck); Notifier.netEdge(this@KeepAliveService, true); SyncWorker.kick(this@KeepAliveService) }
                override fun onLost(network: Network) { h.removeCallbacks(lostCheck); h.postDelayed(lostCheck, 20_000L) }
            }
            m.registerDefaultNetworkCallback(c); cb = c
        }
    }

    override fun onDestroy() {
        h.removeCallbacks(tick); h.removeCallbacks(lostCheck)
        cb?.let { c -> runCatching { cm?.unregisterNetworkCallback(c) } }
        // فقط وقتی کاربر خودش خاموش نکرده (stop() اول Prefs را false می‌کند) و دریافت فعال است
        if (Prefs.keepAlive(this) && Prefs.receiving(this) && Prefs.consented(this)) Notifier.serviceStopped(this)
        super.onDestroy()
    }

    override fun onBind(i: Intent?): IBinder? = null

    companion object {
        fun start(c: Context) = ContextCompat.startForegroundService(c, Intent(c, KeepAliveService::class.java))
        fun stop(c: Context) { c.stopService(Intent(c, KeepAliveService::class.java)) }
    }
}
