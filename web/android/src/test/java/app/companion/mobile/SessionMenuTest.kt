package app.companion.mobile

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class SessionMenuTest {
    private val lens = Lens()
    private val menu = lens.menu
    private val labels = JSONArray().put(JSONObject().put("slug", "work").put("name", "Lavoro"))
    private fun session(id: String, domain: String, unread: Boolean = false) =
        JSONObject().put("sessionId", id).put("name", id).put("unread", unread).put("domain", domain)

    @Test fun longDraftKeepsTailAndOffersContinuation() {
        lens.show(Lens.Mode.DICTATE)
        val text = (1..30).joinToString("\n") { "Riga $it" }
        lens.transcribe(text)
        assertTrue(lens.card().body.contains("righe 25 a 30 di 30"))
        lens.show(Lens.Mode.REVIEW)
        assertTrue(lens.card().body.contains("righe 1 a 6 di 30"))
        assertEquals(Lens.Action.CONTINUE, lens.select(3))
        assertEquals(text, lens.draft)
        repeat(12) { lens.move(1, false) }
        assertTrue(lens.card().body.endsWith("Riga 30"))
    }

    @Test fun homeShowsCountsAndBackRestoresTheCollection() {
        val raw = JSONArray().put(session("saved", "work")).put(session("new", "other", true))
            .put(session("more", "work")).put(session("gone", "secret").put("archived", true))
        menu.load(Client.sessions(raw, true), labels, setOf("new", "saved"), null)
        lens.show(Lens.Mode.LIST)
        assertEquals(listOf(1, 2, 2), lens.card().shortcuts.map { it.count })
        assertEquals("Apri", lens.card().actions.first())
        assertEquals(Lens.Action.NONE, lens.select())
        assertEquals("new", menu.currentId)
        assertTrue(lens.card().items.single().let { it.unread && it.saved && it.selected })
        assertEquals(Lens.Action.OPEN, lens.select())
        assertEquals(Lens.Action.NONE, lens.back())
        lens.move(1, false)
        lens.select()
        assertEquals(listOf("new", "saved"), lens.card().items.map { it.name })
        lens.move(1, false)
        lens.move(1, true)
        assertEquals(Lens.Action.FAVORITE, lens.select())
        menu.toggleFavorite()
        assertEquals("new", menu.currentId)
        lens.back()
        assertEquals(1, lens.card().selection)
        assertEquals(Lens.Action.CLOSE, lens.back())
    }

    @Test fun domainHasItsOwnCarouselAndBackReturnsToSameDomain() {
        val raw = JSONArray().put(session("a", "work")).put(session("b", "other"))
        menu.load(Client.sessions(raw, true), labels, emptySet(), null)
        lens.show(Lens.Mode.LIST)
        assertEquals(2, lens.card().selection)
        lens.select()
        assertEquals("Lavoro", lens.card().items.first().name)
        lens.move(1, false)
        lens.select()
        assertTrue(menu.inDomain)
        assertEquals("b", menu.currentId)
        assertEquals("other", lens.card().title)
        assertEquals(Lens.Action.NONE, lens.back())
        assertEquals("other", lens.card().items.single { it.selected }.name)
        assertEquals(Lens.Action.NONE, lens.back())
        assertEquals(2, lens.card().selection)
    }

    @Test fun deepLinkAndLargeDomainDoNotDependOnBinderLimit() {
        val raw = JSONArray()
        repeat(112) { raw.put(session("chat$it", "work").put("backendType", if (it % 2 == 0) "codex" else "claude")) }
        val external = Client.sessions(raw)
        assertEquals(100, external.length())
        assertFalse(external.getJSONObject(0).has("domain"))
        val all = Client.sessions(raw, true)
        assertTrue(menu.load(all, labels, emptySet(), "chat110"))
        assertEquals("chat110", menu.currentId)
        assertEquals("codex", menu.backend)
        menu.move(1)
        assertEquals("chat111", menu.currentId)
        assertEquals("claude", menu.backend)
        assertEquals("chat111", menu.card(0).items.single { it.selected }.name)
        menu.back()
        assertEquals("112 chat", menu.card(0).items.single().detail)
    }

    @Test fun emptyCollectionsAlwaysHaveAWayBack() {
        menu.load(Client.sessions(JSONArray().put(session("one", "")), true), JSONArray(), emptySet(), null)
        lens.show(Lens.Mode.LIST)
        lens.select()
        assertEquals("Senza dominio", lens.card().items.single().name)
        lens.select()
        menu.load(JSONArray(), JSONArray(), emptySet(), null)
        assertTrue(menu.isHome)
        lens.select()
        assertEquals(listOf("Indietro"), lens.card().actions)
        lens.select()
        assertTrue(menu.isHome)
    }

    @Test fun selectedChatSurvivesReorderAndMovesOutAfterRead() {
        val a = session("a", "work", true)
        val b = session("b", "work", true)
        val saved = setOf("b")
        menu.load(Client.sessions(JSONArray().put(a).put(b), true), labels, saved, null)
        menu.enter()
        menu.move(1)
        menu.load(Client.sessions(JSONArray().put(b).put(a), true), labels, saved, null)
        assertEquals("b", menu.currentId)
        b.put("unread", false)
        menu.load(Client.sessions(JSONArray().put(b).put(a), true), labels, saved, null)
        assertEquals("a", menu.currentId)
        menu.back()
        menu.move(1)
        menu.enter()
        assertEquals("b", menu.currentId)
        menu.toggleFavorite()
        assertTrue(menu.favorites.isEmpty())
        assertNull(menu.currentId)
    }

    @Test fun windowTracksSelectionAndStatus() {
        val raw = JSONArray()
        repeat(8) { i ->
            raw.put(session("item$i", "work", true).put("busy", i == 5)
                .put("backendType", if (i == 5) "codex" else "claude"))
        }
        menu.load(Client.sessions(raw, true), labels, setOf("item6"), null)
        menu.enter()
        menu.move(5)
        val card = menu.card(0)
        assertEquals(listOf("item4", "item5", "item6"), card.items.map { it.name })
        assertEquals("6 / 8", card.position)
        val row = card.items.single { it.selected }
        assertEquals("codex", row.backend)
        assertEquals("Lavoro · In corso", row.detail)
        assertTrue(row.unread)
        menu.move(1)
        assertTrue(menu.card(0).items.single { it.selected }.saved)
    }

    // Real glasses may consume Back. A right swipe must never exit from Home.
    @Test fun rightReturnsOneLevelWithoutLosingTheCursor() {
        val raw = JSONArray().put(session("a", "work")).put(session("b", "work"))
        menu.load(Client.sessions(raw, true), labels, emptySet(), "b")
        lens.read(JSONArray().put(JSONObject().put("role", "assistant").put("text", "Hello")))
        lens.select()
        assertEquals(Lens.Action.LIST, lens.navigate(1, true))
        lens.show(Lens.Mode.LIST)
        assertEquals("b", menu.currentId)
        assertEquals(Lens.Action.NONE, lens.navigate(1, true))
        assertEquals("Lavoro", lens.card().items.single().name)
        assertEquals(Lens.Action.NONE, lens.navigate(1, true))
        assertTrue(menu.isHome)
        assertEquals(Lens.Action.NONE, lens.navigate(1, true))
    }

    // A horizontal gesture only changes the highlighted control, even at the edges.
    @Test fun listButtonsMatchTheirVisualOrderAndRequireConfirmation() {
        val raw = JSONArray().put(session("a", "work")).put(session("b", "work"))
        menu.load(Client.sessions(raw, true), labels, emptySet(), "b")
        lens.show(Lens.Mode.LIST)
        fun swipe(step: Int, label: String) {
            assertEquals(Lens.Action.NONE, lens.navigate(step, true, quickBack = false))
            assertEquals(label, lens.card().controls().single { it.selected }.label)
        }
        swipe(-1, "Salva")
        swipe(-1, "Salva")
        swipe(1, "Apri")
        swipe(1, "Indietro")
        swipe(1, "Indietro")
        assertEquals("b", menu.currentId)
        lens.navigate(-1, false, quickBack = false)
        assertEquals("a", menu.currentId)
        assertEquals(0, lens.focus)
        swipe(1, "Indietro")
        lens.select()
        assertEquals("Lavoro", lens.card().items.single().name)
        swipe(-1, "Apri")
        swipe(1, "Indietro")
        assertFalse(menu.isHome)
        lens.select()
        assertTrue(menu.isHome)
        swipe(1, "Esci")
        swipe(-1, "Apri")
        assertTrue(menu.isHome)
    }

    // Favorite changes require confirmation and reconcile with phone edits.
    @Test fun leftShowsStarAndRightCancels() {
        val raw = JSONArray().put(session("a", "work"))
        menu.load(Client.sessions(raw, true), labels, emptySet(), "a")
        lens.show(Lens.Mode.LIST)
        lens.navigate(-1, true)
        assertEquals("Preferito ★", lens.card().actions[lens.focus])
        lens.navigate(1, true)
        assertEquals(Lens.Action.OPEN, lens.select())
        lens.navigate(-1, true)
        assertEquals(Lens.Action.FAVORITE, lens.select())
        menu.toggleFavorite()
        assertTrue(lens.card().items.single().saved)
        menu.syncFavorites(emptySet())
        assertFalse(lens.card().items.single().saved)
    }

    // Two page swipes in opposite directions keep the reading position in fast mode.
    @Test fun fastReadingAndActions() {
        val reader = Lens(compact = true)
        reader.read(JSONArray().put(JSONObject().put("role", "assistant").put("text", "row\n".repeat(22))))
        val start = reader.offset
        reader.navigate(-1, true)
        assertEquals(start + 8, reader.offset)
        reader.navigate(1, true)
        assertEquals(start, reader.offset)
        reader.select()
        reader.navigate(-1, true)
        assertEquals(Lens.Action.SPEAK, reader.select())
    }

    // A read receipt must not redirect a reply to the next unread conversation.
    @Test fun markReadDefersFilteringUntilBack() {
        val raw = JSONArray().put(session("a", "work", true)).put(session("b", "work", true))
        menu.load(Client.sessions(raw, true), labels, emptySet(), null)
        menu.enter()
        menu.markRead("a", false)
        assertEquals("a", menu.currentId)
        menu.syncFavorites(emptySet())
        assertEquals("b", menu.currentId)
        menu.markRead("b", true)
        assertNull(menu.currentId)
    }
}
