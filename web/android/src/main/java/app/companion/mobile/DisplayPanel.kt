package app.companion.mobile

import com.meta.wearable.dat.display.views.*
import java.text.BreakIterator

// Keep titles on a single line without splitting an emoji.
internal fun String.caption(limit: Int): String {
    val clean = trim().replace(Regex("\\s+"), " ")
    if (clean.length <= limit) return clean
    val chars = BreakIterator.getCharacterInstance().apply { setText(clean) }
    return clean.substring(0, chars.preceding(limit + 1)).trimEnd() + "…"
}

private fun FlexBoxScope.section(item: SessionMenu.Item) {
    val glyph = when (item.section) {
        SessionMenu.Section.UNREAD -> IconName.BELL
        SessionMenu.Section.SAVED -> IconName.STAR
        SessionMenu.Section.DOMAINS -> IconName.NINE_SQUARES_GRID
        SessionMenu.Section.CHATS -> IconName.SPEECH_BUBBLE
    }
    flexBox(direction = Direction.ROW, crossAlignment = Alignment.CENTER, gap = 8) {
        icon(glyph, style = IconStyle.OUTLINE)
        text(item.section.title + " · " + item.count, style = TextStyle.META, color = TextColor.SECONDARY)
    }
}

private fun FlexBoxScope.session(item: SessionMenu.Item) {
    flexBox(direction = Direction.ROW, gap = 8, crossAlignment = Alignment.CENTER,
        padding = if (item.selected) 12 else 4,
        background = if (item.selected) FlexBoxBackground.CARD else FlexBoxBackground.NONE) {
        if (item.selected) icon(IconName.CARET_RIGHT)
        val domain = item.section == SessionMenu.Section.DOMAINS
        val badge = when {
            item.busy -> IconName.CLOCK
            item.unread -> IconName.BELL_DIAGONAL_RIGHT_DOT
            item.saved -> IconName.STAR
            else -> null
        }
        flexBox(direction = Direction.COLUMN, flexGrow = 1f) {
            text(item.name.caption(if (domain) 21 else 26),
                style = TextStyle.BODY, color = if (item.selected || item.unread) TextColor.PRIMARY else TextColor.SECONDARY)
            if (item.selected && !domain) text(item.detail.caption(32), style = TextStyle.META, color = TextColor.SECONDARY)
        }
        if (domain) text(item.detail, style = TextStyle.META)
        else if (badge != null) icon(badge)
    }
}

internal fun FlexBoxScope.renderPanel(card: LensCard) {
    val glyph = when (card.mode) {
        Lens.Mode.LIST -> IconName.HOUSE
        Lens.Mode.READ -> IconName.SPEECH_BUBBLE
        Lens.Mode.DICTATE -> IconName.THREE_DOT_SPEECH_BUBBLE
        Lens.Mode.REVIEW -> IconName.PENCIL_SQUARE
        Lens.Mode.MEDIA -> IconName.VIDEO_CAMERA
        Lens.Mode.WAIT -> IconName.CLOCK
        Lens.Mode.ERROR -> IconName.EXCLAMATION_TRIANGLE
    }
    flexBox(direction = Direction.ROW, gap = 8, crossAlignment = Alignment.CENTER) {
        icon(glyph)
        text(card.title.caption(if (card.mode == Lens.Mode.LIST) 18 else 25),
            style = if (card.reading) TextStyle.META else if (card.mode == Lens.Mode.LIST) TextStyle.HEADING else TextStyle.BODY, flexGrow = 1f)
        if (card.position.isNotEmpty()) text(card.position, style = TextStyle.META, color = TextColor.SECONDARY)
    }
    if (card.items.isNotEmpty()) {
        flexBox(direction = Direction.COLUMN, gap = 4) {
            card.items.forEachIndexed { index, item ->
                if (card.items.getOrNull(index - 1)?.section != item.section) section(item)
                session(item)
            }
        }
        return
    }
    flexBox(direction = Direction.COLUMN, padding = if (card.reading) 8 else 16, background = FlexBoxBackground.CARD) {
        card.body.lines().forEachIndexed { i, line ->
            if (line.isBlank()) return@forEachIndexed
            when (card.styles[i]) {
                LineStyle.ANSWER, LineStyle.QUESTION -> {
                    val question = card.styles[i] == LineStyle.QUESTION
                    flexBox(direction = Direction.ROW, crossAlignment = Alignment.CENTER, gap = 8) {
                        icon(if (question) IconName.PERSON else IconName.SPEECH_BUBBLE)
                        text(line, style = TextStyle.META, color = TextColor.SECONDARY)
                    }
                }
                LineStyle.CODE -> text("❯  $line", style = TextStyle.META)
                LineStyle.QUOTE -> text("│  $line", style = TextStyle.META, color = TextColor.SECONDARY)
                null -> text(line, style = when {
                    i in card.headings -> TextStyle.HEADING
                    i == 0 && (card.mode == Lens.Mode.DICTATE || card.mode == Lens.Mode.REVIEW) -> TextStyle.META
                    else -> TextStyle.BODY
                })
            }
        }
    }
}
