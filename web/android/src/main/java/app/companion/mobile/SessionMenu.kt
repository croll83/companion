package app.companion.mobile

import org.json.JSONArray

/** Home opens one collection. A domain is the only collection with another level. */
internal class SessionMenu {
    enum class Section(val title: String) {
        UNREAD("Da leggere"), SAVED("Preferiti"), DOMAINS("Domini")
    }
    data class Shortcut(val section: Section, val count: Int)
    data class Item(val name: String, val detail: String, val backend: String?,
                    val selected: Boolean, val unread: Boolean, val saved: Boolean)
    private data class Chat(val id: String, val name: String, val domain: String,
                            val unread: Boolean, val busy: Boolean, val backend: String)

    private var chats = emptyList<Chat>()
    private var labels = emptyMap<String, String>()
    private var domains = emptyList<String>()
    private var rows = emptyList<Chat>()
    private var section: Section? = null
    private var domain: String? = null
    private var cursor = 0
    var favorites = emptySet<String>()
        private set
    val isHome get() = section == null
    val inDomain get() = domain != null
    private val domainList get() = section == Section.DOMAINS && domain == null
    private val current get() = rows.getOrNull(cursor)
    val currentId get() = current?.id
    val currentName get() = current?.name.orEmpty()
    val backend get() = current?.backend
    private val size get() = when {
        isHome -> Section.entries.size
        domainList -> domains.size
        else -> rows.size
    }

    private fun label(slug: String) = labels[slug]?.takeIf { it.isNotBlank() }
        ?: slug.ifBlank { "Senza dominio" }

    fun load(entries: JSONArray, names: JSONArray, saved: Set<String>, target: String?): Boolean {
        val old = currentId
        val oldDomain = if (domainList) domains.getOrNull(cursor) else domain
        labels = (0 until names.length()).associate {
            val item = names.getJSONObject(it)
            item.optString("slug") to item.optString("name")
        }
        chats = (0 until entries.length()).map {
            val item = entries.getJSONObject(it)
            Chat(item.getString("id"), item.getString("name"), item.optString("domain"),
                item.optBoolean("unread"), item.optBoolean("busy"), item.optString("backend"))
        }
        domains = chats.map { it.domain }.distinct().sortedBy { label(it).lowercase() }
        favorites = saved
        val match = chats.firstOrNull { it.id == target }
        if (match != null) {
            section = Section.DOMAINS
            domain = match.domain
        } else if (domain !in domains) domain = null
        if (domainList) cursor = domains.indexOf(oldDomain).coerceAtLeast(0)
        rebuild(match?.id ?: old)
        if (chats.isEmpty()) home()
        else if (isHome && old == null && cursor == 0 && chats.none { it.unread }) {
            cursor = if (chats.any { it.id in favorites }) Section.SAVED.ordinal else Section.DOMAINS.ordinal
        }
        return match != null
    }

    private fun rebuild(id: String? = null) {
        rows = when (section) {
            Section.UNREAD -> chats.filter { it.unread }
            Section.SAVED -> chats.filter { it.id in favorites }
            Section.DOMAINS -> chats.filter { it.domain == domain }
            null -> emptyList()
        }
        val index = rows.indexOfFirst { it.id == id }
        cursor = if (index >= 0) index else cursor.coerceIn(0, (size - 1).coerceAtLeast(0))
    }

    fun enter() {
        when {
            isHome -> section = Section.entries[cursor]
            domainList -> domain = domains.getOrNull(cursor) ?: return
            else -> return
        }
        cursor = 0
        rebuild()
    }

    fun home() {
        cursor = section?.ordinal ?: cursor
        domain = null
        section = null
        rebuild()
    }

    fun back() {
        if (!inDomain) return home()
        cursor = domains.indexOf(domain).coerceAtLeast(0)
        domain = null
        rebuild()
    }

    fun markRead(id: String, inList: Boolean) {
        val selected = currentId
        chats = chats.map { if (it.id == id) it.copy(unread = false) else it }
        // Keep the open conversation bound to its ID until we return to the menu.
        if (inList) rebuild(selected)
    }

    fun syncFavorites(saved: Set<String>) {
        val id = currentId
        favorites = saved
        rebuild(id)
    }

    fun toggleFavorite() {
        val id = currentId ?: return
        syncFavorites(if (id in favorites) favorites - id else favorites + id)
    }

    fun move(step: Int) {
        cursor = (cursor + step).coerceIn(0, (size - 1).coerceAtLeast(0))
    }

    val buttons: List<String> get() = buildList {
        if (this@SessionMenu.size > 0) add("Apri")
        if (currentId != null) add(if (currentId in favorites) "Rimuovi ★" else "Preferito ★")
        add(if (isHome) "Esci" else "Indietro")
    }

    fun card(focus: Int): LensCard {
        if (isHome) return LensCard("Companion", "", buttons, focus, shortcuts = listOf(
            Shortcut(Section.UNREAD, chats.count { it.unread }),
            Shortcut(Section.SAVED, chats.count { it.id in favorites }),
            Shortcut(Section.DOMAINS, domains.size)
        ), selection = cursor)
        val items = (maxOf(cursor - 1, 0) until minOf(cursor + 2, size)).map { i ->
            if (domainList) {
                val slug = domains[i]
                val members = chats.filter { it.domain == slug }
                Item(label(slug), "${members.size} chat", null, i == cursor, members.any { it.unread }, false)
            } else {
                val chat = rows[i]
                val detail = label(chat.domain) + if (chat.busy) " · In corso" else if (chat.unread) " · Da leggere" else ""
                Item(chat.name, detail, chat.backend, i == cursor, chat.unread, chat.id in favorites)
            }
        }
        return LensCard(domain?.let(::label) ?: checkNotNull(section).title,
            if (items.isEmpty()) "Nessuna sessione" else "", buttons, focus, items = items,
            position = if (size == 0) "" else "${cursor + 1} / $size", section = section, sessionId = currentId)
    }
}
