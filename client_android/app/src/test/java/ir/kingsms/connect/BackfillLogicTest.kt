package ir.kingsms.connect

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BackfillLogicTest {
    @Test fun sinceForAllowedRanges() {
        val now = 1_800_000_000_000L
        assertEquals(now - 86_400_000L, BackfillLogic.since(now, 1))
        assertEquals(now - 7 * 86_400_000L, BackfillLogic.since(now, 7))
        assertEquals(now - 30 * 86_400_000L, BackfillLogic.since(now, 30))
    }

    @Test fun rejectsOtherRanges() {
        for (d in listOf(0, -1, 2, 365, Int.MAX_VALUE)) {
            assertFalse(BackfillLogic.valid(d))
            try { BackfillLogic.since(1L, d); throw AssertionError("باید رد می‌شد") } catch (e: IllegalArgumentException) {}
        }
        assertTrue(BackfillLogic.DAYS.all { BackfillLogic.valid(it) })
    }

    @Test fun checkpointNeverMovesBack() {
        assertEquals(100L, BackfillLogic.nextCheckpoint(100, 50))
        assertEquals(200L, BackfillLogic.nextCheckpoint(100, 200))
        assertEquals(100L, BackfillLogic.nextCheckpoint(100, 100))
    }
}
