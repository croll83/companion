package app.companion.mobile

import org.json.JSONArray

/** Shortcuts at the top level, complete lists inside domains. Identity never depends on a row number. */
internal class SessionMenu {
    enum class Section(val title: String) {
        UNREAD("Da leggere"), SAVED("Preferiti"), DOMAINS("Domini"), CHATS("Sessioni")
    }
    data class Item(val section: Section, val count: Int, val name: String, val detail: String,
                    val selected: Boolean, val unread: Boolean, val saved: Boolean, val busy: Boolean)

    private data class Chat(val id: String, val name: String, val domain: String, val unread: Boolean, val busy: Boolean, val backend: String)
    private data class Row(val domain: String, val chat: Chat? = null)

    private var chats = emptyList<Chat>()
    private var labels = emptyMap<String, String>()
    private var rows = emptyList<Row>()
    private var domain: String? = null
    private var cursor = 0
    var favorites = emptySet<String>()
        private set
    val inDomain get() = domain != null
    private val current get() = rows.getOrNull(cursor)
    val currentId get() = current?.chat?.id
    val currentName get() = current?.chat?.name.orEmpty()

    private fun label(slug: String) = labels[slug]?.takeIf { it.isNotBlank() }
        ?: slug.ifBlank { "Senza dominio" }

    fun load(entries: JSONArray, domains: JSONArray, saved: Set<String>, target: String?): Boolean {
        val old = current
        labels = (0 until domains.length()).associate {
            val item = domains.getJSONObject(it)
            item.optString("slug") to item.optString("name")
        }
        chats = (0 until entries.length()).map {
            val item = entries.getJSONObject(it)
            Chat(item.getString("id"), item.getString("name"), item.optString("domain"), item.optBoolean("unread"),
                item.optBoolean("busy"), when (item.optString("backend")) {
                    "codex" -> "Codex"
                    "claude" -> "Claude"
                    else -> "Companion"
                })
        }
        favorites = saved
        val match = chats.firstOrNull { it.id == target }
        if (match != null) domain = match.domain
        if (chats.none { it.domain == domain }) domain = null
        rebuild(match?.id ?: old?.chat?.id, old?.domain)
        return match != null
    }

    private fun rebuild(id: String?, preferredDomain: String?) {
        rows = if (domain == null) {
            val shortcuts = chats.filter { it.unread || it.id in favorites }.map { Row(it.domain, it) }
            shortcuts + chats.map { it.domain }.distinct().sortedBy { label(it).lowercase() }.map { Row(it) }
        } else chats.filter { it.domain == domain }.map { Row(it.domain, it) }
        val index = if (id == null) -1 else rows.indexOfFirst { it.chat?.id == id }
        cursor = if (index >= 0) index else rows.indexOfFirst {
            it.chat == null && it.domain == preferredDomain
        }.coerceAtLeast(0)
    }

    fun enterDomain() {
        domain = current?.domain ?: return
        rebuild(null, null)
    }

    fun home() {
        val previous = domain
        domain = null
        rebuild(null, previous)
    }

    fun toggleFavorite() {
        val id = currentId ?: return
        favorites = if (id in favorites) favorites - id else favorites + id
        rebuild(id, current?.domain)
    }

    fun move(step: Int) {
        cursor = (cursor + step).coerceIn(0, rows.lastIndex.coerceAtLeast(0))
    }

    val buttons: List<String> get() = buildList {
        if (current != null) add("Apri")
        if (currentId != null) add(if (currentId in favorites) "★ Togli" else "☆ Salva")
        add(if (inDomain) "Home" else "Esci")
    }

    private fun section(row: Row) = when {
        inDomain -> Section.CHATS
        row.chat == null -> Section.DOMAINS
        row.chat.unread -> Section.UNREAD
        else -> Section.SAVED
    }

    fun card(focus: Int): LensCard {
        val start = (cursor - 1).coerceIn(0, (rows.size - 4).coerceAtLeast(0))
        val counts = rows.groupingBy(::section).eachCount()
        val items = (start until minOf(start + 4, rows.size)).map { i ->
            val row = rows[i]
            val chat = row.chat
            val group = section(row)
            val detail = if (chat == null) {
                val total = chats.count { it.domain == row.domain }
                "$total chat"
            } else listOfNotNull(chat.backend, if (chat.busy) "In corso" else null,
                if (!inDomain) label(row.domain) else null).joinToString(" · ")
            Item(group, counts.getValue(group), chat?.name ?: label(row.domain), detail,
                i == cursor, chat?.unread == true, chat?.id in favorites, chat?.busy == true)
        }
        return LensCard(domain?.let(::label) ?: "Companion", if (items.isEmpty()) "Nessuna sessione" else "",
            buttons, focus, items = items, position = if (items.isEmpty()) "" else "${cursor + 1} / ${rows.size}")
    }
}
