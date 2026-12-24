package ir.kingsms.connect

import org.junit.Assert.assertEquals
import org.junit.Test

class TokenLogicTest {
    @Test fun decide() {
        assertEquals(TokenLogic.Action.ROTATE, TokenLogic.decide(200, mapOf("token_rotate_due" to true)))
        assertEquals(TokenLogic.Action.OK, TokenLogic.decide(200, mapOf("token_rotate_due" to false)))
        assertEquals(TokenLogic.Action.OK, TokenLogic.decide(200, mapOf("token_rotate_due" to "yes"))) // فقط true واقعی
        assertEquals(TokenLogic.Action.OK, TokenLogic.decide(200, null))
        assertEquals(TokenLogic.Action.ROTATE, TokenLogic.decide(401, mapOf("error" to "token_expired")))
        assertEquals(TokenLogic.Action.REVOKED, TokenLogic.decide(401, mapOf("error" to "unauthorized")))
        assertEquals(TokenLogic.Action.REVOKED, TokenLogic.decide(401, null))
        assertEquals(TokenLogic.Action.OK, TokenLogic.decide(-1, null))
        assertEquals(TokenLogic.Action.OK, TokenLogic.decide(500, mapOf("error" to "x")))
        assertEquals(TokenLogic.Action.OK, TokenLogic.decide(403, mapOf("error" to "token_expired"))) // فقط ۴۰۱
    }

    @Test fun rotateResult() {
        val good = "x".repeat(40)
        assertEquals(TokenLogic.Rotation.Token(good), TokenLogic.rotateResult(200, mapOf("token" to good)))
        assertEquals(TokenLogic.Rotation.Failed, TokenLogic.rotateResult(200, mapOf("token" to "short")))
        assertEquals(TokenLogic.Rotation.Failed, TokenLogic.rotateResult(200, mapOf("token" to 123)))
        assertEquals(TokenLogic.Rotation.Failed, TokenLogic.rotateResult(200, null))
        assertEquals(TokenLogic.Rotation.Revoked, TokenLogic.rotateResult(401, mapOf("error" to "token_expired")))
        assertEquals(TokenLogic.Rotation.Failed, TokenLogic.rotateResult(500, null))
        assertEquals(TokenLogic.Rotation.Failed, TokenLogic.rotateResult(-1, null))
    }
}
