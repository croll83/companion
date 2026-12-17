package app.companion.mobile

import org.json.JSONArray
import java.text.BreakIterator

internal data class LensCard(val title: String, val body: String, val actions: List<String>, val focus: Int = 0,
    val headings: Set<Int> = emptySet(),
    val items: List<SessionMenu.Item> = emptyList(), val position: String = "",
    val shortcuts: List<SessionMenu.Shortcut> = emptyList(), val selection: Int = 0,
    val section: SessionMenu.Section? = null, val backend: String? = null,
    val sessionId: String? = null,
    val nativeReading: Boolean = false, val history: Boolean = false, val hasHistory: Boolean = false,
    val styles: Map<Int, LineStyle> = emptyMap(), val mode: Lens.Mode = Lens.Mode.LIST)

internal enum class LineStyle { QUESTION, ANSWER, QUOTE, CODE }

internal class Lens(private val compact: Boolean = false, private val stock: Boolean = false, private val fit: ((String, Int, Boolean) -> Int)? = null) {
    enum class Mode { LIST, READ, DICTATE, REVIEW, MEDIA, WAIT, ERROR }
    enum class Action { NONE, OPEN, CLOSE, LIST, FAVORITE, SPEAK, DICTATE, CONTINUE, REVIEW, SEND, PHOTO, LIBRARY, VIDEO, REMOVE }
    var mode = Mode.WAIT
    val menu = SessionMenu()
    var focus = 0
    var offset = 0
    var reply = ""
    var draft = ""
    var media = ""
    var notice = ""
    private var lastMessage = 0
    private var history = false
    private var transcript = listOf<String>()
    private val styles = mutableMapOf<Int, LineStyle>()
    private val headings = mutableSetOf<Int>()
    private val pageSize get() = if (mode == Mode.READ) (if (compact) 9 else 11) else 6
    private val lines get() = if (mode == Mode.READ) transcript else wrap(draft, fit = fit)
    private val buttons get() = when (mode) {
        Mode.READ -> listOf("Rispondi", "Leggi", "Chiudi")
        Mode.DICTATE -> listOf("Fine", "Cancella", "Esci")
        Mode.REVIEW -> listOf("Invia", "Rifai", if (media.isEmpty()) "Allega" else "Togli", "Continua")
        Mode.MEDIA -> listOf("Foto", "Video", "Libreria", "Indietro")
        Mode.LIST -> menu.buttons
        Mode.WAIT -> listOf("Chiudi")
        Mode.ERROR -> listOf("Sessioni", "Esci")
    }

    fun show(next: Mode, message: String = "") {
        mode = next
        notice = message
        focus = if (next == Mode.READ) -1 else 0
        offset = 0
    }

    fun read(chat: JSONArray) {
        show(Mode.READ)
        draft = ""
        media = ""
        reply = ""
        history = false
        lastMessage = 0
        val rows = mutableListOf<String>()
        headings.clear()
        styles.clear()
        for (i in 0 until chat.length()) {
            val item = chat.getJSONObject(i)
            val agent = item.getString("role") == "assistant"
            val text = item.getString("text")
            if (agent) {
                reply = text
                offset = rows.size
            } else reply = ""
            lastMessage = rows.size
            styles[rows.size] = if (agent) LineStyle.ANSWER else LineStyle.QUESTION
            headings.add(rows.size)
            rows.add(if (agent) "Companion" else "Tu")
            var code = false
            for (raw in text.lineSequence()) {
                val line = raw.trim()
                if (line.startsWith("```") || line.startsWith("~~~")) {
                    code = !code
                    continue
                }
                if (line.isEmpty()) continue
                val quote = !code && line.startsWith("> ")
                val heading = !code && (titleMarker.containsMatchIn(line) || strong.matches(line))
                val content = if (code) raw else line.removePrefix("> ").replace(titleMarker, "")
                    .replace(bullet, "• ").replace(link, "$1")
                    .replace("• [x] ", "✓ ").replace("• [ ] ", "○ ").replace(strong, "$1").replace(inlineCode, "$1")
                for (part in if (stock) listOf(content) else wrap(content, heading = heading, fit = fit)) {
                    if (heading) headings.add(rows.size)
                    if (code || quote) styles[rows.size] = if (code) LineStyle.CODE else LineStyle.QUOTE
                    rows.add(part)
                }
            }
        }
        transcript = rows.ifEmpty { listOf("Nessun messaggio") }
        // The header already identifies the assistant. Keep the label when scrolling through older turns.
        offset = if (reply.isEmpty()) (transcript.size - pageSize).coerceAtLeast(0)
            else (offset + 1).coerceAtMost(transcript.lastIndex)
    }

