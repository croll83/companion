package app.companion.mobile

import org.json.JSONArray

/** Shortcuts at the top level, complete lists inside domains. Identity never depends on a row number. */
internal class SessionMenu {
    private data class Chat(val id: String, val name: String, val domain: String, val unread: Boolean)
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
            Chat(item.getString("id"), item.getString("name"), item.optString("domain"), item.optBoolean("unread"))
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

    fun card(focus: Int): LensCard {
        val title = if (inDomain) label(domain!!).take(20) + " · " + rows.size
            else "Home · " + when {
                current?.chat?.unread == true -> "Da leggere"
                currentId != null -> "Preferiti"
                else -> "Domini"
            }
        val start = (cursor - 1).coerceIn(0, (rows.size - 5).coerceAtLeast(0))
        val body = rows.indices.drop(start).take(5).joinToString("\n") { i ->
            val row = rows[i]
            val chat = row.chat
            val prefix = if (i == cursor) "› " else "  "
            if (chat == null) prefix + "▸ " + label(row.domain).take(23) + " (" + chats.count { it.domain == row.domain } + ")"
            else prefix + (if (chat.unread) "● " else "") + (if (chat.id in favorites) "★ " else "") + chat.name.take(27)
        }
        return LensCard(title, body.ifEmpty { "Nessuna sessione" }, buttons, focus)
    }
}
