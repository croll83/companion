package app.companion.mobile

import android.app.*
import android.content.Intent
import android.graphics.Paint
import android.graphics.Typeface
import android.os.*
import android.speech.tts.TextToSpeech
import com.meta.wearable.dat.core.Wearables
import com.meta.wearable.dat.core.selectors.AutoDeviceSelector
import com.meta.wearable.dat.core.session.DeviceSession
import com.meta.wearable.dat.core.session.DeviceSessionState
import com.meta.wearable.dat.display.Display
import com.meta.wearable.dat.display.addDisplay
import com.meta.wearable.dat.display.types.*
import com.meta.wearable.dat.display.views.*
import com.meta.wearable.dat.inputs.addInputs
import com.meta.wearable.dat.inputs.types.*
import com.meta.wearable.dat.speech.addSpeech
import com.meta.wearable.dat.speech.removeSpeech
import com.meta.wearable.dat.speech.types.SpeechState
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import java.util.Base64
import app.companion.mobile.Lens.Action
import app.companion.mobile.Lens.Mode

class DisplayService : Service() {
    companion object {
        @Volatile var running = false
            private set
        val pickFile = MutableStateFlow(false)
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var session: DeviceSession? = null
    private var display: Display? = null
    // Approximate DAT text metrics with Android fonts. Leave room for device font differences.
    private val bodyPaint = Paint(Paint.SUBPIXEL_TEXT_FLAG).apply { textSize = 100f }
    private val titlePaint = Paint(bodyPaint).apply { typeface = Typeface.DEFAULT_BOLD }
    private val lens = Lens { line, start, heading ->
        val paint = if (heading) titlePaint else bodyPaint
        val em = if (heading) 13.5f else 19.5f
        paint.breakText(line, start, minOf(line.length, start + 128), true, em * paint.textSize, null)
    }
    private val favorites by lazy { getSharedPreferences("display-favorites", MODE_PRIVATE) }
    private var media: Media? = null
    private var lastSelect = 0L
    private var displayed: LensCard? = null
    private var tts: TextToSpeech? = null
    private var ready = false
    private var task: Job? = null
    private var speech: Job? = null
    private var reading: Job? = null
    private var timeout: Job? = null
    private var finished = false
    private val cards = MutableStateFlow<LensCard?>(null)
    private lateinit var client: Client

    override fun onBind(intent: Intent?) = null

    private fun notification(label: String): Notification {
        val open = PendingIntent.getActivity(this, 0, Intent(this, DisplayActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getService(this, 0, Intent(this, DisplayService::class.java)
            .setAction("stop"), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this, "display").setSmallIcon(R.drawable.notification)
            .setContentTitle("Companion · Display").setContentText(label).setOngoing(true)
            .setContentIntent(open).addAction(Notification.Action.Builder(null, "Chiudi", stop).build()).build()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == "stop") { stopSelf(); return START_NOT_STICKY }
        if (running) {
            if (intent?.action == "file" && pickFile.value) {
                pickFile.value = false
                val uri = intent.data
                getSystemService(NotificationManager::class.java).notify(21, notification("Sessione sugli occhiali"))
                if (uri == null) { lens.show(Mode.REVIEW); render() }
                else attach { Media.read(contentResolver, uri) }
            } else if (lens.mode in setOf(Mode.READ, Mode.LIST, Mode.ERROR)) {
                list(intent?.getStringExtra("show"))
            }
            return START_NOT_STICKY
        }
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel("display", "Occhiali", NotificationManager.IMPORTANCE_LOW))
        startForeground(21, notification("Sessione sugli occhiali"))
        running = true
        Glasses.status.value = "Connessione agli occhiali…"
        tts = TextToSpeech(this) { result ->
            ready = result == TextToSpeech.SUCCESS
            if (ready) tts?.language = Locale.ITALIAN
        }
        scope.launch {
            try {
                client = withContext(Dispatchers.IO) { Client(this@DisplayService) }
                withTimeout(25000) { startLens() }
                Glasses.status.value = "Display attivo"
                list(intent?.getStringExtra("show"))
            } catch (e: Exception) {
                if (isActive) finish("Connessione non riuscita. Verifica accesso, Bluetooth e Meta AI.")
            }
        }
        return START_NOT_STICKY
    }

    private suspend fun startLens() {
        check(Glasses.init(this))
        val s = Wearables.createSession(AutoDeviceSelector()).fold({ it }, { _, _ -> error("session") })
        session = s
        s.start()
        s.state.first { it == DeviceSessionState.STARTED }
        val d = s.addDisplay(DisplayConfiguration()).fold({ it }, { _, _ -> error("display") })
        display = d
        d.state.first { it == DisplayState.STARTED }
        val inputs = s.addInputs(InputsConfiguration(sources = setOf(InputSource.CAPTOUCH,
            InputSource.NEURAL_BAND, InputSource.CAPTURE_BUTTON), consumeBack = true))
            .fold({ it }, { _, _ -> error("inputs") })
        scope.launch {
            s.state.first { it == DeviceSessionState.STOPPED }
            finish("Sessione terminata")
        }
        scope.launch {
            d.state.first { it == DisplayState.CLOSED || it == DisplayState.STOPPED }
            finish("Display chiuso")
        }
        scope.launch {
            cards.filterNotNull().collect { card ->
                // Some transports acknowledge a frame before the SDK starts waiting.
                // Retry a visual update once, never a user action or message.
                for (attempt in 0..1) {
                    if (cards.value !== card) break
                    val result = d.sendContent {
                        flexBox(direction = Direction.COLUMN, gap = 8) {
                            flexBox(direction = Direction.COLUMN, padding = if (card.reading) 6 else 16, background = FlexBoxBackground.CARD) {
                                text(card.title, style = if (card.reading) TextStyle.META else TextStyle.HEADING)
                                card.body.lines().forEachIndexed { index, line ->
                                    if (line.isNotBlank()) text(line, style =
                                        if (index in card.headings) TextStyle.HEADING else TextStyle.BODY)
                                }
                            }
                            buttonGroup {
                                card.actions.forEachIndexed { index, label ->
                                    val tap = { scope.launch { if (cards.value === card) select(index) }; Unit }
                                    if (index == card.focus.coerceAtLeast(0))
                                        button(label, style = ButtonStyle.PRIMARY, onClick = tap, actionRole = ActionRole.PRIMARY)
                                    else button(label, style = ButtonStyle.SECONDARY, onClick = tap)
                                }
                            }
                        }
                    }
                    if (result.isSuccess) {
                        displayed = card
                        break
                    }
                    if (attempt == 1) finish("Invio al display non riuscito") else delay(200)
                }
                delay(120)
            }
        }
        scope.launch {
            inputs.events.collect { event ->
                when (event) {
                    is InputEvent.Nav -> {
                        val dir = event.direction
                        lens.move(if (dir == NavDirection.UP || dir == NavDirection.LEFT) -1 else 1,
                            dir == NavDirection.LEFT || dir == NavDirection.RIGHT)
                        render()
                    }
                    is InputEvent.Select -> select()
                    is InputEvent.Back -> perform(lens.back())
                    is InputEvent.Capture -> if (lens.mode == Mode.REVIEW) perform(Action.PHOTO)
                    else -> Unit
                }
            }
        }
    }

    private fun render() {
        cards.value = lens.card()
        timeout?.cancel()
        timeout = scope.launch { delay(180000); finish("Sessione inattiva") }
    }

    private fun select(index: Int = lens.focus) {
        // DAT can deliver both the semantic Select and the button callback for one pinch.
        val now = SystemClock.elapsedRealtime()
        if (now - lastSelect < 450) return
        lastSelect = now
        // An input arriving while the confirmation card is still in transit cannot send.
        if (displayed !== cards.value && (lens.mode == Mode.LIST || lens.mode == Mode.REVIEW)) return
        perform(lens.select(index))
    }

    private fun perform(action: Action) {
        when (action) {
            Action.NONE -> render()
            Action.OPEN -> open()
            Action.CLOSE -> finish("Display chiuso")
            Action.LIST -> list(null)
            Action.FAVORITE -> {
                lens.menu.toggleFavorite()
                favorites.edit().putStringSet(client.origin, lens.menu.favorites).apply()
                render()
            }
            Action.SPEAK -> {
                if (!ready || lens.reply.isBlank()) {
                    lens.notice = if (!ready) "Voce Android non disponibile" else "Nessuna risposta"
                    render()
                } else if (reading?.isActive == true || tts?.isSpeaking == true) stopReading()
                else readAloud(lens.reply)
            }
            Action.DICTATE -> dictate()
            Action.CONTINUE -> dictate(append = true)
            Action.REVIEW -> review()
            Action.SEND -> send()
            Action.REMOVE -> { media = null; lens.media = ""; lens.show(Mode.REVIEW); render() }
            Action.PHOTO, Action.VIDEO -> attach { Media.capture(session!!, action == Action.VIDEO, cacheDir) }
            Action.LIBRARY -> {
                lens.show(Mode.WAIT, "Apri Companion sul telefono e scegli una foto o un video.")
                render()
                pickFile.value = true
                getSystemService(NotificationManager::class.java).notify(21, notification("Tocca per scegliere un file"))
            }
        }
    }

    private fun stopReading() {
        reading?.cancel()
        tts?.stop()
    }

    private fun readAloud(reply: String) {
        reading = scope.launch {
            val parts = withContext(Dispatchers.Default) {
                SpokenReply.chunks(SpokenReply.prepare(reply))
            }
            if (parts.isEmpty()) {
                lens.notice = "Nessun testo da leggere"
                render()
            }
            parts.forEachIndexed { i, chunk ->
                tts?.speak(chunk, TextToSpeech.QUEUE_ADD, null, "reply$i")
            }
        }
    }

    private fun work(message: String, failure: String = "Operazione non riuscita", block: suspend () -> Unit) {
        stopReading()
        speech?.cancel()
        lens.show(Mode.WAIT, message)
        render()
        task?.cancel()
        task = scope.launch {
            try { block() }
            catch (e: Exception) {
                if (isActive) { lens.show(Mode.ERROR, failure); render() }
            }
        }
    }

    private suspend fun request(path: String, body: JSONObject? = null) =
        withContext(Dispatchers.IO) { client.request(path, body) }

    private fun list(target: String?) = work("Caricamento sessioni…") {
        val entries = withContext(Dispatchers.IO) {
            Client.sessions(JSONArray(client.request("sessions", null)), true)
        }
        val domains = try {
            JSONObject(request("domains")).optJSONArray("domains") ?: JSONArray()
        } catch (_: java.io.IOException) { JSONArray() }
        val saved = favorites.getStringSet(client.origin, emptySet()).orEmpty()
        if (lens.menu.load(entries, domains, saved, target)) open()
        else { lens.show(Mode.LIST); render() }
    }

    private fun open() = work("Apertura chat…") {
        media = null
        val id = checkNotNull(lens.menu.currentId)
        lens.read(JSONArray(request("sessions/$id/chat?turns=2")))
        render()
        getSystemService(NotificationManager::class.java).cancel(id, 1)
        runCatching { request("sessions/$id/read", JSONObject()) }
    }

    private fun dictate(append: Boolean = false) {
        stopReading()
        val previous = speech
        previous?.cancel()
        lens.show(Mode.DICTATE)
        lens.transcribe(if (append) lens.draft else "")
        render()
        speech = scope.launch {
            previous?.join()
            val s = session ?: return@launch
            try {
                val mic = s.addSpeech().fold({ it }, { _, _ -> error("microphone") })
                try {
                    var committed = lens.draft
                    coroutineScope {
                        launch { mic.errors.filterNotNull().first(); error("speech") }
                        launch {
                            mic.state.dropWhile { it != SpeechState.STARTED }.first { it == SpeechState.STOPPED }
                            error("stopped")
                        }
                        // Let a continuous dictation outlive a minute. Only silence ends it.
                        var idle: Job? = null
                        fun listenForSilence() {
                            idle?.cancel()
                            idle = launch { delay(60000); review() }
                        }
                        launch {
                            mic.transcriptions.filterNotNull().collect {
                                if (it.text.isBlank()) return@collect
                                lens.transcribe((committed + " " + it.text).trim())
                                if (it.isFinal) committed = lens.draft
                                listenForSilence()
                                render()
                            }
                        }
                        mic.start().onFailure { _, _ -> error("start") }
                        listenForSilence()
                    }
                } finally { s.removeSpeech() }
            } catch (e: Exception) {
                if (isActive) {
                    if (lens.draft.isNotBlank()) lens.show(Mode.REVIEW, "Pausa · Continua per dettare")
                    else lens.show(Mode.DICTATE, "Verifica il microfono in Meta AI")
                    render()
                }
            }
        }
    }

    private fun review() {
        speech?.cancel()
        if (lens.draft.isBlank()) { lens.show(Mode.DICTATE, "Nessun testo. Ripeti con Cancella."); render(); return }
        lens.show(Mode.REVIEW)
        render()
    }

    private fun attach(capture: suspend () -> Media) = work("Acquisizione…") {
        try {
            media = withTimeout(30000) { capture() }
            lens.media = if (media!!.mime.startsWith("video")) "· Video" else "· Foto"
            lens.show(Mode.REVIEW)
        } catch (e: Exception) {
            currentCoroutineContext().ensureActive()
            lens.show(Mode.REVIEW, "Allegato non disponibile")
            lens.focus = 2
        }
        render()
    }

    private fun send() = work("Invio…", "Invio non confermato. Controlla la chat prima di riprovare.") {
        val body = JSONObject().put("content", lens.draft.trim())
        val file = media
        if (file != null) withContext(Dispatchers.Default) {
            body.put("mime", file.mime).put("data", Base64.getEncoder().encodeToString(file.bytes))
        }
        val response = JSONObject(request("sessions/" + checkNotNull(lens.menu.currentId) + "/message" +
            (if (file == null) "" else "/media"), body))
        check(response.getBoolean("ok"))
        media = null
        lens.show(Mode.WAIT, if (response.getString("delivery") == "queued") "In coda" else "Inviato")
        render()
        delay(1200)
        list(null)
    }

    private fun finish(message: String) {
        if (finished) return
        finished = true
        Glasses.status.value = message
        stopSelf()
    }

    override fun onDestroy() {
        running = false
        pickFile.value = false
        scope.cancel()
        val old = session
        Glasses.scope.launch { runCatching { old?.stop() } }
        tts?.shutdown()
        if (!finished) Glasses.status.value = "Display chiuso"
        super.onDestroy()
    }
}
