package ir.kingsms.connect

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EdgeLogicTest {
    @Test fun queueNotifiesOnceOnCrossing() {
        var alerted = false
        var notifications = 0
        for (size in listOf(10, 99, 100, 120, 150, 100, 90)) {
            val d = EdgeLogic.queue(size, 100, alerted)
            alerted = d.alerted
            if (d.notify) notifications++
        }
        assertEquals(1, notifications)
        assertTrue(alerted) // 90 > 80 => هنوز در وضعیت هشدار
    }

    @Test fun queueHysteresisResetsAtEightyPercent() {
        assertEquals(80, EdgeLogic.resetLevel(100))
        val d = EdgeLogic.queue(80, 100, true)
        assertFalse(d.alerted); assertFalse(d.notify)
        val again = EdgeLogic.queue(100, 100, d.alerted)
        assertTrue(again.notify)
    }

    @Test fun resetLevelAlwaysBelowThreshold() {
        for (t in listOf(1, 2, 3, 5, 100, 100_000)) assertTrue(EdgeLogic.resetLevel(t) < t)
    }

    @Test fun netEdges() {
        assertEquals(EdgeLogic.NetEvent.NONE, EdgeLogic.net(null, true).event)
        assertEquals(EdgeLogic.NetEvent.LOST, EdgeLogic.net(true, false).event)
        assertEquals(EdgeLogic.NetEvent.NONE, EdgeLogic.net(false, false).event)
        assertEquals(EdgeLogic.NetEvent.RESTORED, EdgeLogic.net(false, true).event)
        assertEquals(EdgeLogic.NetEvent.LOST, EdgeLogic.net(null, false).event)
        assertEquals(null, EdgeLogic.netFromState(-1))
        assertEquals(true, EdgeLogic.netFromState(1))
        assertEquals(false, EdgeLogic.netFromState(0))
    }

    @Test fun rateLimit() {
        assertTrue(EdgeLogic.rateAllow(0, 1000, 300_000))
        assertFalse(EdgeLogic.rateAllow(1000, 2000, 300_000))
        assertTrue(EdgeLogic.rateAllow(1000, 301_000, 300_000))
        assertTrue(EdgeLogic.rateAllow(5000, 1000, 300_000)) // ساعت عقب رفته
    }

    @Test fun heartbeatInterval() {
        assertEquals(900, EdgeLogic.heartbeatInterval(false))
        assertEquals(300, EdgeLogic.heartbeatInterval(true))
    }

    @Test fun httpsOnly() {
        assertEquals("https://example.com/app.apk", EdgeLogic.safeHttpsUrl(" https://example.com/app.apk "))
        assertNull(EdgeLogic.safeHttpsUrl("http://example.com/a"))
        assertNull(EdgeLogic.safeHttpsUrl("javascript:alert(1)"))
        assertNull(EdgeLogic.safeHttpsUrl("https://"))
        assertNull(EdgeLogic.safeHttpsUrl("https://exa mple.com"))
        assertNull(EdgeLogic.safeHttpsUrl(""))
        assertNull(EdgeLogic.safeHttpsUrl(null))
    }

    @Test fun thresholdParsing() {
        assertEquals(50, EdgeLogic.parseThreshold(" 50 "))
        assertNull(EdgeLogic.parseThreshold("0"))
        assertNull(EdgeLogic.parseThreshold("abc"))
        assertNull(EdgeLogic.parseThreshold("100001"))
    }

    @Test fun thousands() {
        assertEquals("0", EdgeLogic.thousands(0))
        assertEquals("999", EdgeLogic.thousands(999))
        assertEquals("1,000", EdgeLogic.thousands(1000))
        assertEquals("1,234,567", EdgeLogic.thousands(1234567))
        assertEquals("-12,345", EdgeLogic.thousands(-12345))
    }
}
