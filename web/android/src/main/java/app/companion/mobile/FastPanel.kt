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
    val home = card.shortcuts.isNotEmpty()
    val list = card.mode == Lens.Mode.LIST
    flexBox(direction = Direction.ROW, alignment = Alignment.CENTER, crossAlignment = Alignment.CENTER,
        gap = 14, padding = if (list) 16 else 10,
        background = if (list) FlexBoxBackground.NONE else FlexBoxBackground.CARD) {
        when {
            home -> image(bitmap = panel.smallLogo, sizePreset = ImageSize.ICON)
            card.backend != null -> image(bitmap = panel.marks[card.backend] ?: panel.marks.getValue("local"), sizePreset = ImageSize.ICON)
            card.section != null -> image(bitmap = panel.sectionMarks.getValue(card.section), sizePreset = ImageSize.ICON)
            else -> icon(IconName.NINE_SQUARES_GRID)
        }
        text(card.title.shortTitle(if (list) 17 else 25), style = if (list) TextStyle.HEADING else TextStyle.BODY)
        if (card.position.isNotEmpty()) text(card.position, style = TextStyle.META, color = TextColor.SECONDARY)
    }
    if (home) flexBox(direction = Direction.COLUMN, gap = 16) {
        card.shortcuts.forEachIndexed { index, shortcut ->
            val active = card.selection == index
            flexBox(direction = Direction.ROW, crossAlignment = Alignment.CENTER, gap = 18, padding = 22,
                background = FlexBoxBackground.CARD) {
                image(bitmap = panel.sectionMarks.getValue(shortcut.section), sizePreset = ImageSize.ICON)
                text(shortcut.section.title, style = if (active) TextStyle.HEADING else TextStyle.BODY, flexGrow = 1f,
                    color = if (active) TextColor.PRIMARY else TextColor.SECONDARY)
                text(shortcut.count.toString(), style = TextStyle.BODY,
                    color = if (active) TextColor.PRIMARY else TextColor.SECONDARY)
                if (active) icon(IconName.CARET_RIGHT)
            }
        }
    }
    if (card.items.isNotEmpty()) flexBox(direction = Direction.COLUMN, gap = 12) {
        card.items.forEach { item ->
            if (item.selected) {
                flexBox(direction = Direction.COLUMN, gap = 18, padding = if (card.items.size == 1) 40 else 24,
                    background = FlexBoxBackground.CARD) {
                    flexBox(direction = Direction.ROW, gap = 14, crossAlignment = Alignment.CENTER, alignment = Alignment.CENTER) {
                        if (item.backend != null)
                            image(bitmap = panel.marks[item.backend] ?: panel.marks.getValue("local"), sizePreset = ImageSize.ICON)
                        if (item.saved) image(bitmap = panel.sectionMarks.getValue(SessionMenu.Section.SAVED), sizePreset = ImageSize.ICON)
                        if (item.unread) image(bitmap = panel.sectionMarks.getValue(SessionMenu.Section.UNREAD), sizePreset = ImageSize.ICON)
                        text(item.detail.shortTitle(24), style = TextStyle.META, color = TextColor.SECONDARY)
                    }
                    flexBox(direction = Direction.ROW, alignment = Alignment.CENTER) {
                        text(item.name.shortTitle(34), style = TextStyle.HEADING)
                    }
                }
            } else flexBox(direction = Direction.ROW, padding = 8, alignment = Alignment.CENTER) {
                text(item.name.shortTitle(26), style = TextStyle.BODY, color = TextColor.SECONDARY)
            }
        }
    }
    if (list && card.body.isNotEmpty()) flexBox(direction = Direction.ROW, alignment = Alignment.CENTER,
        padding = 32, background = FlexBoxBackground.CARD) {
        text(card.body, style = TextStyle.BODY, color = TextColor.SECONDARY)
    } else if (card.body.isNotEmpty()) flexBox(direction = Direction.COLUMN, gap = 14, padding = 8) {
        card.body.lines().forEachIndexed { i, line ->
            if (line.isNotBlank()) text(line, style = if (i in card.headings) TextStyle.BODY else TextStyle.META,
                color = if (card.styles[i] == LineStyle.QUOTE) TextColor.SECONDARY else TextColor.PRIMARY)
        }
    }
    // Inputs owns focus here. Adding click handlers would introduce a second cursor.
    if (card.focus >= 0) flexBox(direction = Direction.ROW, gap = 12, alignment = Alignment.CENTER,
        crossAlignment = Alignment.CENTER, padding = 8) {
        card.controls().forEach { control -> actionTile(panel, control) }
    }
}

private fun FlexBoxScope.actionTile(panel: DisplayPanel, control: LensControl, click: (() -> Unit)? = null) {
    val stacked = control.stacked
    val color = if (click != null || control.selected) TextColor.PRIMARY else TextColor.SECONDARY
    flexBox(direction = if (stacked) Direction.COLUMN else Direction.ROW,
        alignment = Alignment.CENTER, crossAlignment = Alignment.CENTER, flexGrow = 1f,
        padding = if (stacked) 20 else 14, gap = if (stacked) 12 else 6,
        background = FlexBoxBackground.CARD, onClick = click) {
        if (stacked) {
            flexBox(direction = Direction.ROW, alignment = Alignment.CENTER) {
                image(bitmap = panel.actionMark(control), sizePreset = ImageSize.ICON)
            }
            flexBox(direction = Direction.ROW, alignment = Alignment.CENTER) {
                text(control.label, style = TextStyle.BODY, color = color)
            }
        } else {
            image(bitmap = panel.actionMark(control), sizePreset = ImageSize.ICON)
            text(control.label, style = TextStyle.META, color = color)
        }
    }
}

// Give DAT whole paragraphs and native controls. Scrolling never sends a new frame.
internal fun FlexBoxScope.readerPanel(card: LensCard, panel: DisplayPanel, click: (ReaderControl) -> Unit) {
    flexBox(direction = Direction.ROW, alignment = Alignment.CENTER, crossAlignment = Alignment.CENTER,
        gap = 12, padding = 12, background = FlexBoxBackground.CARD,
        onClick = { click(ReaderControl.BACK) }) {
        icon(IconName.CARET_LEFT)
        image(bitmap = panel.marks[card.backend] ?: panel.marks.getValue("local"), sizePreset = ImageSize.ICON)
        text(card.title.shortTitle(23), style = TextStyle.BODY)
    }
    flexBox(direction = Direction.COLUMN, gap = 16, padding = 12) {
        card.body.lines().forEachIndexed { index, paragraph ->
            if (paragraph.isBlank()) return@forEachIndexed
            when (card.styles[index]) {
                LineStyle.ANSWER, LineStyle.QUESTION -> text(paragraph, style = TextStyle.META, color = TextColor.SECONDARY)
                LineStyle.CODE -> text(paragraph, style = TextStyle.META)
                LineStyle.QUOTE -> text(paragraph, style = TextStyle.BODY, color = TextColor.SECONDARY)
                null -> text(paragraph, style = if (index in card.headings) TextStyle.HEADING else TextStyle.BODY)
            }
        }
    }
    flexBox(direction = Direction.ROW, alignment = Alignment.CENTER, gap = 12, padding = 8) {
        card.readerActions().forEach { action ->
            actionTile(panel, LensControl(action.label, selected = false)) { click(action) }
        }
    }
    if (card.hasHistory) flexBox(direction = Direction.ROW, alignment = Alignment.CENTER) {
        button(if (card.history) "Ultimo messaggio" else "Messaggi precedenti",
            style = ButtonStyle.OUTLINE, onClick = { click(ReaderControl.HISTORY) })
    }
}
