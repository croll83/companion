package app.companion.mobile

import org.junit.Assert.*
import org.junit.Test

class SpokenReplyTest {
    private fun spoken(text: String) = SpokenReply.prepare(text)

    @Test fun listItemsHavePausesAndStatus() {
        val raw = """
            ## **Esito** 🚀
            1. ✅ Build pronta
            2. ⚠️ Verifica [le note](https://example.org/notes?q=1)
            - ❌ Test fallito
            - [x] Fatto
            - [ ] Da verificare
        """.trimIndent()
        assertEquals("Esito. fatto, Build pronta. attenzione, Verifica le note. errore, Test fallito. " +
            "completato, Fatto. da fare, Da verificare.", spoken(raw))
    }

    @Test fun numbersHaveDifferentMeanings() {
        assertEquals("versione 0 punto 2 punto 3. 1 2 3.", spoken("v0.2.3\n1 2 3"))
        assertEquals("Spesa 1234 virgola 50 euro. meno 2 virgola 0 5 per cento.",
            spoken("Spesa €1.234,50. −2,05%"))
        assertEquals("più 5 per cento in 120 millisecondi, 2 gigabyte.", spoken("+5% in 120 ms, 2GB"))
        assertEquals("PIN 0 0 4 2. Porta 8080.", spoken("PIN 0042. Porta 8080."))
        assertEquals("Totale 3916 test.", spoken("Totale 3.916 test"))
    }

    @Test fun groupedNumbersAndReferences() {
        assertEquals("Totale 1234567 euro.", spoken("Totale €1.234.567"))
        assertEquals("PR numero 92. versione 1 punto 123 punto 456.",
            spoken("PR #92. v1.123.456"))
        assertEquals("1. Apri. 2. Chiudi.", spoken("1️⃣ Apri\n2️⃣ Chiudi"))
        assertEquals("RAM minore o uguale a 4 gigabyte.", spoken("RAM <= 4 GB"))
    }

    @Test fun codeAndLinksAreNotReadAloud() {
        val raw = "Vedi `README`.\n```sh\necho demo\n```\nPoi https://example.org/private?q=test"
        assertEquals("Vedi README. Blocco di codice nella chat. Poi collegamento.", spoken(raw))
        assertEquals("Nome, Stato. Build, ok.", spoken("| Nome | Stato |\n| :--- | ---: |\n| Build | ok |"))
    }

    @Test fun emojiAndSeparators() {
        assertEquals("", spoken("👨‍💻 👍🏽 🇮🇹\n***\n"))
        assertEquals("Caffè pronto! E poi?", spoken("☕ Caffè pronto!\nE poi?"))
        assertEquals("Valore maggiore o uguale a 2.", spoken("Valore ≥ 2"))
    }

    @Test fun chunkingPreservesWordsAndUnicode() {
        val text = "Prima frase. Seconda frase lunga. E poi?"
        val chunks = SpokenReply.chunks(text, 18)
        assertEquals("Prima frase.", chunks.first())
        assertEquals(text, chunks.joinToString(" "))
        assertTrue(chunks.all { it.length <= 18 })
        assertEquals(listOf("abc", "🚀de"), SpokenReply.chunks("abc🚀de", 4))
        assertEquals(emptyList<String>(), SpokenReply.chunks(""))
    }
}
