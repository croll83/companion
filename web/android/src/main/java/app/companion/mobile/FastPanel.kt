package app.companion.mobile

import com.meta.wearable.dat.display.views.*
import java.text.BreakIterator

private fun String.shortTitle(limit: Int): String {
    val clean = trim().replace(Regex("\\s+"), " ")
    if (clean.length <= limit) return clean
    val end = BreakIterator.getCharacterInstance().apply { setText(clean) }.preceding(limit + 1)
    return clean.take(end).trimEnd() + "…"
}

internal fun FlexBoxScope.fastPanel(card: LensCard, panel: DisplayPanel) {
    flexBox(direction = Direction.ROW, crossAlignment = Alignment.CENTER, gap = 8) {
        when {
            card.shortcuts.isNotEmpty() -> image(bitmap = panel.smallLogo, sizePreset = ImageSize.ICON)
            card.backend != null -> image(bitmap = panel.marks[card.backend] ?: panel.marks.getValue("local"), sizePreset = ImageSize.ICON)
            card.section != null -> image(bitmap = panel.sectionMarks.getValue(card.section), sizePreset = ImageSize.ICON)
            else -> icon(IconName.NINE_SQUARES_GRID)
        }
        text(card.title.shortTitle(if (card.mode == Lens.Mode.LIST) 18 else 28),
            style = if (card.mode == Lens.Mode.LIST) TextStyle.HEADING else TextStyle.META, flexGrow = 1f)
        if (card.position.isNotEmpty()) text(card.position, style = TextStyle.META)
    }
    card.shortcuts.forEachIndexed { index, shortcut ->
        val active = card.selection == index && card.focus == 0
        flexBox(direction = Direction.ROW, crossAlignment = Alignment.CENTER, gap = 12, padding = 16,
            background = if (active) FlexBoxBackground.CARD else FlexBoxBackground.NONE) {
            image(bitmap = panel.sectionMarks.getValue(shortcut.section), sizePreset = ImageSize.ICON)
            text(shortcut.section.title, style = TextStyle.BODY, flexGrow = 1f,
                color = if (active) TextColor.PRIMARY else TextColor.SECONDARY)
            text(shortcut.count.toString(), style = TextStyle.HEADING)
            if (active) icon(IconName.CARET_RIGHT)
        }
    }
    card.items.forEach { item ->
        flexBox(direction = Direction.ROW, gap = 8, crossAlignment = Alignment.CENTER,
            padding = if (item.selected) 12 else 4,
            background = if (item.selected) FlexBoxBackground.CARD else FlexBoxBackground.NONE) {
            if (item.selected) icon(IconName.CARET_RIGHT)
            if (item.selected && item.backend != null)
                image(bitmap = panel.marks[item.backend] ?: panel.marks.getValue("local"), sizePreset = ImageSize.ICON)
            flexBox(direction = Direction.COLUMN, flexGrow = 1f) {
                text(item.name.shortTitle(if (item.selected) 42 else 24), style = TextStyle.BODY,
                    color = if (item.selected) TextColor.PRIMARY else TextColor.SECONDARY)
                if (item.selected) text(item.detail.shortTitle(30), style = TextStyle.META, color = TextColor.SECONDARY)
            }
            if (item.saved) icon(IconName.STAR)
            else if (item.unread) icon(IconName.BELL)
        }
    }
    if (card.body.isNotEmpty()) card.body.lines().forEachIndexed { i, line ->
        if (line.isNotBlank()) text(line, style = if (i in card.headings) TextStyle.BODY else TextStyle.META,
            color = if (card.styles[i] == LineStyle.QUOTE) TextColor.SECONDARY else TextColor.PRIMARY)
    }
    if (card.focus < 0) return
    val hint = when {
        card.shortcuts.isNotEmpty() && card.focus == 0 -> "Apri con indice"
        card.mode == Lens.Mode.LIST && card.focus == 0 && card.actions.size == 3 ->
            "← " + card.actions[1] + "     Apri     Indietro →"
        card.mode == Lens.Mode.LIST && card.focus == 0 && card.shortcuts.isEmpty() -> "Indietro →"
        card.mode == Lens.Mode.READ && card.focus == 0 -> "← Leggi    Rispondi    Indietro →"
        card.mode !in setOf(Lens.Mode.LIST, Lens.Mode.WAIT) -> "‹   " + card.actions[card.focus] + "   ›"
        else -> card.actions[card.focus]
    }
    flexBox(direction = Direction.ROW, alignment = Alignment.CENTER, padding = 8, gap = 8, background = FlexBoxBackground.CARD) {
        text(hint, style = TextStyle.META)
    }
}
