package ir.kingsms.connect

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/** ویجت صفحه‌ی اصلی: تعداد پیامک امروز، زمان آخرین پیامک و وضعیت دریافت/ارتباط. فقط داده‌ی محلی گوشی را می‌خواند (بدون مبلغ). */
class KingWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) { for (id in ids) m.updateAppWidget(id, build(c)) }

    companion object {
        /** بعد از هر پیامک/همگام‌سازی صدا زده می‌شود؛ هر خطایی بی‌صدا رد می‌شود. */
        fun refresh(c: Context) {
            runCatching {
                val m = AppWidgetManager.getInstance(c)
                for (id in m.getAppWidgetIds(ComponentName(c, KingWidget::class.java))) m.updateAppWidget(id, build(c))
            }
        }

        private fun build(c: Context): RemoteViews {
            val lang = Prefs.lang(c); val db = Db.get(c)
            val midnight = Calendar.getInstance().apply { set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }.timeInMillis
            val last = db.lastCreated(); val pending = db.pending()
            val st = WidgetLogic.state(Prefs.receiving(c), Prefs.netState(c))
            val v = RemoteViews(c.packageName, R.layout.widget_king)
            v.setTextViewText(R.id.w_title, "👑 " + c.s("app_name"))
            v.setTextViewText(R.id.w_today, c.s("w_today", Strings.num(lang, db.countSince(midnight).toLong())) + if (Prefs.hideAmounts(c)) "" else "\n${"%,d".format(History.today(c).sumOf { it.second })} ریال")
            v.setTextViewText(R.id.w_last, c.s("w_last", if (last == null) "—" else SimpleDateFormat("HH:mm", Locale.US).format(Date(last))))
            v.setTextViewText(R.id.w_state, c.s(when (st) { 0 -> "w_stopped"; 2 -> "w_offline"; else -> "w_online" }) + if (pending > 0) " · " + c.s("w_queue", Strings.num(lang, pending.toLong())) else "")
            v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 1, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            return v
        }
    }
}
