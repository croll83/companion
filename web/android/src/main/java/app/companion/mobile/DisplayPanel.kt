package app.companion.mobile

import android.content.res.Resources
import android.graphics.*
import android.text.TextPaint
import android.text.TextUtils
import androidx.core.graphics.PathParser
import app.companion.mobile.Lens.Mode
import app.companion.mobile.SessionMenu.Section
import kotlin.math.*

/** Render a single frame on the phone. No web view or network resources on the glasses. */
internal class DisplayPanel(resources: Resources) {
    private val logo = BitmapFactory.decodeResource(resources, R.mipmap.ic_launcher,
        BitmapFactory.Options().apply { inScaled = false })
    private val paint = TextPaint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG)
    private lateinit var canvas: Canvas
    private val cyan = 0xff37deff.toInt()
    private val mint = 0xff43f5c2.toInt()
    private val amber = 0xffffce46.toInt()
    private val violet = 0xffbd93ff.toInt()
    private val coral = 0xffff8580.toInt()
    private val muted = 0xffb3c2d1.toInt()
    private val white = Color.WHITE

    // Only tiny marks travel as bitmaps in the fast layout. DAT lays out the text.
    val smallLogo by lazy { Bitmap.createScaledBitmap(logo, 36, 36, true) }
    private val actionMarks = mutableMapOf<LensControl, Bitmap>()

    fun actionMark(control: LensControl): Bitmap = actionMarks.getOrPut(control) {
        val (path, tint) = when (control.label) {
            "Apri" -> forward to cyan
            "Rispondi" -> reply to cyan
            "Leggi" -> volume to mint
            "Salva" -> star to amber
            "Togli" -> if (control.stacked) close to coral else star to coral
            "Fine" -> check to mint
            "Invia" -> send to mint
            "Rifai" -> reply to amber
            "Allega", "Libreria" -> plus to violet
            "Foto", "Video" -> camera to cyan
            "Continua" -> mic to cyan
            "Esci" -> back to violet
            "Chiudi", "Cancella" -> close to coral
            else -> back to violet
        }
        Bitmap.createBitmap(42, 42, Bitmap.Config.ARGB_8888).also {
            canvas = Canvas(it)
            if (control.selected) {
                brush(tint)
                canvas.drawCircle(21f, 21f, 21f, paint)
                glyph(path, 21f, 21f, 29f, Color.BLACK)
            } else glyph(path, 21f, 21f, 37f, tint)
        }
    }

    val sectionMarks by lazy {
        sections.mapValues { (_, mark) ->
            Bitmap.createBitmap(36, 36, Bitmap.Config.ARGB_8888).also {
                canvas = Canvas(it)
                glyph(mark.first, 18f, 18f, 32f, mark.second)
            }
        }
    }
    val marks by lazy {
        listOf("claude", "codex", "local").associateWith { backend ->
            Bitmap.createBitmap(36, 36, Bitmap.Config.ARGB_8888).also {
                canvas = Canvas(it)
                harness(backend, 18f, 18f, 33f)
            }
        }
    }

    fun frame(card: LensCard): Bitmap {
        val bitmap = Bitmap.createBitmap(600, 600, Bitmap.Config.ARGB_8888)
        canvas = Canvas(bitmap)
        canvas.drawColor(Color.BLACK)
        when (card.mode) {
            Mode.LIST -> if (card.shortcuts.isNotEmpty()) home(card) else carousel(card)
            Mode.READ -> reader(card)
            Mode.DICTATE, Mode.REVIEW -> voice(card)
            else -> {
                glyph(if (card.mode == Mode.ERROR) alert else if (card.mode == Mode.MEDIA) camera else clock,
                    300f, 126f, 68f, if (card.mode == Mode.ERROR) coral else cyan)
                text(card.title, 300f, 216f, 34f, white, true)
                Lens.wrap(card.body, fit = ::measureLine).take(5).forEachIndexed { i, line ->
                    text(line, 300f, 280f + i * 36, 26f, muted)
                }
                actions(card)
            }
        }
        return bitmap
    }

    private fun brush(color: Int, stroke: Float = 0f) {
        paint.reset()
        paint.isAntiAlias = true
        paint.isSubpixelText = true
        paint.color = color
        if (stroke > 0) {
            paint.style = Paint.Style.STROKE
            paint.strokeWidth = stroke
            paint.strokeCap = Paint.Cap.ROUND
            paint.strokeJoin = Paint.Join.ROUND
        }
    }

    private fun text(value: String, x: Float, y: Float, size: Float, color: Int, bold: Boolean = false,
                     width: Float = 548f, align: Paint.Align = Paint.Align.CENTER) {
        brush(color)
        paint.typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
        paint.textSize = size
        paint.textAlign = align
        val label = TextUtils.ellipsize(value.replace('\n', ' '), paint, width, TextUtils.TruncateAt.END)
        canvas.drawText(label.toString(), x, y - (paint.ascent() + paint.descent()) / 2, paint)
    }

    private fun glyph(path: String, x: Float, y: Float, size: Float, color: Int) {
        brush(color, 1.9f)
        canvas.save()
        canvas.translate(x - size / 2, y - size / 2)
        canvas.scale(size / 24, size / 24)
        canvas.drawPath(checkNotNull(PathParser.createPathFromPathData(path)), paint)
        canvas.restore()
    }

    private fun tile(rect: RectF, tint: Int, selected: Boolean) {
        val r = min(48f, rect.height() / 2)
        brush(0xff10151e.toInt())
        if (selected) {
            paint.shader = LinearGradient(rect.left, rect.top, rect.right, rect.bottom,
                (tint and 0xffffff) or 0x54000000, 0xff07101d.toInt(), Shader.TileMode.CLAMP)
        }
        canvas.drawRoundRect(rect, r, r, paint)
        brush(if (selected) tint else 0xff2a3440.toInt(), if (selected) 3f else 1.5f)
        if (selected) paint.setShadowLayer(14f, 0f, 0f, tint)
        canvas.drawRoundRect(rect, r, r, paint)
    }

    private val sections = mapOf(
        Section.UNREAD to (bell to cyan),
        Section.SAVED to (star to amber),
        Section.DOMAINS to (grid to violet)
    )

    private fun home(card: LensCard) {
        canvas.drawBitmap(logo, Rect(0, 0, logo.width, logo.height), Rect(116, 22, 200, 106), null)
        text("Companion", 217f, 65f, 46f, white, true, 330f, Paint.Align.LEFT)
        card.shortcuts.forEachIndexed { index, shortcut ->
            val y = 188f + index * 138
            val active = card.selection == index && card.focus == 0
            val (path, color) = sections.getValue(shortcut.section)
            tile(RectF(32f, y - 56, 568f, y + 56), color, active)
            glyph(path, 98f, y, 48f, color)
            text(shortcut.section.title, 153f, y, 36f, white, true, 270f, Paint.Align.LEFT)
            text(shortcut.count.toString(), 520f, y, 44f, color, true, 100f, Paint.Align.RIGHT)
        }
        if (card.focus == 0) {
            repeat(3) { i ->
                val x = 250f + 50 * i
                val w = if (card.selection == i) 18f else 5f
                brush(if (card.selection == i) cyan else 0xff526273.toInt())
                canvas.drawRoundRect(x - w, 553f, x + w, 563f, 5f, 5f, paint)
            }
        } else text("Esci", 300f, 554f, 30f, cyan, true)
    }

    private fun accent(backend: String?) = when (backend) {
        "codex" -> mint
        "claude" -> 0xffff964d.toInt()
        else -> violet
    }

    private fun harness(backend: String?, x: Float, y: Float, size: Float) {
        val color = accent(backend)
        when (backend) {
            "claude" -> {
                brush(color, size / 11)
                canvas.save()
                canvas.rotate(9f, x, y)
                repeat(14) { i ->
                    canvas.drawLine(x, y, x + size * (if (i % 3 == 0) .38f else .46f), y, paint)
                    canvas.rotate(360f / 14, x, y)
                }
                canvas.restore()
            }
            "codex" -> {
                brush(color, size / 12)
                canvas.save()
                repeat(6) {
                    canvas.drawArc(x - size * .22f, y - size * .45f, x + size * .22f, y - size * .01f,
                        150f, 182f, false, paint)
                    canvas.drawLine(x - size * .19f, y - size * .12f, x, y + size * .21f, paint)
                    canvas.rotate(60f, x, y)
                }
                canvas.restore()
            }
            else -> glyph(grid, x, y, size, color)
        }
    }

    private fun carousel(card: LensCard) {
        val (path, color) = sections.getValue(checkNotNull(card.section))
        glyph(path, 300f, 42f, 40f, color)
        text(card.title, 300f, 94f, 38f, white, true)
        text(card.position, 300f, 139f, 26f, color, true)
        val current = card.items.indexOfFirst { it.selected }
        if (current < 0) text(card.body, 300f, 303f, 32f, muted)
        card.items.forEachIndexed { i, item ->
            if (!item.selected) {
                val y = if (i < current) 191f else 435f
                harness(item.backend, 80f, y, 29f)
                text(item.name, 312f, y, 28f, muted, width = 412f)
            } else {
                val tint = accent(item.backend)
                tile(RectF(28f, 232f, 572f, 390f), tint, true)
                harness(item.backend, 77f, 285f, 42f)
                text(item.name, 300f, 285f, 35f, white, true, 386f)
                if (item.saved) glyph(star, 524f, 285f, 34f, amber)
                else if (item.unread) glyph(bell, 524f, 285f, 30f, cyan)
                text(item.detail, 300f, 343f, 25f, muted, width = 485f)
            }
        }
        val label = card.actions[card.focus]
        if (card.actions.size == 3 && card.focus == 0)
            text("← " + card.actions[1] + "     Indietro →", 300f, 475f, 22f, muted)
        brush(cyan)
        canvas.drawRoundRect(174f, 492f, 426f, 572f, 40f, 40f, paint)
        text(label, 300f, 532f, 31f, Color.BLACK, true)
    }

    private fun reader(card: LensCard) {
        val tint = accent(card.backend)
        harness(card.backend, 48f, 39f, 34f)
        text(card.title, 313f, 39f, 29f, white, true, 464f)
        brush(tint, 2f)
        canvas.drawLine(27f, 76f, 573f, 76f, paint)
        card.body.lines().forEachIndexed { i, line ->
            val style = card.styles[i]
            val y = 112f + i * 44
            val color = when (style) {
                LineStyle.CODE -> cyan
                LineStyle.QUOTE -> muted
                LineStyle.QUESTION -> amber
                LineStyle.ANSWER -> tint
                null -> if (i in card.headings) tint else white
            }
            if (style == LineStyle.QUOTE) {
                brush(tint, 3f)
                canvas.drawLine(16f, y - 14, 16f, y + 14, paint)
            }
            text(line, 29f, y, if (i in card.headings) 30f else 27f, color,
                i in card.headings, 542f, Paint.Align.LEFT)
        }
        if (card.focus >= 0) actions(card)
    }

    private fun voice(card: LensCard) {
        val lines = card.body.lines()
        val listening = card.mode == Mode.DICTATE
        val tint = if (listening) cyan else mint
        glyph(if (listening) mic else check, 300f, 35f, 38f, tint)
        text(lines.first(), 300f, 84f, 26f, tint, true)
        // Advance the wave only with transcription updates, without opening another audio stream.
        if (listening) {
            val phase = card.body.length * .22
            listOf(cyan, violet, mint).forEachIndexed { index, color ->
                val path = Path()
                for (x in 0..520 step 2) {
                    val t = x / 520.0
                    val y = 158 + 42 * sin(PI * t) * sin(PI * (4 + index) * t + phase + index)
                    if (x == 0) path.moveTo(40f, y.toFloat()) else path.lineTo(x + 40f, y.toFloat())
                }
                brush(color, 3f)
                paint.setShadowLayer(10f, 0f, 0f, color)
                canvas.drawPath(path, paint)
            }
        } else text(card.title, 300f, 150f, 26f, muted)
        val rows = lines.drop(1)
        if (rows.all { it.isBlank() }) text("Parla per dettare", 300f, 329f, 28f, muted)
        else rows.forEachIndexed { i, line ->
            text(line, 300f, 328f + (i - (rows.size - 1) / 2f) * 40, 27f, white)
        }
        actions(card)
    }

    private fun actions(card: LensCard) {
        val cell = 580f / card.actions.size
        card.actions.forEachIndexed { i, label ->
            val x = 10 + (i + .5f) * cell
            val selected = card.focus == i
            val tint = when (label) {
                "Invia" -> mint
                "Cancella", "Rifai", "Togli" -> coral
                else -> cyan
            }
            brush(if (selected) tint else 0xff20252f.toInt())
            if (selected) paint.setShadowLayer(10f, 0f, 0f, tint)
            canvas.drawCircle(x, 500f, 38f, paint)
            val path = when (label) {
                "Rispondi" -> reply
                "Leggi" -> volume
                "Invia" -> send
                "Fine" -> check
                "Allega", "Libreria" -> plus
                "Foto", "Video" -> camera
                "Continua" -> mic
                "Rifai" -> reply
                "Esci" -> back
                "Indietro", "Sessioni" -> back
                else -> close
            }
            glyph(path, x, 500f, 36f, if (selected) Color.BLACK else white)
            text(label, x, 566f, 25f, if (selected) tint else white, selected, cell - 5)
        }
    }

    companion object {
        // Use the same typefaces, sizes and width as the reading canvas.
        private fun font(size: Float, bold: Boolean) = Paint(Paint.SUBPIXEL_TEXT_FLAG).apply {
            textSize = size
            typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
        }
        private val bodyPaint = font(27f, false)
        private val titlePaint = font(30f, true)
        fun measureLine(line: String, start: Int, heading: Boolean): Int =
            (if (heading) titlePaint else bodyPaint).breakText(line, start, minOf(line.length, start + 128), true, 536f, null)

        private const val bell = "M4 17L6 14V9A6 6 0 0 1 18 9V14L20 17ZM10 20Q12 23 14 20"
        private const val star = "M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z"
        private const val grid = "M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z"
        private const val mic = "M9 5A3 3 0 0 1 15 5V11A3 3 0 0 1 9 11ZM5 11A7 7 0 0 0 19 11M12 18V22"
        private const val check = "M4 12L10 18L21 6"
        private const val close = "M5 5L19 19M19 5L5 19"
        private const val plus = "M12 3V21M3 12H21"
        private const val reply = "M10 4L3 11L10 18M3 11H15Q21 11 21 20"
        private const val volume = "M3 9H7L12 5V19L7 15H3ZM16 9Q19 12 16 15M19 5Q25 12 19 19"
        private const val forward = "M14 5L21 12L14 19M3 12H21"
        private const val back = "M10 5L3 12L10 19M3 12H21"
        private const val send = "M2 10L22 2L14 22L10 14ZM10 14L22 2"
        private const val camera = "M2 7H7L9 4H15L17 7H22V20H2ZM16 13A4 4 0 1 1 8 13A4 4 0 1 1 16 13"
        private const val clock = "M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M12 6V12L16 14"
        private const val alert = "M12 3L22 21H2ZM12 10V14M12 17V18"
    }
}
