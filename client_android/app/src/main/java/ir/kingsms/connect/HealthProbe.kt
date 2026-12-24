package ir.kingsms.connect

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import androidx.core.content.ContextCompat
import org.json.JSONObject

/** خواندن وضعیت واقعی گوشی. هر مقدار ناموفق null می‌شود (= نامعلوم) و هیچ‌وقت باعث کرش یا هشدار کاذب نمی‌شود. */
object HealthProbe {
    fun snapshot(c: Context): HealthSnapshot {
        val bat = runCatching {
            val i: Intent? = c.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            val lvl = i?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1; val sc = i?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
            val st = i?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
            Triple(if (lvl >= 0 && sc > 0) lvl * 100 / sc else null, st == BatteryManager.BATTERY_STATUS_CHARGING || st == BatteryManager.BATTERY_STATUS_FULL, true)
        }.getOrNull()
        val net = runCatching {
            val cm = c.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            cm.getNetworkCapabilities(cm.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
        }.getOrNull()
        val sms = runCatching {
            ContextCompat.checkSelfPermission(c, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED &&
                ContextCompat.checkSelfPermission(c, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED
        }.getOrNull()
        val opt = runCatching { !(c.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(c.packageName) }.getOrNull()
        val notif = runCatching {
            if (Build.VERSION.SDK_INT >= 33) ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED else true
        }.getOrNull()
        return HealthSnapshot(bat?.first, bat?.second, net, sms, opt, notif)
    }

    fun json(h: HealthSnapshot): JSONObject = JSONObject().also { o -> HealthLogic.toMap(h).forEach { (k, v) -> o.put(k, v) } }
}
