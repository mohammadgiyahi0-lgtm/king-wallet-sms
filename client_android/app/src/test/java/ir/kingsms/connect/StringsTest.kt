package ir.kingsms.connect

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class StringsTest {
    private val ph = Regex("\\{\\d+}")

    /** با تغییر متن consent_* هش و Prefs.CONSENT_VERSION را با هم تغییر دهید. */
    private val consentPins = mapOf(1 to "b5b206103017617f", 2 to "dcc3b830a9e88ccb")

    @Test fun sameKeysInBothLanguages() {
        assertEquals(emptySet<String>(), Strings.FA.keys - Strings.EN.keys)
        assertEquals(emptySet<String>(), Strings.EN.keys - Strings.FA.keys)
    }

    @Test fun noBlankText() {
        for (m in listOf(Strings.FA, Strings.EN)) for ((k, v) in m) assertTrue("blank: $k", v.isNotBlank())
    }

    @Test fun placeholdersMatchBetweenLanguages() {
        for (k in Strings.FA.keys) {
            val a = ph.findAll(Strings.FA.getValue(k)).map { it.value }.toSet()
            val b = ph.findAll(Strings.EN.getValue(k)).map { it.value }.toSet()
            assertEquals("placeholders differ: $k", a, b)
        }
    }

    @Test fun formatAndFallbacks() {
        assertEquals("Send queue: 5", Strings.t("en", "st_queue", 5))
        assertEquals("صف ارسال: 5", Strings.t("fa", "st_queue", 5))
        assertEquals("صف ارسال: 5", Strings.t("xx", "st_queue", 5)) // زبان ناشناخته → فارسی
        assertEquals("no_such_key", Strings.t("en", "no_such_key"))
        assertEquals("{0}: received {1} · confirmed {2} · review {3}".replace("{0}", "d").replace("{1}", "1").replace("{2}", "2").replace("{3}", "3"),
            Strings.t("en", "rep_day_line", "d", 1, 2, 3))
    }

    @Test fun numbers() {
        assertEquals("1,234,567", Strings.num("en", 1234567))
        assertEquals("۱٬۲۳۴٬۵۶۷", Strings.num("fa", 1234567))
        assertEquals("۰", Strings.num("fa", 0))
        assertTrue(Strings.isRtl("fa")); assertTrue(!Strings.isRtl("en"))
    }

    @Test fun everyKeyUsedInCodeExists() {
        val used = java.io.File("src/main").walkTopDown().filter { it.extension == "kt" && it.name != "Strings.kt" }
            .flatMap { f -> Regex("""\b(?:s|t|sv)\(\s*(?:"[a-z]{2}"\s*,\s*)?"([a-z0-9_]+)"\s*[,)]""").findAll(f.readText()).map { it.groupValues[1] } }.toSet()
        assertTrue("no keys found (wrong working dir?)", used.size > 20)
        assertEquals(emptySet<String>(), used - Strings.FA.keys)
    }

    @Test fun dynamicKeysExist() {
        val keys = ReportLogic.RANGES.map { "rng_$it" } + ReportLogic.TOTAL_KEYS.map { "rep_$it" } +
            listOf("offline", "unauthorized", "http_error", "bad_response").map { "rep_err_$it" } +
            (1..7).flatMap { listOf("help_h$it", "help_p$it") } + listOf("light", "dark", "system").map { "theme_$it" }
        assertEquals(emptyList<String>(), keys.filter { it !in Strings.FA })
    }

    @Test fun consentVersionPinned() {
        val pin = consentPins[Prefs.CONSENT_VERSION]
        assertTrue("برای CONSENT_VERSION جدید هش را در consentPins اضافه کنید (هش فعلی: ${Strings.consentHash()})", pin != null)
        assertEquals("متن رضایت‌نامه عوض شده ولی CONSENT_VERSION افزایش نیافته", pin, Strings.consentHash())
    }
}
