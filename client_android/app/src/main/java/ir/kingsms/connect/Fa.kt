package ir.kingsms.connect

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/** تاریخ شمسی (هجری خورشیدی) */
object Fa {
    fun jalali(d: LocalDate): Triple<Int, Int, Int> {
        val gdm = intArrayOf(0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334)
        val gy = d.year; val gy2 = if (d.monthValue > 2) gy + 1 else gy
        var days = 355666 + 365 * gy + (gy2 + 3) / 4 - (gy2 + 99) / 100 + (gy2 + 399) / 400 + d.dayOfMonth + gdm[d.monthValue - 1]
        var jy = -1595 + 33 * (days / 12053); days %= 12053
        jy += 4 * (days / 1461); days %= 1461
        if (days > 365) { jy += (days - 1) / 365; days = (days - 1) % 365 }
        val jm = if (days < 186) 1 + days / 31 else 7 + (days - 186) / 30
        val jd = 1 + if (days < 186) days % 31 else (days - 186) % 30
        return Triple(jy, jm, jd)
    }
    private fun at(ms: Long) = Instant.ofEpochMilli(ms).atZone(ZoneId.systemDefault())
    fun date(ms: Long) = jalali(at(ms).toLocalDate()).let { "%04d/%02d/%02d".format(java.util.Locale.US, it.first, it.second, it.third) }
    fun stamp(ms: Long) = date(ms) + " " + "%02d:%02d".format(java.util.Locale.US, at(ms).hour, at(ms).minute)
    fun day(s: String) = runCatching { jalali(LocalDate.parse(s.take(10))).let { "%04d/%02d/%02d".format(java.util.Locale.US, it.first, it.second, it.third) } }.getOrDefault("—")
    fun iso(s: String) = runCatching { stamp(java.time.OffsetDateTime.parse(s).toInstant().toEpochMilli()) }.getOrDefault("—")
}