    // A real band may dismiss the experience instead of sending Back.
    // Preserve both page directions while reading and expose Back on the action strip.
    fun navigate(step: Int, horizontal: Boolean, quickBack: Boolean = true): Action {
        if (mode == Mode.LIST && horizontal && !quickBack) {
            // Follow the visible strip and stop at either edge. Only Select changes levels.
            val order = listControlOrder(buttons.size)
            focus = order[(order.indexOf(focus) + step).coerceIn(order.indices)]
            return Action.NONE
        }
        if (horizontal && step > 0 && focus == 0) {
            if (mode == Mode.LIST && !menu.isHome) return back()
            if (mode == Mode.READ) return Action.LIST
        }
        if (horizontal && mode == Mode.READ && focus >= 0) {
            focus = Math.floorMod(focus - step, buttons.size)
            return Action.NONE
        }
        if (horizontal && mode == Mode.LIST && !menu.isHome && menu.currentId != null) {
            focus = if (step < 0 && focus == 0) 1 else 0
        } else move(step, horizontal)
        return Action.NONE
    }

    fun move(step: Int, horizontal: Boolean) {
        if (mode == Mode.WAIT) return
        if (mode == Mode.LIST && !horizontal) {
            menu.move(step)
            focus = 0
        } else if (mode == Mode.READ && focus < 0 ||
            (mode == Mode.REVIEW || mode == Mode.DICTATE) && !horizontal) {
            val delta = if (horizontal) -step * (pageSize - 1) else step * 2
            // Keep the last line as the first line of the next page, including a short final page.
            if (delta < 0 || offset + pageSize < lines.size) offset = (offset + delta).coerceAtLeast(0)
        } else focus = Math.floorMod(focus + step, buttons.size)
    }

    fun back(): Action = when (mode) {
        Mode.LIST -> if (!menu.isHome) { menu.back(); focus = 0; Action.NONE } else Action.CLOSE
        Mode.READ -> if (focus < 0) Action.LIST else { focus = -1; Action.NONE }
        Mode.MEDIA -> { show(Mode.REVIEW); Action.NONE }
        Mode.REVIEW -> Action.DICTATE
        Mode.DICTATE -> Action.OPEN
        else -> Action.CLOSE
    }

    fun select(index: Int = focus): Action {
        if (mode == Mode.READ && index == -1) { focus = 0; return Action.NONE }
        return when (mode) {
            Mode.LIST -> when {
                index == buttons.lastIndex -> back()
                index == 1 -> { focus = 0; Action.FAVORITE }
                menu.currentId != null -> Action.OPEN
                else -> { menu.enter(); focus = 0; Action.NONE }
            }
            Mode.READ -> listOf(Action.DICTATE, Action.SPEAK, Action.LIST)[index]
            Mode.DICTATE -> listOf(Action.REVIEW, Action.DICTATE, Action.OPEN)[index]
            Mode.REVIEW -> when (index) {
                0 -> if (draft.isBlank() || mediaTooLong) Action.NONE else Action.SEND
                1 -> Action.DICTATE
                3 -> Action.CONTINUE
                else -> if (media.isEmpty()) { show(Mode.MEDIA); Action.NONE } else Action.REMOVE
            }
            Mode.MEDIA -> when (index) {
                0 -> Action.PHOTO
                1 -> Action.VIDEO
                2 -> Action.LIBRARY
                else -> back()
            }
            Mode.ERROR -> if (index == 0) Action.LIST else Action.CLOSE
            Mode.WAIT -> Action.CLOSE
        }
    }

    private val mediaTooLong get() = media.isNotEmpty() && draft.length > 2000

    fun transcribe(text: String) {
        draft = text
        offset = (lines.size - pageSize).coerceAtLeast(0)
    }

    fun toggleHistory() {
        if (stock && mode == Mode.READ && lastMessage > 0) history = !history
    }

