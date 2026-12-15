package app.companion.mobile

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import app.companion.mobile.Lens.Mode
import app.companion.mobile.Lens.Action

class LensTest {
    private val lens = Lens()

    // Navigation changes the selected session without sending or closing the underlying CLI.
    @Test fun listAndClose() {
        val sessions = JSONArray()
        for (name in listOf("Uno", "Due", "Tre")) {
            sessions.put(JSONObject().put("id", name).put("name", name).put("domain", "work"))
        }
        lens.menu.load(sessions, JSONArray(), emptySet(), null)
        lens.show(Mode.LIST)
        assertEquals(Action.NONE, lens.select())
        lens.move(1, false)
        assertTrue(lens.card().items.single { it.selected }.name == "Due")
        assertEquals(Action.OPEN, lens.select())
        assertEquals(Action.NONE, lens.back())
        assertFalse(lens.menu.inDomain)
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
        assertEquals(initial - 10, lens.offset)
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
        assertEquals(Action.SEND, lens.select())
        lens.media = "Foto"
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

    @Test fun wordBoundariesAndLongTokens() {
        assertEquals(listOf("un esempio", "completo"), Lens.wrap("un esempio completo", 12))
        assertEquals(listOf("parola", "lunga"), Lens.wrap("parola lunga", 6))
        assertEquals(listOf("ciao", "🚀🚀🚀🚀", "🚀"), Lens.wrap("ciao 🚀🚀🚀🚀🚀", 4))
        assertEquals(listOf("abc", "def", "ghi"), Lens.wrap("abcdefghi", 3))
    }

    @Test fun measuredLinesRespectCharacterBoundaries() {
        val fit = { _: String, _: Int, _: Boolean -> 4 }
        assertEquals(listOf("abc", "🚀de"), Lens.wrap("abc🚀de", fit = fit))
        assertEquals(listOf("ab", "cd", "efg"), Lens.wrap("ab cd efg", fit = fit))
    }

    @Test fun compactMarkdownReader() {
        val raw = "## Titolo\n\n- **Primo**\n- [Secondo](https://example.org)\n```\n**codice**\n```\n" +
            (1..12).joinToString("\n")
        lens.read(JSONArray().put(JSONObject().put("role", "assistant").put("text", raw)))
        val card = lens.card()
        assertTrue(card.reading)
        assertEquals(8, card.body.lines().size)
        assertEquals(setOf(0, 1), card.headings)
        assertTrue(card.body.startsWith("Companion\nTitolo\n• Primo\n• Secondo\n**codice**"))
        assertEquals(raw, lens.reply)
        lens.move(1, true)
        assertEquals(8, lens.offset)
        assertTrue(lens.card().headings.isEmpty())
        assertEquals("4", lens.card().body.lines().first())
    }

    @Test fun panelDistinguishesMarkdownAndRolesAfterScrolling() {
        val raw = "> Citazione\n- [x] Fatto\n- [ ] Da fare\n~~~\n**literal**\n~~~\n" + "riga\n".repeat(12)
        lens.read(JSONArray().put(JSONObject().put("role", "user").put("text", "Domanda"))
            .put(JSONObject().put("role", "assistant").put("text", raw)))
        val card = lens.card()
        assertEquals(LineStyle.ANSWER, card.styles[0])
        assertEquals(LineStyle.QUOTE, card.styles[1])
        assertEquals(LineStyle.CODE, card.styles[4])
        assertTrue(card.body.contains("Citazione\n✓ Fatto\n○ Da fare\n**literal**"))
        assertEquals(raw, lens.reply)
        lens.move(-1, false)
        assertEquals(LineStyle.QUESTION, lens.card().styles[0])
        assertEquals(LineStyle.ANSWER, lens.card().styles[2])
        lens.move(1, true)
        assertTrue(lens.card().styles.isEmpty())
        assertNotEquals(card.position, lens.card().position)
    }

    @Test fun titleAndState() {
        assertEquals("abc…", "abc🚀xyz".caption(4))
        assertEquals("a b", "a\n b".caption(8))
        for (mode in listOf(Mode.DICTATE, Mode.REVIEW, Mode.ERROR, Mode.WAIT, Mode.MEDIA)) {
            lens.show(mode)
            assertEquals(mode, lens.card().mode)
        }
    }
}
