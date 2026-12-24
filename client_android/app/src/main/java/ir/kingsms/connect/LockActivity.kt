package ir.kingsms.connect

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat

/** صفحه‌ی قفل: اثر انگشت یا رمز گوشی */
class LockActivity : AppCompatActivity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        supportActionBar?.hide()
        val ui = Ui(this)
        val (page, root) = ui.page()
        setContentView(page)
        val prompt = BiometricPrompt(this, ContextCompat.getMainExecutor(this), object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) { unlocked = true; finish() }
        })
        val info = BiometricPrompt.PromptInfo.Builder().setTitle("باز کردن کینگ ولت پیامک").setAllowedAuthenticators(BIOMETRIC_WEAK or DEVICE_CREDENTIAL).build()
        root.addView(ui.btn("باز کردن قفل") { prompt.authenticate(info) })
        if (state == null) prompt.authenticate(info)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { moveTaskToBack(true) }

    companion object { @Volatile var unlocked = false }
}
