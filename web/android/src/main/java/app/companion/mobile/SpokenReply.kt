package app.companion.mobile

/** Italian reading copy only. Never change the transcript, draft or original reply. */
internal object SpokenReply {
    private val marker = Regex("""^(?:#{1,6}|>+|[-+*•]|[0-9]{1,3}[.)])\s+""")
    private val divider = Regex("""[|:\s]*[-*_](?:[-*_|:\s]){2,}""")
    private val link = Regex("""!?\[([^]]*)]\((?:https?://|/)[^)]*\)""")
    private val url = Regex("""https?://\S+""", RegexOption.IGNORE_CASE)
    private val emphasis = Regex("""(\*\*|__|~~|`)(.+?)\1""")
    private val italic = Regex("""(?<!\w)[*_]([^*_]+)[*_](?!\w)""")
    private val keycap = Regex("""([0-9])\uFE0F?\u20E3\s*""")
    private val emoji = Regex("""[\x{1F000}-\x{1FAFF}\u2600-\u27BF\uFE0E\uFE0F\u200D\u20E3]""")
    private val spaces = Regex("""\s+""")
    private val punctuation = Regex("""\s+([,.;:!?])""")
    private val version = Regex("""(?i)(?<![\w.])(?:v\d+(?:\.\d+)+|\d+(?:\.\d+){2,})(?!\w)""")
    private val thousands = Regex("""[1-9]\d{0,2}(?:\.\d{3}){2,}""")
    private val currency = Regex("""€\s*([+−-]?\d[\d.,]*\d|[+−-]?\d)""")
    private val number = Regex("""(?<![\w.,])([+−-]?)(\d{1,3}(?:\.\d{3})+|\d+)(?:[,.](\d+))?""")
    private val issue = Regex("""(?<!\w)#(\d+)\b""")
    private val unit = Regex("""(?<=\d)\s*(GB|MB|KB|TB|ms|kg|km|°C|€|%)(?!\w)""")
    private val units = mapOf("GB" to "gigabyte", "MB" to "megabyte", "KB" to "kilobyte",
        "TB" to "terabyte", "ms" to "millisecondi", "kg" to "chilogrammi", "km" to "chilometri",
        "°C" to "gradi Celsius", "€" to "euro", "%" to "per cento")

    private fun digits(s: String) = if (s.length > 1 && s.startsWith('0')) s.toList().joinToString(" ") else s

    private fun line(raw: String): String {
        val text = raw.replace(marker, "").replace(link, "$1").replace(url, " collegamento ")
            .replace(emphasis, "$2").replace(italic, "$1")
            .replace("[x]", "completato, ").replace("[ ]", "da fare, ")
            .replace("✅", " fatto, ").replace("❌", " errore, ").replace("⚠", " attenzione, ")
            .replace(keycap, "$1. ")
            .replace("→", " poi ").replace("➡", " poi ").replace(emoji, " ")
            .replace(">=", "≥").replace("<=", "≤").replace("!=", " diverso da ")
            .replace("≥", " maggiore o uguale a ").replace("≤", " minore o uguale a ")
            .replace("≈", " circa ").replace('|', ',').trim(' ', ',')
            .replace(version) { match ->
                val v = match.value
                if (thousands.matches(v)) v.replace(".", "")
                else (if (v.startsWith("v", true)) "versione " else "") +
                    v.trimStart('v', 'V').split('.').joinToString(" punto ") { digits(it) }
            }
            .replace(issue, "numero $1")
            .replace(currency, "$1 euro")
            .replace(number) { m ->
                val (sign, whole, fraction) = m.destructured
                val prefix = when (sign) {
                    "+" -> "più "
                    "-", "−" -> "meno "
                    else -> ""
                }
                prefix + digits(whole.replace(".", "")) +
                    if (fraction.isEmpty()) "" else " virgola " + digits(fraction)
            }
            .replace(unit) { " " + units.getValue(it.groupValues[1]) }
            .replace(spaces, " ").replace(punctuation, "$1").trim().trimEnd(',')
        if (text.none { it.isLetterOrDigit() }) return ""
        return if (text.last() in ".!?:;…") text else "$text."
    }

    fun prepare(reply: String): String = buildString {
        var fence: String? = null
        for (raw in reply.lineSequence()) {
            val text = raw.trim()
            if (fence != null) {
                if (text.startsWith(fence)) fence = null
                continue
            }
            if (text.startsWith("```") || text.startsWith("~~~")) {
                fence = text.take(3)
                append("Blocco di codice nella chat. ")
            } else if (text.isNotEmpty() && !divider.matches(text)) {
                val spoken = line(text)
                if (spoken.isNotEmpty()) append(spoken).append(' ')
            }
        }
    }.trimEnd()

    // Leave room under the engine limit and avoid pauses in the middle of a word.
    fun chunks(text: String, limit: Int = 3000): List<String> {
        require(limit >= 2)
        val result = mutableListOf<String>()
        var start = 0
        while (text.length - start > limit) {
            val end = start + limit
            var cut = text.lastIndexOf(". ", end - 1) + 1
            if (cut < start + limit / 2) cut = text.lastIndexOf(' ', end)
            if (cut <= start) cut = if (text[end].isLowSurrogate()) end - 1 else end
            result.add(text.substring(start, cut))
            start = if (text[cut] == ' ') cut + 1 else cut
        }
        if (start < text.length) result.add(text.substring(start))
        return result
    }
}
