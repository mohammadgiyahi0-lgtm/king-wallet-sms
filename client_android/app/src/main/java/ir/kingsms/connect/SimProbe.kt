package ir.kingsms.connect

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.telephony.SubscriptionManager
import org.json.JSONArray
import org.json.JSONObject

/**
 * تشخیص سیم‌کارتی که پیامک را گرفته. فقط «شماره‌ی اسلات (۱/۲)» و نام نمایشی سیم/اپراتور خوانده می‌شود؛
 * شماره‌ی تلفن سیم‌کارت هرگز خوانده یا ارسال نمی‌شود. بدون مجوز READ_PHONE_STATE همه‌چیز بی‌صدا null می‌شود.
 */
object SimProbe {
    fun hasPermission(c: Context) = c.checkSelfPermission(Manifest.permission.READ_PHONE_STATE) == PackageManager.PERMISSION_GRANTED

    /** شناسه‌ی اشتراک از intent دریافت پیامک (نام اکسترا در نسخه‌های مختلف فرق دارد). */
    fun subIdOf(i: Intent): Int {
        val a = i.getIntExtra("subscription", -1)
        return if (a >= 0) a else i.getIntExtra("android.telephony.extra.SUBSCRIPTION_INDEX", -1)
    }

    fun slotFor(c: Context, subId: Int): Int? {
        if (subId < 0 || !hasPermission(c)) return null
        return try {
            val sm = c.getSystemService(SubscriptionManager::class.java) ?: return null
            SimLogic.slotNumber(sm.getActiveSubscriptionInfo(subId)?.simSlotIndex ?: return null)
        } catch (_: Exception) { null }
    }

    /** سیم‌های فعال برای heartbeat؛ null یعنی مجوز نیست یا خوانده نشد (سرور مقدار قبلی را نگه می‌دارد). */
    fun active(c: Context): JSONArray? {
        if (!hasPermission(c)) return null
        return try {
            val sm = c.getSystemService(SubscriptionManager::class.java) ?: return null
            val out = JSONArray()
            for (i in sm.activeSubscriptionInfoList ?: emptyList()) {
                val slot = SimLogic.slotNumber(i.simSlotIndex) ?: continue
                out.put(JSONObject().put("slot", slot).put("label", i.displayName?.toString() ?: "").put("carrier", i.carrierName?.toString() ?: ""))
            }
            out
        } catch (_: Exception) { null }
    }
}
