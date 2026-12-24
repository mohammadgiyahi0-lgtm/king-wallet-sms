package ir.kingsms.connect

import android.content.Intent
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity

/** رضایت‌نامه و توضیح مجوزها؛ تا پذیرفته نشود هیچ پیامکی دریافت یا ارسال نمی‌شود (SmsReceiver/SyncWorker کنترل می‌کنند). */
class ConsentActivity : AppCompatActivity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        title = s("consent_title")
        val ui = Ui(this); val (sv, root) = ui.page(); setContentView(sv)
        root.addView(ui.btn(if (Prefs.lang(this) == "fa") s("lang_en_name") else "فارسی") {
            Prefs.setLang(this, if (Prefs.lang(this) == "fa") "en" else "fa"); recreate()
        })
        root.addView(ui.tv(s("consent_title"), true))
        for ((h, p) in listOf("consent_h_read" to "consent_p_read", "consent_h_sent" to "consent_p_sent",
                              "consent_h_local" to "consent_p_local", "consent_h_perm" to "consent_p_perm")) {
            root.addView(ui.tv(Strings.t(Prefs.lang(this), h), true)); root.addView(ui.tv(Strings.t(Prefs.lang(this), p)))
        }
        root.addView(ui.tv(s("consent_footer")).apply { layoutParams = ui.lp(20, 8) })
        root.addView(ui.btn(s("consent_accept")) {
            Prefs.setConsentVersion(this, Prefs.CONSENT_VERSION)
            startActivity(Intent(this, MainActivity::class.java)); finish()
        })
        root.addView(ui.btn(s("consent_decline")) { finishAffinity() })
    }
}
