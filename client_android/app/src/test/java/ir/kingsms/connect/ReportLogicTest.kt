package ir.kingsms.connect

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ReportLogicTest {
    private fun ok(extra: Map<String, Any?> = emptyMap()): Map<String, Any?> = mapOf(
        "ok" to true, "shop_name" to "فروشگاه", "range" to "7d", "from" to "2026-11-23T20:30:00.000Z", "to" to "2026-11-29T10:00:00.000Z",
        "totals" to mapOf("received" to 10, "confirmed" to 7.0, "needs_review" to "2", "rejected" to 1, "duplicate" to null, "error" to "x", "confirmed_amount" to 12500000L),
        "daily" to listOf(mapOf("date" to "2026-11-28", "received" to 4, "confirmed" to 3, "needs_review" to 1), "junk", mapOf("date" to "2026-11-29")),
        "device" to mapOf("queue_size" to 3, "last_seen_at" to "2026-11-29T10:00:00Z"),
    ) + extra

    @Test fun pathOnlyForKnownRanges() {
        assertEquals("/report?range=today", ReportLogic.path("today"))
        for (r in ReportLogic.RANGES) assertTrue(ReportLogic.path(r).endsWith(r))
        try { ReportLogic.path("../x"); throw AssertionError("باید رد می‌شد") } catch (e: IllegalArgumentException) {}
    }

    @Test fun errorKinds() {
        assertEquals(ReportLogic.Result.Err("offline"), ReportLogic.interpret(-1, null))
        assertEquals(ReportLogic.Result.Err("unauthorized"), ReportLogic.interpret(401, mapOf("ok" to false)))
        assertEquals(ReportLogic.Result.Err("http_error", 500), ReportLogic.interpret(500, null))
        assertEquals(ReportLogic.Result.Err("bad_response"), ReportLogic.interpret(200, null))
        assertEquals(ReportLogic.Result.Err("bad_response"), ReportLogic.interpret(200, mapOf("ok" to "true", "totals" to emptyMap<String, Any?>())))
        assertEquals(ReportLogic.Result.Err("bad_response"), ReportLogic.interpret(200, mapOf("ok" to true)))
    }

    @Test fun parsesAndSanitizes() {
        val r = (ReportLogic.interpret(200, ok()) as ReportLogic.Result.Ok).report
        assertEquals("فروشگاه", r.shop)
        assertEquals(10L, r.totals["received"]); assertEquals(7L, r.totals["confirmed"]); assertEquals(2L, r.totals["needs_review"])
        assertEquals(0L, r.totals["duplicate"]); assertEquals(0L, r.totals["error"]); assertEquals(12_500_000L, r.totals["confirmed_amount"])
        assertEquals(ReportLogic.TOTAL_KEYS.toSet(), r.totals.keys)
        assertEquals(listOf(ReportLogic.Day("2026-11-28", 4, 3, 1), ReportLogic.Day("2026-11-29", 0, 0, 0)), r.daily) // ردیف نامعتبر حذف می‌شود
        assertEquals("2026-11-28", r.from); assertEquals("2026-11-29", r.to); assertEquals(3L, r.queue) // از ردیف‌های روزانه (وقت تهران)، نه ISO/UTC
    }

    @Test fun missingOptionalPartsAreSafe() {
        val r = (ReportLogic.interpret(200, mapOf("ok" to true, "totals" to emptyMap<String, Any?>())) as ReportLogic.Result.Ok).report
        assertEquals("", r.shop); assertEquals(0L, r.queue); assertTrue(r.daily.isEmpty()); assertTrue(r.totals.values.all { it == 0L })
    }

    @Test fun fallsBackToIsoDatesWithoutDaily() {
        val r = (ReportLogic.interpret(200, ok(mapOf("daily" to emptyList<Any>()))) as ReportLogic.Result.Ok).report
        assertEquals("2026-11-23", r.from); assertEquals("2026-11-29", r.to)
    }

    @Test fun longTextIsTruncated() {
        val r = (ReportLogic.interpret(200, ok(mapOf("shop_name" to "x".repeat(500)))) as ReportLogic.Result.Ok).report
        assertEquals(80, r.shop.length)
    }
}
