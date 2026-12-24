package ir.kingsms.connect

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** کلاینت HTTP ساده. نتیجه: (کد HTTP، بدنه JSON). کد -1 یعنی خطای شبکه. */
object Api {
    /** برای ثبت قطع و وصل ارتباط؛ کد HTTP و اینکه خطا از SSL بوده یا نه */
    @Volatile var observer: ((Int, Boolean) -> Unit)? = null

    fun call(base: String, path: String, token: String?, body: JSONObject? = null, delivery: String? = null): Pair<Int, JSONObject?> = try {
        val c = (URL(base.trimEnd('/') + path).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15_000; readTimeout = 15_000
            requestMethod = if (body == null) "GET" else "POST"
            setRequestProperty("content-type", "application/json")
            if (token != null) setRequestProperty("authorization", "Bearer $token")
            if (delivery != null) setRequestProperty("x-s2t-delivery", delivery)
            if (body != null) { doOutput = true; outputStream.use { it.write(body.toString().toByteArray()) } }
        }
        val code = c.responseCode
        val txt = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.readText().orEmpty()
        observer?.invoke(code, false)
        code to runCatching { JSONObject(txt) }.getOrNull()
    } catch (e: Exception) { observer?.invoke(-1, e is javax.net.ssl.SSLException); -1 to null }
}
