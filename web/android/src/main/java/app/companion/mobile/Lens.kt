package app.companion.mobile

import org.json.JSONArray
import java.text.BreakIterator

internal data class LensCard(val title: String, val body: String, val actions: List<String>, val focus: Int = 0)

internal class Lens {
    enum class Mode { LIST, READ, DICTATE, REVIEW, MEDIA, WAIT, ERROR }
    enum class Action { NONE, OPEN, CLOSE, LIST, SPEAK, DICTATE, REVIEW, SEND, PHOTO, LIBRARY, VIDEO, REMOVE }
    var mode = Mode.WAIT
    var names = listOf<String>()
    var selected = 0
    var focus = 0
    var offset = 0
    var reply = ""
    var draft = ""
    var media = ""
    var notice = ""
    var transcript = listOf<String>()
    private val lines get() = if (mode == Mode.READ) transcript else wrap(draft)
    private val buttons get() = when (mode) {
        Mode.READ -> listOf("Rispondi", "Leggi", "Chiudi")
        Mode.DICTATE -> listOf("Fine", "Cancella", "Esci")
        Mode.REVIEW -> listOf("Invia", "Cancella", if (media.isEmpty()) "Allega" else "Rimuovi")
        Mode.MEDIA -> listOf("Foto", "Video", "Libreria", "Indietro")
        Mode.LIST -> listOf("Apri", "Esci")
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
        val rows = mutableListOf<String>()
        for (i in 0 until chat.length()) {
            val item = chat.getJSONObject(i)
            val agent = item.getString("role") == "assistant"
            val text = item.getString("text")
            if (agent) {
                reply = text
                offset = rows.size
            } else reply = ""
            rows.add(if (agent) "Companion" else "Tu")
            rows.addAll(wrap(text))
        }
        transcript = rows.ifEmpty { listOf("Nessun messaggio") }
        if (reply.isEmpty()) offset = (transcript.size - 6).coerceAtLeast(0)
    }

    fun move(step: Int, horizontal: Boolean) {
        if (mode == Mode.WAIT) return
        if (mode == Mode.LIST && !horizontal) {
            selected = (selected + step).coerceIn(0, names.lastIndex.coerceAtLeast(0))
        } else if (mode == Mode.READ && focus < 0 ||
            (mode == Mode.REVIEW || mode == Mode.DICTATE) && !horizontal) {
            offset = (offset + step * if (horizontal) 6 else 2).coerceIn(0, (lines.size - 6).coerceAtLeast(0))
        } else focus = Math.floorMod(focus + step, buttons.size)
    }

    fun back(): Action = when (mode) {
        Mode.READ -> if (focus < 0) Action.LIST else { focus = -1; Action.NONE }
        Mode.MEDIA -> { show(Mode.REVIEW); Action.NONE }
        Mode.REVIEW -> Action.DICTATE
        Mode.DICTATE -> Action.OPEN
        else -> Action.CLOSE
    }

    fun select(index: Int = focus): Action {
        if (mode == Mode.READ && index == -1) { focus = 0; return Action.NONE }
        return when (mode) {
            Mode.LIST -> if (index == 0 && names.isNotEmpty()) Action.OPEN else Action.CLOSE
            Mode.READ -> listOf(Action.DICTATE, Action.SPEAK, Action.LIST)[index]
            Mode.DICTATE -> listOf(Action.REVIEW, Action.DICTATE, Action.OPEN)[index]
            Mode.REVIEW -> when (index) {
                0 -> if (draft.isBlank() || draft.length > 2000) Action.NONE else Action.SEND
                1 -> Action.DICTATE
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

    fun card(): LensCard {
        val title = when (mode) {
            Mode.LIST -> "Sessioni · " + names.size
            Mode.WAIT, Mode.ERROR -> "Companion"
            Mode.MEDIA -> "Allega"
            else -> names.getOrNull(selected).orEmpty().take(26)
        }
        val text = when (mode) {
            Mode.LIST -> names.indices.filter { it in (selected - 1)..(selected + 2) }
                .joinToString("\n") { (if (it == selected) "› " else "  ") + names[it].take(28) }.ifEmpty { "Nessuna sessione" }
            Mode.ERROR, Mode.WAIT -> notice
            Mode.MEDIA -> "Fotocamera degli occhiali o file dal telefono"
            else -> {
                val rows = lines
                val prefix = when (mode) {
                    Mode.DICTATE -> "Ascolto…"
                    Mode.REVIEW -> if (draft.length > 2000) "Testo troppo lungo" else "Verifica " + media
                    else -> if (focus < 0) "Lettura" else "Azioni"
                }
                (notice.ifEmpty { prefix }) + " · " + (offset + 1) + "/" + rows.size + "\n" +
                    rows.drop(offset).take(6).joinToString("\n")
            }
        }
        return LensCard(title, text, buttons, focus)
    }

    companion object {
        // DAT renders pages, so keep line breaks stable between short and long swipes.
        fun wrap(text: String): List<String> = text.lines().flatMap { line ->
            val rows = mutableListOf<String>()
            val iterator = BreakIterator.getCharacterInstance().apply { setText(line) }
            var start = 0
            var count = 0
            while (true) {
                val end = iterator.next()
                if (end == BreakIterator.DONE) break
                if (++count == 28) {
                    rows.add(line.substring(start, end))
                    start = end
                    count = 0
                }
            }
            if (start < line.length || rows.isEmpty()) rows.add(line.substring(start))
            rows
        }
    }
}