    fun card(): LensCard {
        val title = when (mode) {
            Mode.LIST -> return menu.card(focus)
            Mode.WAIT, Mode.ERROR -> "Companion"
            Mode.MEDIA -> "Allega"
            else -> menu.currentName
        }
        if (mode == Mode.READ) {
            val header = notice.ifEmpty { title.ifBlank { "Chat" } }
            val start = when {
                !stock -> offset
                history -> 0
                reply.isNotEmpty() -> lastMessage + 1
                else -> lastMessage
            }
            val end = when {
                !stock -> minOf(transcript.size, offset + if (focus < 0) pageSize else 8)
                history -> lastMessage
                else -> transcript.size
            }
            val visible = transcript.subList(start.coerceAtMost(end), end)
            return LensCard(header, visible.joinToString("\n"), if (focus < 0) emptyList() else buttons, focus, backend = menu.backend, mode = mode, sessionId = menu.currentId,
                nativeReading = stock, history = history, hasHistory = lastMessage > 0,
                styles = visible.indices.mapNotNull { i -> styles[start + i]?.let { i to it } }.toMap(),
                headings = visible.indices.filterTo(mutableSetOf()) { start + it in headings })
        }
        val text = when (mode) {
            Mode.ERROR, Mode.WAIT -> notice
            Mode.MEDIA -> "Fotocamera degli occhiali o file dal telefono"
            else -> {
                val rows = lines
                val prefix = when (mode) {
                    Mode.DICTATE -> "Ascolto…"
                    Mode.REVIEW -> if (mediaTooLong) "Oltre 2000, togli allegato" else "Verifica" + media
                    else -> if (focus < 0) "Lettura" else "Azioni"
                }
                val last = minOf(rows.size, offset + pageSize)
                val range = if (rows.size > pageSize) " · righe ${offset + 1} a $last di ${rows.size}" else ""
                (notice.ifEmpty { prefix }) + range + "\n" +
                    rows.drop(offset).take(pageSize).joinToString("\n")
            }
        }
        return LensCard(title, text, buttons, focus, mode = mode, sessionId = menu.currentId)
    }

    companion object {
        private val titleMarker = Regex("^#{1,6} +")
        private val bullet = Regex("^[-*+] +")
        private val strong = Regex("""\*\*([^*]+)\*\*""")
        private val inlineCode = Regex("""`([^`]+)`""")
        private val link = Regex("""\[([^]]+)]\(https?://[^)]+\)""")

        // Prefer whitespace. Only break a long token at a character boundary.
        fun wrap(text: String, width: Int = 28, heading: Boolean = false,
                 fit: ((String, Int, Boolean) -> Int)? = null): List<String> = text.lines().flatMap { line ->
            val rows = mutableListOf<String>()
            val iterator = BreakIterator.getCharacterInstance().apply { setText(line) }
            var start = 0
            while (start < line.length) {
                var end = start
                var space = -1
                val limit = fit?.invoke(line, start, heading)?.let { start + it } ?: line.length
                val maxChars = if (fit == null) width else 55
                for (i in 1..maxChars) {
                    if (end == line.length) break
                    val next = iterator.next()
                    if (next > limit && end > start) break
                    if (line[end].isWhitespace()) space = end
                    end = next
                }
                if (end < line.length && !line[end].isWhitespace() && space > start) {
                    end = space
                }
                rows.add(line.substring(start, end).trimEnd())
                start = end
                while (start < line.length && line[start].isWhitespace()) start++
                if (start < line.length) iterator.following(start - 1)
            }
            rows.ifEmpty { listOf("") }
        }
    }
}

internal data class LensControl(val label: String, val selected: Boolean, val stacked: Boolean = true)

internal enum class ReaderControl(val label: String) {
    REPLY("Rispondi"), SPEAK("Leggi"), BACK("Indietro"), HISTORY("Messaggi precedenti")
}

internal fun LensCard.readerActions() = if (history) listOf(ReaderControl.BACK)
    else listOf(ReaderControl.REPLY, ReaderControl.SPEAK, ReaderControl.BACK)

private fun listControlOrder(size: Int) = if (size == 3) listOf(1, 0, 2) else (0 until size).toList()

// Lay out the visible controls in gesture order, keeping the primary selection central.
internal fun LensCard.controls(): List<LensControl> {
    if (focus !in actions.indices) return emptyList()
    val indices = when {
        mode == Lens.Mode.LIST || mode == Lens.Mode.READ && actions.size == 3 -> listControlOrder(actions.size)
        actions.size > 3 -> listOf(Math.floorMod(focus - 1, actions.size), focus, (focus + 1) % actions.size)
        else -> actions.indices.toList()
    }
    return indices.map { index ->
        val label = when {
            mode == Lens.Mode.READ && index == 2 -> "Indietro"
            mode == Lens.Mode.LIST && actions.size == 3 && index == 1 ->
                if (actions[index].startsWith("Rimuovi")) "Togli" else "Salva"
            else -> actions[index]
        }
        LensControl(label, index == focus, mode in setOf(Lens.Mode.READ, Lens.Mode.DICTATE, Lens.Mode.REVIEW, Lens.Mode.MEDIA))
    }
}
