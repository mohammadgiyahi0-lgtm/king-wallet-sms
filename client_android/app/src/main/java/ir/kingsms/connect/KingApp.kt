package ir.kingsms.connect

import android.app.Activity
import android.app.Application
import android.content.Intent
import android.os.Bundle
import androidx.appcompat.app.AppCompatDelegate

class KingApp : Application() {
    override fun onCreate() { super.onCreate(); applyTheme(Prefs.theme(this)); DailyWorker.schedule(this)
        registerActivityLifecycleCallbacks(object : ActivityLifecycleCallbacks {
            private var started = 0
            override fun onActivityStarted(a: Activity) { started++ }
            override fun onActivityStopped(a: Activity) { if (--started == 0 && !a.isChangingConfigurations) LockActivity.unlocked = false }
            override fun onActivityResumed(a: Activity) {
                if (a !is LockActivity && !LockActivity.unlocked && Prefs.sp(a).getBoolean("lock", false)) a.startActivity(Intent(a, LockActivity::class.java))
            }
            override fun onActivityCreated(a: Activity, b: Bundle?) {}
            override fun onActivityPaused(a: Activity) {}
            override fun onActivitySaveInstanceState(a: Activity, b: Bundle) {}
            override fun onActivityDestroyed(a: Activity) {}
        })
        Api.observer = { code, ssl -> logLink(code != -1, ssl) }
    }

    /** فقط تغییر وضعیت ثبت می‌شود */
    @Synchronized
    private fun logLink(up: Boolean, ssl: Boolean) {
        val sp = Prefs.sp(this)
        if (sp.contains("link_up") && sp.getBoolean("link_up", false) == up) return
        val fa = Strings.isRtl(Prefs.lang(this))
        val msg = if (up) (if (fa) "ارتباط با ربات برقرار شد" else "Connected to the bot")
            else if (ssl) (if (fa) "قطع: گواهی امن (SSL) سرور مشکل دارد" else "Disconnected: server SSL problem")
            else (if (fa) "ارتباط با ربات قطع شد" else "Disconnected from the bot")
        val time = Fa.stamp(System.currentTimeMillis())
        val log = (listOf("$time · $msg") + sp.getString("events", "").orEmpty().split("\n")).filter { it.isNotEmpty() }.take(10)
        sp.edit().putBoolean("link_up", up).putString("events", log.joinToString("\n")).apply()
    }

    companion object {
        /** system | light | dark؛ تغییر حالت شب، صفحه‌های باز را خودکار دوباره می‌سازد. */
        fun applyTheme(t: String) = AppCompatDelegate.setDefaultNightMode(
            when (t) { "light" -> AppCompatDelegate.MODE_NIGHT_NO; "dark" -> AppCompatDelegate.MODE_NIGHT_YES; else -> AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM }
        )
    }
}
