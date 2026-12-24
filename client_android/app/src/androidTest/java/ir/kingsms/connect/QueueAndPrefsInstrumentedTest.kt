package ir.kingsms.connect

import android.content.Context
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/**
 * آزمون ابزارمند (روی شبیه‌ساز/گوشی): صف SQLite، رمزنگاری Keystore و Prefs واقعی.
 * اجرا: Android Studio ← کلیک راست روی کلاس ← Run، یا  ./gradlew connectedDebugAndroidTest
 * توجه: روی داده‌ی همان برنامه کار می‌کند؛ فقط روی شبیه‌ساز/گوشی آزمایشی اجرا کنید (setUp صف و توکن را پاک می‌کند).
 * این فایل هنوز روی دستگاه واقعی اجرا نشده است.
 */
@RunWith(AndroidJUnit4::class)
class QueueAndPrefsInstrumentedTest {
    private lateinit var ctx: Context
    private val ids = ArrayList<Long>()

    @Before fun setUp() {
        ctx = InstrumentationRegistry.getInstrumentation().targetContext
        Prefs.sp(ctx).edit().clear().commit()
    }

    @After fun tearDown() {
        val db = Db.get(ctx)
        for (id in ids) db.mark(id, "rejected", err = "test") // از صف خارج می‌شود
        db.cleanup(days = 0)
        Prefs.sp(ctx).edit().clear().commit()
    }

    private fun pendingIds(prefix: String) = Db.get(ctx).due(500).filter { it.sender == prefix }

    @Test fun enqueueDedupesAndStoresEncrypted() {
        val db = Db.get(ctx)
        val body = "واریز 1,234,000 ریال " + System.nanoTime()
        assertTrue(db.enqueue("TESTBANK", body, "2026-11-29T10:00:00Z", "phone"))
        assertFalse("همان پیامک دوباره نباید وارد صف شود", db.enqueue("TESTBANK", body, "2026-11-29T10:00:00Z", "phone"))
        val items = pendingIds("TESTBANK").filter { it.body == body }
        ids += items.map { it.id }
        assertEquals(1, items.size)
        // متن در دیتابیس رمزنگاری‌شده است (نه متن ساده)
        val raw = db.readableDatabase.rawQuery("select body_enc from q where id=?", arrayOf(items[0].id.toString())).use { it.moveToFirst(); it.getString(0) }
        assertNotEquals(body, raw); assertFalse(raw.contains("1,234,000"))
    }

    @Test fun markPendingBacksOffAndSentLeavesQueue() {
        val db = Db.get(ctx)
        val body = "m" + System.nanoTime()
        db.enqueue("TESTBANK", body, "2026-11-29T10:01:00Z", "phone")
        val it0 = pendingIds("TESTBANK").first { it.body == body }; ids += it0.id
        db.mark(it0.id, "pending", err = "http 500", attempts = 1)
        assertTrue("بعد از شکست، تا زمان backoff در due نیست", pendingIds("TESTBANK").none { it.body == body })
        db.mark(it0.id, "sent", "confirmed")
        assertTrue(db.recent(50).any { it.contains("sent/confirmed") })
    }

    @Test fun tokenIsEncryptedAtRestAndRoundTrips() {
        assertNull(Prefs.token(ctx))
        Prefs.setToken(ctx, "tok-" + "x".repeat(40))
        assertEquals("tok-" + "x".repeat(40), Prefs.token(ctx))
        assertFalse(Prefs.sp(ctx).getString("token", "")!!.contains("xxxx"))
    }

    @Test fun settingNewTokenClearsRevoked() {
        Prefs.setRevoked(ctx, true); assertTrue(Prefs.revoked(ctx))
        Prefs.setToken(ctx, "n".repeat(40)) // چرخش/جفت‌سازی دوباره
        assertFalse(Prefs.revoked(ctx))
    }
}
