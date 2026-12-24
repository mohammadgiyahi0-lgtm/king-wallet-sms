package ir.kingsms.connect

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ActivationLogicTest {
    @Test fun lockedUntilActivated() {
        assertFalse(ActivationLogic.canReceive(false, false))
        assertFalse(ActivationLogic.canReceive(true, true))
        assertFalse(ActivationLogic.canReceive(false, true))
        assertTrue(ActivationLogic.canReceive(true, false))
    }

    @Test fun errorKeys() {
        assertEquals("pair_err_code", ActivationLogic.errorKey("invalid_or_expired_code"))
        assertEquals("pair_err_code", ActivationLogic.errorKey("bad_request"))
        assertEquals("pair_err_shop", ActivationLogic.errorKey("shop_inactive"))
        assertEquals("pair_err_rate", ActivationLogic.errorKey("rate_limited"))
        assertEquals("pair_err_other", ActivationLogic.errorKey("<script>"))
        assertEquals("pair_err_other", ActivationLogic.errorKey(null))
    }

    @Test fun parseBot() {
        val b = ActivationLogic.parseBot(mapOf("bot" to mapOf("name" to "King VPN", "username" to "Kingvppnbot")))!!
        assertEquals("King VPN", b.name); assertEquals("Kingvppnbot", b.username)
        assertEquals("King VPN @Kingvppnbot", ActivationLogic.label(b))
        assertEquals("@Kingvppnbot", ActivationLogic.label(ActivationLogic.parseBot(mapOf("bot" to mapOf("username" to "Kingvppnbot")))!!))
        assertNull(ActivationLogic.parseBot(null)); assertNull(ActivationLogic.parseBot(mapOf("bot" to "x")))
        assertNull(ActivationLogic.parseBot(mapOf("bot" to mapOf("name" to null, "username" to "bad name"))))
        assertEquals("", ActivationLogic.parseBot(mapOf("bot" to mapOf("name" to "X", "username" to "a b")))!!.username) // نام کاربری بد حذف می‌شود
        assertEquals(60, ActivationLogic.parseBot(mapOf("bot" to mapOf("name" to "n".repeat(500))))!!.name.length)
        assertEquals("AB", ActivationLogic.parseBot(mapOf("bot" to mapOf("name" to "A\nB")))!!.name) // نویسه‌ی کنترلی حذف می‌شود
    }

    @Test fun pairUriParsesServerAndCode() {
        val l = ActivationLogic.parsePairUri("kingsms://pair?server=https%3A%2F%2Fabc.supabase.co%2Ffunctions%2Fv1%2Fking-sms-server&code=KS-ABCD-EFGH-JKMN")!!
        assertEquals("https://abc.supabase.co/functions/v1/king-sms-server", l.server); assertEquals("KSABCDEFGHJKMN", l.code)
        assertEquals("abc.supabase.co", ActivationLogic.hostOf(l.server))
    }
    @Test fun pairUriWithoutServerUsesConfigured() = assertEquals("", ActivationLogic.parsePairUri("KINGSMS://pair?code=ks-abcd-efgh-jkmn")!!.server)
    @Test fun pairUriRejectsUnsafe() {
        for (bad in listOf("http://x.com", "https://user@evil.com", "https://evil.com@good.com", "javascript:alert(1)", "https://a b.com", "ftp://x"))
            assertNull(bad, ActivationLogic.parsePairUri("kingsms://pair?server=" + java.net.URLEncoder.encode(bad, "UTF-8") + "&code=KSABCDEFGHJKMN"))
        assertNull(ActivationLogic.parsePairUri("kingsms://pair?server=https%3A%2F%2Fx.com")); assertNull(ActivationLogic.parsePairUri("kingsms://pair?code=<script>"))
        assertNull(ActivationLogic.parsePairUri("https://pair?code=KSABCDEFGHJKMN")); assertNull(ActivationLogic.parsePairUri(null))
    }

    @Test fun connectCode() {
        fun enc(raw: String) = "KSC1." + java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(raw.toByteArray())
        val ok = ActivationLogic.parseConnectCode(enc("https://abc.supabase.co/functions/v1/king-sms-server|KS-ABCD-EFGH-JKMN"))
        assertEquals("https://abc.supabase.co/functions/v1/king-sms-server", ok?.server); assertEquals("KSABCDEFGHJKMN", ok?.code)
        for (bad in listOf(enc("http://x.com/f|KSABCDEFGHJKMN"), enc("https://u@evil.com/f|KSABCDEFGHJKMN"), enc("https://x.com/f|<b>"), enc("https://x.com/f"), "KSC1.%%%", "KS-ABCD-EFGH-JKMN", ""))
            assertNull(bad, ActivationLogic.parseConnectCode(bad))
        assertNull(ActivationLogic.parseConnectCode(null))
    }
}
