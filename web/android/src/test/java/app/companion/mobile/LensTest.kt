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
        assertEquals(Action.NONE, lens.select())
        lens.move(1, false)
        assertTrue(lens.card().items.single { it.selected }.name == "Due")
        assertEquals(Action.OPEN, lens.select())
        assertEquals(Action.NONE, lens.back())
        assertFalse(lens.menu.inDomain)
        assertEquals(Action.NONE, lens.back())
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
        lens.move(1, true)
        assertEquals(initial - 12, lens.offset)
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
            (1..32).joinToString("\n")
        lens.read(JSONArray().put(JSONObject().put("role", "assistant").put("text", raw)))
        val card = lens.card()
        assertTrue(card.actions.isEmpty())
        assertEquals(11, card.body.lines().size)
        assertEquals(setOf(0), card.headings)
        assertTrue(card.body.startsWith("Titolo\n• Primo\n• Secondo\n**codice**"))
        assertEquals(raw, lens.reply)
        lens.move(-1, true)
        assertEquals(11, lens.offset)
        assertTrue(lens.card().headings.isEmpty())
        assertEquals(card.body.lines().last(), lens.card().body.lines().first())
    }

    @Test fun panelDistinguishesMarkdownAndRolesAfterScrolling() {
        val raw = "> Citazione\n- [x] Fatto\n- [ ] Da fare\n~~~\n**literal**\n~~~\n" + "riga\n".repeat(12)
        lens.read(JSONArray().put(JSONObject().put("role", "user").put("text", "Domanda"))
            .put(JSONObject().put("role", "assistant").put("text", raw)))
        val card = lens.card()
        assertEquals(LineStyle.QUOTE, card.styles[0])
        assertEquals(LineStyle.CODE, card.styles[3])
        assertTrue(card.body.contains("Citazione\n✓ Fatto\n○ Da fare\n**literal**"))
        assertEquals(raw, lens.reply)
        lens.move(-1, false)
        lens.move(-1, false)
        assertEquals(LineStyle.QUESTION, lens.card().styles[0])
        assertEquals(LineStyle.ANSWER, lens.card().styles[2])
        lens.move(-1, true)
        assertTrue(lens.card().styles.isEmpty())
    }

    @Test fun pinchOpensActionsWithoutChangingReadingPosition() {
        lens.read(JSONArray().put(JSONObject().put("role", "assistant")
            .put("text", (1..45).joinToString("\n"))))
        val first = lens.card()
        assertTrue(first.actions.isEmpty())
        lens.move(1, false)
        assertEquals("3", lens.card().body.lines().first())
        lens.move(-1, true)
        val page = lens.card()
        assertEquals("13", page.body.lines().first())
        assertEquals(Action.NONE, lens.select())
        assertEquals(listOf("Rispondi", "Leggi", "Chiudi"), lens.card().actions)
        assertEquals(page.body.lines().take(8), lens.card().body.lines())
        assertEquals(Action.NONE, lens.back())
        assertEquals(page, lens.card())
        lens.move(1, true)
        lens.move(-1, false)
        assertEquals(first, lens.card())
    }

    @Test fun shortLastPageKeepsOnlyOneLineOfOverlap() {
        lens.read(JSONArray().put(JSONObject().put("role", "assistant")
            .put("text", (1..13).joinToString("\n"))))
        val first = lens.card()
        lens.move(-1, true)
        assertEquals("11\n12\n13", lens.card().body)
        lens.move(1, true)
        assertEquals(first, lens.card())
    }

    @Test fun shortLatestAnswerDoesNotJumpBackOnDown() {
        lens.read(JSONArray().put(JSONObject().put("role", "user").put("text", "prima\n".repeat(22)))
            .put(JSONObject().put("role", "assistant").put("text", "ultima")))
        lens.move(1, false)
        lens.move(-1, true)
        assertEquals("ultima", lens.card().body)
    }

    @Test fun titleAndState() {
        for (mode in listOf(Mode.DICTATE, Mode.REVIEW, Mode.ERROR, Mode.WAIT, Mode.MEDIA)) {
            lens.show(mode)
            assertEquals(mode, lens.card().mode)
        }
    }

    // Visual focus follows the same index as the physical pinch, including the send action.
    @Test fun nativeControlsFollowGestures() {
        lens.read(JSONArray().put(JSONObject().put("role", "assistant").put("text", "Hello")))
        assertTrue(lens.card().controls().isEmpty())
        lens.select()
        assertEquals(listOf("Leggi", "Rispondi", "Indietro"), lens.card().controls().map { it.label })
        assertEquals("Rispondi", lens.card().controls().single { it.selected }.label)
        lens.navigate(-1, true)
        assertEquals("Leggi", lens.card().controls().single { it.selected }.label)
        assertEquals(Action.SPEAK, lens.select())
        lens.show(Mode.REVIEW)
        lens.transcribe("Hello")
        repeat(4) {
            val card = lens.card()
            assertEquals(card.actions[card.focus], card.controls().single { it.selected }.label)
            lens.navigate(1, true)
        }
        assertEquals(Action.SEND, lens.select())
    }

    // Native scrolling must receive every paragraph, even across a former page boundary.
    @Test fun nativeReaderNeverMeasuresOrPaginatesTheAnswer() {
        val stock = Lens(compact = true, stock = true) { _, _, _ -> error("Phone measured the answer") }
        val text = "A paragraph with accented letters è and an emoji ✅. ".repeat(20).trim()
        val answer = "## Heading\n$text\n" + (1..15).joinToString("\n") { "Paragraph $it" }
        stock.read(JSONArray().put(JSONObject().put("role", "assistant").put("text", answer)))
        val card = stock.card()
        assertTrue(card.nativeReading)
        assertFalse(card.hasHistory)
        assertEquals(17, card.body.lines().size)
        assertTrue(0 in card.headings)
        assertEquals(text, card.body.lines()[1])
        assertTrue(card.body.endsWith("Paragraph 15"))
        assertEquals(answer, stock.reply)
    }

    // Reading context must not change the TTS target or leave history active in a new chat.
    @Test fun nativeReaderOpensLatestAndKeepsContext() {
        val stock = Lens(compact = true, stock = true)
        val chat = JSONArray()
        listOf("First", "Answer", "Second", "Latest").forEachIndexed { index, text ->
            chat.put(JSONObject().put("role", if (index % 2 == 0) "user" else "assistant").put("text", text))
        }
        stock.read(chat)
        assertEquals("Latest", stock.card().body)
        assertTrue(stock.card().hasHistory)
        stock.toggleHistory()
        assertEquals("Tu\nFirst\nCompanion\nAnswer\nTu\nSecond", stock.card().body)
        assertEquals("Latest", stock.reply)
        stock.toggleHistory()
        assertEquals("Latest", stock.card().body)
        stock.toggleHistory()
        stock.read(JSONArray())
        assertFalse(stock.card().history)
        assertEquals("Nessun messaggio", stock.card().body)
    }

    // List shortcuts share a row. Reading, dictation and draft actions use vertical tiles.
    @Test fun actionLayoutFollowsScreenAndFocus() {
        val list = LensCard("Inbox", "", listOf("Apri", "Preferito ★", "Indietro"), focus = 1)
        assertEquals(listOf("Salva", "Apri", "Indietro"), list.controls().map { it.label })
        assertTrue(list.controls().none { it.stacked })
        assertEquals("Salva", list.controls().single { it.selected }.label)
        for (mode in listOf(Mode.READ, Mode.DICTATE, Mode.REVIEW, Mode.MEDIA)) {
            lens.show(mode)
            if (mode == Mode.READ) lens.select()
            val controls = lens.card().controls()
            assertEquals(3, controls.size)
            assertTrue(controls.all { it.stacked })
            assertEquals(lens.card().actions.first(), controls.single { it.selected }.label)
        }
    }

    // Context is read-only. Only the current message offers reply and speech controls.
    @Test fun nativeFooterKeepsHistoryReadOnly() {
        val card = LensCard("Title", "Text", emptyList(), mode = Mode.READ, nativeReading = true)
        assertEquals(listOf(ReaderControl.REPLY, ReaderControl.SPEAK, ReaderControl.BACK), card.readerActions())
        assertEquals(listOf(ReaderControl.BACK), card.copy(history = true).readerActions())
    }
}
