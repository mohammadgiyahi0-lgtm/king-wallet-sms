package ir.kingsms.connect

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SimNotifLogicTest {
    @Test fun slotNumbers() {
        assertEquals(1, SimLogic.slotNumber(0)); assertEquals(2, SimLogic.slotNumber(1))
        assertNull(SimLogic.slotNumber(-1)); assertNull(SimLogic.slotNumber(2))
    }

    @Test fun parsePackages() {
        assertEquals(setOf("ir.bank.app", "com.x.y"), NotifLogic.parsePackages("ir.bank.app, com.x.y،ir.bank.app"))
        assertEquals(emptySet<String>(), NotifLogic.parsePackages("hello; 123.abc ../etc/passwd ir..x"))
        assertEquals(NotifLogic.MAX_PKGS, NotifLogic.parsePackages((1..30).joinToString(",") { "ir.b$it.app" }).size)
    }

    @Test fun senderName() {
        assertEquals("APP-IR.BANK.APP", NotifLogic.senderFor("ir.bank.app"))
        assertTrue(NotifLogic.senderFor("ir.very.long.package.name.of.a.bank.application").length <= 32)
    }

    @Test fun bodyJoinsAndDedupes() {
        assertEquals("واریز — مبلغ ۱٬۰۰۰ ریال", NotifLogic.body("واریز", "مبلغ ۱٬۰۰۰ ریال", null))
        assertEquals("واریز — متن بلند", NotifLogic.body("واریز", "کوتاه", "متن بلند"))
        assertEquals("فقط عنوان", NotifLogic.body("فقط عنوان", "فقط عنوان", ""))
        assertNull(NotifLogic.body(" ", null, "  "))
        assertEquals(1000, NotifLogic.body("x".repeat(2000), null, null)!!.length)
    }

    @Test fun duplicateWindow() {
        val m = HashMap<String, Long>()
        assertFalse(NotifLogic.isDuplicate(m, "k", 1000)); assertTrue(NotifLogic.isDuplicate(m, "k", 30_000))
        assertFalse(NotifLogic.isDuplicate(m, "k", 61_500)); assertFalse(NotifLogic.isDuplicate(m, "other", 61_600))
    }
}
