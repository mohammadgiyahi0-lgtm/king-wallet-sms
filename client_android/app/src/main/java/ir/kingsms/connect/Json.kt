package ir.kingsms.connect

import org.json.JSONArray
import org.json.JSONObject

/** تبدیل JSONObject/JSONArray به Map/List ساده (برای منطق خالصِ بدون Android). */
object Json {
    fun toMap(o: JSONObject): Map<String, Any?> = o.keys().asSequence().associateWith { conv(o.opt(it)) }
    private fun toList(a: JSONArray): List<Any?> = (0 until a.length()).map { conv(a.opt(it)) }
    private fun conv(v: Any?): Any? = when (v) {
        null, JSONObject.NULL -> null
        is JSONObject -> toMap(v)
        is JSONArray -> toList(v)
        else -> v
    }
}
