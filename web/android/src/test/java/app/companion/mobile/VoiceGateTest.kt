package app.companion.mobile

import org.junit.Assert.*
import org.junit.Test

class VoiceGateTest {
    private val gate = VoiceGate()
    private var starts = 0

    private fun receive(source: VoiceSource, time: Long) =
        gate.launch(source, time) { starts++; true }

    // Android and DAT can arrive in either order. The second callback must still be acknowledged.
    @Test fun oneStartForEachPair() {
        for (first in VoiceSource.entries) {
            assertTrue(receive(first, 0))
            assertTrue(receive(VoiceSource.entries.single { it != first }, 300))
        }
        assertEquals(2, starts)
    }

    // A denied background start must not consume the upcoming foreground opportunity.
    @Test fun blockedStartCanRetryImmediately() {
        assertFalse(gate.launch(VoiceSource.STREAM, 0) { false })
        assertTrue(receive(VoiceSource.LAUNCHER, 20))
        assertEquals(1, starts)
    }

    // Exit and system dismissal both end the pairing window.
    @Test fun immediateReopenAfterExit() {
        receive(VoiceSource.LAUNCHER, 0)
        gate.reset()
        receive(VoiceSource.STREAM, 400)
        assertEquals(2, starts)
    }

    // Separate commands from a single source and late arrivals remain actionable.
    @Test fun separateCommands() {
        receive(VoiceSource.STREAM, 0)
        receive(VoiceSource.STREAM, 900)
        receive(VoiceSource.LAUNCHER, 3000)
        assertEquals(3, starts)
    }
}
