package ir.kingsms.connect

import org.junit.Assert.*
import org.junit.Test

class HealthLogicTest {
    private fun h(b: Int? = 80, ch: Boolean? = false, net: Boolean? = true, sms: Boolean? = true, opt: Boolean? = false, n: Boolean? = true) =
        HealthSnapshot(b, ch, net, sms, opt, n)

    @Test fun healthyIsOk() = assertEquals(HealthLogic.Level.OK, HealthLogic.level(HealthLogic.issues(h())))
    @Test fun noSmsPermIsBad() { val i = HealthLogic.issues(h(sms = false)); assertEquals(listOf(HealthLogic.Issue.NO_SMS_PERM), i); assertEquals(HealthLogic.Level.BAD, HealthLogic.level(i)) }
    @Test fun noNetIsBad() = assertEquals(HealthLogic.Level.BAD, HealthLogic.level(HealthLogic.issues(h(net = false))))
    @Test fun criticalBatteryBadUnlessCharging() {
        assertEquals(HealthLogic.Level.BAD, HealthLogic.level(HealthLogic.issues(h(b = 4))))
        assertEquals(HealthLogic.Level.OK, HealthLogic.level(HealthLogic.issues(h(b = 4, ch = true))))
    }
    @Test fun lowBatteryAndOptAreWarn() {
        assertEquals(listOf(HealthLogic.Issue.BATTERY_LOW), HealthLogic.issues(h(b = 10)))
        assertEquals(HealthLogic.Level.WARN, HealthLogic.level(HealthLogic.issues(h(opt = true))))
    }
    @Test fun unknownIsNeverAProblem() = assertTrue(HealthLogic.issues(HealthSnapshot(null, null, null, null, null, null)).isEmpty())
    @Test fun badIssuesComeFirst() = assertEquals(
        listOf(HealthLogic.Issue.NO_SMS_PERM, HealthLogic.Issue.BATTERY_OPT), HealthLogic.issues(h(sms = false, opt = true)))
    @Test fun toMapDropsNullsAndClamps() {
        val m = HealthLogic.toMap(HealthSnapshot(150, null, true, null, false, null))
        assertEquals(mapOf<String, Any>("battery" to 100, "net" to true, "battery_opt" to false), m)
    }
    @Test fun issueStringKeysExistInBothLanguages() = HealthLogic.Issue.values().forEach {
        assertTrue(it.key, Strings.FA.containsKey(it.key)); assertTrue(it.key, Strings.EN.containsKey(it.key))
    }
}
