package ir.kingsms.connect

import android.content.Context
import android.util.Base64
import org.json.JSONObject
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

object Backup {
    private fun cipher(pass: String, mode: Int, salt: ByteArray, iv: ByteArray): Cipher {
        val key = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(PBEKeySpec(pass.toCharArray(), salt, 120_000, 256)).encoded
        return Cipher.getInstance("AES/GCM/NoPadding").apply { init(mode, SecretKeySpec(key, "AES"), GCMParameterSpec(128, iv)) }
    }
    /** رمز و پوشه‌ی پشتیبان خودکار داخل فایل نمی‌روند */
    private val SKIP = setOf("bakpass", "folder", "lastbak")

    fun make(c: Context, pass: String): ByteArray {
        val meta = JSONObject(); Meta.sp(c).all.forEach { if (it.key !in SKIP) meta.put(it.key, it.value) }
        val j = JSONObject().put("h", History.all(c).joinToString("\n") { "${it.first},${it.second}" }).put("goal", History.goal(c)).put("meta", meta)
        val r = java.security.SecureRandom(); val salt = ByteArray(16).also { r.nextBytes(it) }; val iv = ByteArray(12).also { r.nextBytes(it) }
        return Base64.encode(salt + iv + cipher(pass, Cipher.ENCRYPT_MODE, salt, iv).doFinal(j.toString().toByteArray()), Base64.DEFAULT)
    }

    fun restore(c: Context, pass: String, data: ByteArray) {
        val raw = Base64.decode(data, Base64.DEFAULT)
        val j = JSONObject(String(cipher(pass, Cipher.DECRYPT_MODE, raw.copyOfRange(0, 16), raw.copyOfRange(16, 28)).doFinal(raw.copyOfRange(28, raw.size))))
        c.getSharedPreferences("history", Context.MODE_PRIVATE).edit().putString("h", j.getString("h")).apply()
        History.setGoal(c, j.getLong("goal"))
        val m = j.getJSONObject("meta"); val ed = Meta.sp(c).edit()
        m.keys().forEach { k -> when (val v = m.get(k)) { is Boolean -> ed.putBoolean(k, v); is String -> ed.putString(k, v) } }
        ed.apply()
    }
}
