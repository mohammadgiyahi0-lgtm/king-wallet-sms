package ir.kingsms.connect

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** بعد از روشن‌شدن گوشی: زمان‌بندی همگام‌سازی و (اگر فعال بود) حالت پایدار دوباره برقرار می‌شود. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        if (i.action != Intent.ACTION_BOOT_COMPLETED) return
        if (!Prefs.consented(ctx) || Prefs.token(ctx) == null || Prefs.revoked(ctx)) return
        SyncWorker.schedule(ctx); SyncWorker.kick(ctx)
        if (Prefs.keepAlive(ctx)) runCatching { KeepAliveService.start(ctx) }
    }
}
