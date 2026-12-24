package ir.kingsms.connect

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity

/** راهنمای مستقل (بدون نیاز به جفت‌سازی یا اینترنت). */
class HelpActivity : AppCompatActivity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        supportActionBar?.hide()
        title = s("help_title")
        val ui = Ui(this); val (sv, root) = ui.page(); setContentView(sv)
        root.addView(ui.tv(s("help_title"), true))
        for (i in 1..7) { root.addView(ui.tv(Strings.t(Prefs.lang(this), "help_h$i"), true)); root.addView(ui.tv(Strings.t(Prefs.lang(this), "help_p$i"))) }
        root.addView(ui.tv(s("support_title"), true))
        for ((key, handle) in SupportLinks.LINKS) {
            root.addView(ui.tv(s(key)))
            root.addView(ui.btn("@$handle") { runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(SupportLinks.url(handle)))) } })
        }
        root.addView(ui.tv(s("support_trial"), true))
        root.addView(ui.btn(s("back")) { finish() })
    }
}
