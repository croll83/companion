package app.companion.mobile

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import app.companion.mobile.Lens.Mode
import app.companion.mobile.Lens.Action

class LensTest {
    private val lens = Lens().apply { names = listOf("Uno", "Due", "Tre") }

    // Navigation changes the selected session without sending or closing the underlying CLI.
    @Test fun listAndClose() {
        lens.show(Mode.LIST)
        lens.move(1, false)
        assertTrue(lens.card().body.contains("› Due"))
        assertEquals(Action.OPEN, lens.select())
        assertEquals(Action.CLOSE, lens.back())
        lens.move(1, true)
        assertEquals(Action.CLOSE, lens.select())
    }

    // Ensure the latest answer is visible and a horizontal swipe travels further.
    @Test fun reading() {
        val history = JSONArray()
        repeat(4) { i -> history.put(JSONObject().put("role", if (i % 2 == 0) "user" else "assistant")
            .put("text", "message$i\n" + "example\n".repeat(12))) }
        lens.read(history)
        assertTrue(lens.card().body.contains("message3"))
        val initial = lens.offset
        lens.move(-1, false)
        assertEquals(initial - 2, lens.offset)
        lens.move(-1, true)
        assertEquals(initial - 8, lens.offset)
        assertEquals(Action.NONE, lens.select())
        lens.move(1, true)
        assertEquals(Action.SPEAK, lens.select())
        lens.move(1, true)
        assertEquals(Action.LIST, lens.select())
        lens.back()
        assertEquals(Action.LIST, lens.back())
    }

    // A final transcription alone cannot send. Review requires a separate explicit selection.
    @Test fun noAccidentalSend() {
        lens.show(Mode.DICTATE)
        lens.draft = "Testo"
        assertEquals(Action.REVIEW, lens.select())
        lens.show(Mode.REVIEW)
        assertEquals(Action.SEND, lens.select())
        assertEquals(Action.DICTATE, lens.back())
        lens.draft = " "
        assertEquals(Action.NONE, lens.select())
        lens.draft = "a".repeat(2001)
        assertEquals(Action.NONE, lens.select())
        lens.show(Mode.WAIT)
        assertEquals(Action.CLOSE, lens.select())
    }

    // A capture or file selection must return to the draft for confirmation.
    @Test fun attachments() {
        lens.show(Mode.REVIEW)
        assertEquals(Action.NONE, lens.select(2))
        assertEquals(Mode.MEDIA, lens.mode)
        assertEquals(Action.PHOTO, lens.select(0))
        assertEquals(Action.VIDEO, lens.select(1))
        assertEquals(Action.LIBRARY, lens.select(2))
        lens.back()
        lens.media = "Foto"
        assertEquals(Action.REMOVE, lens.select(2))
        assertThrows(IllegalArgumentException::class.java) { Media("image/png", ByteArray(0)) }
        assertThrows(IllegalArgumentException::class.java) { Media("video/mp4", ByteArray(10485761)) }
    }
}
