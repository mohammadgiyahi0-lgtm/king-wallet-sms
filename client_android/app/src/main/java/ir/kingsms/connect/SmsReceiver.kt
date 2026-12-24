package ir.kingsms.connect

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import java.time.Instant

/**
 * فقط پیامک فرستنده‌های مجاز بانکی (لیست مرکزی سرور) ذخیره می‌شود.
 * پیامک‌های شخصی و رمزهای یک‌بارمصرف سایر برنامه‌ها خوانده/ذخیره نمی‌شوند.
 * بدون پذیرش رضایت‌نامه یا هنگام «توقف دریافت» هیچ پیامکی ذخیره نمی‌شود.
 */
class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        if (i.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        if (!Prefs.consented(ctx) || !Prefs.receiving(ctx) || !ActivationLogic.canReceive(Prefs.token(ctx) != null, Prefs.revoked(ctx))) return
        val m = Telephony.Sms.Intents.getMessagesFromIntent(i)
        if (m.isNullOrEmpty()) return
        val sender = m[0].originatingAddress?.trim()?.uppercase() ?: return
        if (sender !in Prefs.senders(ctx)) return
        val body = m.joinToString("") { it.messageBody ?: "" }
        val sim = SimProbe.slotFor(ctx, SimProbe.subIdOf(i)) // null اگر مجوز یا اطلاعات سیم نبود
        if (Db.get(ctx).enqueue(sender, body, Instant.ofEpochMilli(m[0].timestampMillis).toString(), "phone", sim)) {
            KingWidget.refresh(ctx)
            Notifier.smsReceived(ctx); SyncWorker.kick(ctx)
            Extras.remember(ctx, body); Meta.tagBank(ctx, sender)
            val pending = goAsync()
            Extras.onSms(ctx.applicationContext, body) { pending.finish() }
        }
    }
}
