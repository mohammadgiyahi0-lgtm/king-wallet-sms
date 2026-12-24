package ir.kingsms.connect

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SoundWidgetLogicTest {
    @Test fun soundKinds() {
        assertEquals(SoundLogic.Kind.ALERT, SoundLogic.kind("needs_review", 0, 50_000_000))
        assertEquals(SoundLogic.Kind.PAY, SoundLogic.kind("confirmed", 1_000_000, 50_000_000))
        assertEquals(SoundLogic.Kind.BIG, SoundLogic.kind("confirmed", 50_000_000, 50_000_000))
        assertEquals(SoundLogic.Kind.PAY, SoundLogic.kind("confirmed", 99_000_000, 0)) // سقف صفر = مبلغ بزرگ خاموش
        assertNull(SoundLogic.kind("duplicate", 10, 5)); assertNull(SoundLogic.kind("recorded", 10, 5)); assertNull(SoundLogic.kind(null, 10, 5))
    }

    @Test fun parseBig() {
        assertEquals(75_000_000L, SoundLogic.parseBig("۷۵٬۰۰۰٬۰۰۰")); assertEquals(75_000_000L, SoundLogic.parseBig("75,000,000"))
        assertEquals(SoundLogic.DEFAULT_BIG, SoundLogic.parseBig("abc")); assertEquals(SoundLogic.DEFAULT_BIG, SoundLogic.parseBig(""))
    }

    @Test fun widgetState() {
        assertEquals(0, WidgetLogic.state(false, 1)); assertEquals(2, WidgetLogic.state(true, 0))
        assertEquals(1, WidgetLogic.state(true, 1)); assertEquals(1, WidgetLogic.state(true, -1))
    }
}
