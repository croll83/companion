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

    @Test fun unreadThenFavoritesThenDomains() {
        val raw = JSONArray().put(session("saved", "work")).put(session("new", "other", true))
            .put(session("more", "work")).put(session("gone", "secret").put("archived", true))
        val data = Client.sessions(raw, true)
        val saved = setOf("new", "saved")
        menu.load(data, labels, saved, null)
        lens.show(Lens.Mode.LIST)
        assertEquals(listOf("new", "saved", "Lavoro", "other"), lens.card().items.map { it.name })
        assertTrue(lens.card().items.first().let { it.unread && it.saved && it.selected })
        assertEquals("new", menu.currentId)
        lens.move(1, false)
        assertTrue(lens.card().items.single { it.selected }.section == SessionMenu.Section.SAVED)
        assertEquals("saved", menu.currentId)
        lens.move(1, false)
        assertEquals(Lens.Action.NONE, lens.select())
        assertTrue(menu.inDomain)
        assertTrue(lens.card().title.contains("Lavoro"))
        assertTrue(lens.card().items.any { it.name == "more" })
        assertFalse(lens.card().items.any { it.name == "new" })
        lens.move(1, false)
        lens.move(1, true)
        assertEquals(Lens.Action.FAVORITE, lens.select())
        menu.toggleFavorite()
        assertTrue(menu.favorites.contains("more"))
        assertEquals("more", menu.currentId)
        assertEquals(Lens.Action.NONE, lens.select(2))
        assertTrue(lens.card().items.single { it.selected }.name == "Lavoro")
        assertEquals(Lens.Action.CLOSE, lens.back())
        assertEquals(saved + "more", menu.favorites)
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
        menu.move(1)
        assertEquals("chat111", menu.currentId)
        assertTrue(menu.card(0).items.single { it.selected }.name == "chat111")
        menu.home()
        assertTrue(menu.card(0).items.single().detail == "112 chat")
    }

    @Test fun favoritesPersistByIdAndReadChatsMoveOutOfUnread() {
        val raw = JSONArray().put(session("chat", "work", true))
        menu.load(Client.sessions(raw, true), labels, emptySet(), null)
        menu.toggleFavorite()
        raw.getJSONObject(0).put("unread", false)
        val second = SessionMenu()
        second.load(Client.sessions(raw, true), labels, menu.favorites, null)
        assertEquals("chat", second.currentId)
        assertTrue(second.card(0).items.single { it.selected }.section == SessionMenu.Section.SAVED)
        second.toggleFavorite()
        assertNull(second.currentId)
        assertTrue(second.card(0).items.single { it.selected }.name == "Lavoro")
    }

    @Test fun missingDomainAndEmptyList() {
        menu.load(Client.sessions(JSONArray().put(session("one", "")), true), JSONArray(), emptySet(), null)
        assertTrue(menu.card(0).items.single().name == "Senza dominio")
        menu.enterDomain()
        menu.load(JSONArray(), JSONArray(), emptySet(), null)
        assertFalse(menu.inDomain)
        assertEquals(listOf("Esci"), menu.buttons)
    }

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

    @Test fun windowTracksSelectionAndStatusAcrossSections() {
        val raw = JSONArray()
        repeat(8) { i ->
            raw.put(session("item$i", "work", i < 6).put("busy", i == 5)
                .put("backendType", if (i == 5) "codex" else "claude"))
        }
        menu.load(Client.sessions(raw, true), labels, setOf("item6"), null)
        menu.move(5)
        val card = menu.card(0)
        assertEquals(4, card.items.size)
        assertEquals("6 / 8", card.position)
        val row = card.items.single { it.selected }
        assertEquals("Codex · In corso · Lavoro", row.detail)
        assertEquals(6, row.count)
        assertTrue(row.busy && row.unread)
        menu.move(1)
        assertEquals("Claude · Lavoro", menu.card(0).items.single { it.selected }.detail)
        menu.move(1)
        menu.enterDomain()
        assertTrue(menu.card(0).items.all { it.section == SessionMenu.Section.CHATS && it.count == 8 })
    }
}
