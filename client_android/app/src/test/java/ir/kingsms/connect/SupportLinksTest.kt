package ir.kingsms.connect

import org.junit.Assert.assertEquals
import org.junit.Test

class SupportLinksTest {
    @Test fun handlesAndUrls() {
        assertEquals(listOf("Kingadminvpnn", "Kingvppnbot", "kingvppnn", "KINGRobattbot"), SupportLinks.LINKS.map { it.second })
        assertEquals("https://t.me/Kingadminvpnn", SupportLinks.url("Kingadminvpnn"))
        assertEquals("https://t.me/kingvppnn", SupportLinks.url("@kingvppnn"))
    }

    @Test fun rejectsBadHandles() {
        for (b in listOf("", "a b", "x/../y", "javascript:alert(1)", "a", "x".repeat(40), "ab-cd-ef")) {
            try { SupportLinks.url(b); throw AssertionError("باید رد می‌شد: $b") } catch (e: IllegalArgumentException) {}
        }
    }
}
