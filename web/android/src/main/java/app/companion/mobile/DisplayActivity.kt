package app.companion.mobile

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.widget.*
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.meta.wearable.dat.core.Wearables
import com.meta.wearable.dat.core.selectors.AutoDeviceSelector
import com.meta.wearable.dat.core.types.*
import com.meta.wearable.dat.core.voiceinvocations.isVoiceInvocationsIntent
import com.meta.wearable.dat.core.voiceinvocations.startVoiceInvocationsStream
import com.meta.wearable.dat.core.voiceinvocations.types.actions.LaunchApp
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*

internal object Glasses {
    private var initialized = false
    val status = MutableStateFlow("Pronto")
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    fun hasBluetooth(context: Context) = Build.VERSION.SDK_INT < 31 ||
        context.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED

    fun init(context: Context): Boolean {
        if (!hasBluetooth(context)) return false
        if (initialized) return true
        if (!Wearables.initialize(context.applicationContext).isSuccess) return false
        initialized = true
        val app = context.applicationContext
        scope.launch {
            Wearables.registrationState.collectLatest { state ->
                if (state != RegistrationState.REGISTERED) return@collectLatest
                val stream = Wearables.startVoiceInvocationsStream(AutoDeviceSelector())
                try {
                    stream.invocations.collect { action ->
                        if (action is LaunchApp) {
                            action.responseHandle.sendSuccess(null)
                            voiceLaunch(app)
                        }
                    }
                } finally { stream.close() }
            }
        }
        return true
    }

    private var lastVoice: Long? = null

    // The launcher intent and the DAT stream can report the same invocation.
    fun voiceLaunch(context: Context): Boolean {
        val now = android.os.SystemClock.elapsedRealtime()
        if (lastVoice?.let { now - it < 1500 } == true) return true
        return try {
            context.startForegroundService(Intent(context, DisplayService::class.java).setAction("voice"))
            lastVoice = now
            true
        } catch (_: IllegalStateException) {
            status.value = "Apri Companion per avviare il display"
            false
        } catch (_: SecurityException) {
            status.value = "Verifica le autorizzazioni per il display"
            false
        }
    }

    fun start(context: Context, id: String?) {
        context.startForegroundService(Intent(context, DisplayService::class.java).putExtra("show", id))
    }
}

// A Meta callback can continue registration, never select a chat or start dictation.
class RegistrationActivity : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        if (intent.data?.scheme == "companionglasses" && Glasses.init(this))
            Wearables.handleIntent(intent) { it.continueRegistration(this) }
        finish()
    }
}

class DisplayActivity : ComponentActivity() {
    companion object {
        @JvmStatic fun handleLaunch(activity: Activity, intent: Intent): Boolean {
            if (!activity.getSharedPreferences(Client.PREFS, 0).getBoolean("glasses", false)) return false
            return Glasses.init(activity) && isVoiceInvocationsIntent(intent) && Glasses.voiceLaunch(activity)
        }
    }

    private val prefs by lazy { getSharedPreferences(Client.PREFS, 0) }
    private var requested: String? = null
    private var registered = false
    private val permission = registerForActivityResult(Wearables.RequestPermissionContract()) { result ->
        Glasses.status.value = if (result.getOrNull() == PermissionStatus.Granted) "Autorizzazione concessa"
            else "Permesso negato. Verifica Meta AI."
    }
    private var picking = false
    private val picker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        picking = false
        if (DisplayService.running) startService(Intent(this, DisplayService::class.java).setAction("file").setData(uri))
    }
    private fun pick() {
        if (DisplayService.pickFile.value && !picking && lifecycle.currentState.isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED)) {
            picking = true
            picker.launch(arrayOf("image/jpeg", "image/png", "video/mp4"))
        }
    }
    private val bluetooth = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) recreate()
        else Toast.makeText(this, "Autorizza i dispositivi nelle vicinanze", Toast.LENGTH_LONG).show()
    }
    private fun launcher(enable: Boolean) {
        prefs.edit().putBoolean("allowLauncher", false).apply()
        lifecycleScope.launch {
            try {
                val path = if (enable) "pair" else "revoke"
                val result = withContext(Dispatchers.IO) {
                    Client(this@DisplayActivity).request("android/display/$path", org.json.JSONObject())
                }
                if (enable) {
                    val pin = org.json.JSONObject(result).getString("code")
                    prefs.edit().putBoolean("allowLauncher", true).apply()
                    val dialog = android.app.AlertDialog.Builder(this@DisplayActivity)
                        .setTitle("Abbinamento Display")
                        .setMessage("Inserisci $pin nella Web App Companion sugli occhiali entro 5 minuti. Occorre il telecomando HTTPS.")
                        .setPositiveButton("OK", null).show()
                    delay(300000)
                    if (dialog.isShowing) dialog.dismiss()
                } else Glasses.status.value = "Telecomando disattivato"
            } catch (e: Exception) {
                if (isActive) Glasses.status.value = "Verifica server e registrazione notifiche"
            }
        }
    }

    private fun manageFavorites() {
        lifecycleScope.launch {
            try {
                val (origin, entries) = withContext(Dispatchers.IO) {
                    val client = Client(this@DisplayActivity)
                    client.origin to Client.sessions(org.json.JSONArray(client.request("sessions", null)), true)
                }
                val storage = getSharedPreferences("display-favorites", MODE_PRIVATE)
                val saved = storage.getStringSet(origin, emptySet()).orEmpty()
                val items = List(entries.length()) { entries.getJSONObject(it) }
                val ids = items.map { it.getString("id") }
                val names = items.map { item ->
                    listOf(item.optString("domain"), item.getString("name")).filter { it.isNotBlank() }.joinToString(" · ")
                }.toTypedArray()
                val checked = BooleanArray(ids.size) { ids[it] in saved }
                android.app.AlertDialog.Builder(this@DisplayActivity)
                    .setTitle("Preferiti sugli occhiali")
                    .setMultiChoiceItems(names, checked) { _, i, value -> checked[i] = value }
                    .setPositiveButton("Salva") { _, _ ->
                        val result = storage.getStringSet(origin, emptySet()).orEmpty().toMutableSet()
                        ids.forEachIndexed { i, id ->
                            if (checked[i] != (id in saved)) {
                                if (checked[i]) result.add(id) else result.remove(id)
                            }
                        }
                        storage.edit().putStringSet(origin, result).apply()
                    }
                    .setNegativeButton("Annulla", null).show()
            } catch (_: Exception) {
                if (isActive) Glasses.status.value = "Sessioni non disponibili. Verifica accesso e connessione."
            }
        }
    }

    private fun connect() {
        if (!Glasses.hasBluetooth(this)) {
            bluetooth.launch(Manifest.permission.BLUETOOTH_CONNECT)
            return
        }
        if (!registered) Wearables.startRegistration(this)
        else {
            val id = requested
            requested = null
            Glasses.start(this, id?.takeIf(Client::validId))
        }
    }
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        requested = intent.getStringExtra("show")
        if (requested != null && registered) connect()
    }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (24 * resources.displayMetrics.density).toInt()
            setPadding(pad, pad * 2, pad, pad * 2)
        }
        setContentView(ScrollView(this).apply { addView(box) })
        fun label(value: String, size: Float) = TextView(this).apply {
            textSize = size
            text = value
            box.addView(this)
        }
        fun button(value: String, action: () -> Unit) = Button(this).apply {
            text = value
            isAllCaps = false
            setOnClickListener { action() }
            box.addView(this)
        }
        label("Companion · Meta Display", 24f)
        // Initialize DAT only after Nearby Devices access has been granted.
        if (!Glasses.hasBluetooth(this)) {
            label("Per collegare gli occhiali autorizza i dispositivi nelle vicinanze.", 17f)
            button("Autorizza Bluetooth") { bluetooth.launch(Manifest.permission.BLUETOOTH_CONNECT) }
            button("Torna a Companion") { finish() }
            return
        }
        if (!Glasses.init(this)) {
            label("Meta AI non disponibile. Verifica l’app e la connessione.", 17f)
            return
        }
        if (state == null) requested = intent.getStringExtra("show")
        val info = label("Verifica registrazione…", 17f)
        val status = label("", 16f)
        val open = button("Collega Meta AI") { connect() }
        button("Gestisci preferiti") { manageFavorites() }
        val stock = CheckBox(this).apply {
            text = "Scorrimento nativo Meta"
            isChecked = prefs.getBoolean("stockReader", true)
            isEnabled = prefs.getBoolean("fastDisplay", true)
            setOnCheckedChangeListener { _, enabled -> prefs.edit().putBoolean("stockReader", enabled).apply() }
        }
        box.addView(CheckBox(this).apply {
            text = "Modalità rapida"
            isChecked = stock.isEnabled
            setOnCheckedChangeListener { _, enabled ->
                stock.isEnabled = enabled
                prefs.edit().putBoolean("fastDisplay", enabled).apply()
            }
        })
        box.addView(stock)
        label("Le modifiche valgono dal prossimo avvio del display.", 15f)
        val mic = button("Autorizza dettatura") { permission.launch(Permission.MICROPHONE) }
        val camera = button("Autorizza fotocamera") { permission.launch(Permission.CAMERA) }
        label("Negli elenchi scorri a destra per tornare indietro. Su una chat scorri a sinistra e conferma per cambiare i preferiti. Con lo scorrimento nativo scorri in verticale e seleziona il titolo per tornare alla lista. Le azioni sono in fondo. Con la lettura a pagine usa il pinch indice e poi destra per tornare.", 15f)
        val pair = button("Abbina icona in griglia") { launcher(true) }
        val revoke = button("Disattiva icona in griglia") { launcher(false) }
        val stop = button("Chiudi Display") { stopService(Intent(this, DisplayService::class.java)) }
        val disconnect = button("Scollega Meta AI") {
            stopService(Intent(this, DisplayService::class.java))
            Wearables.startUnregistration(this)
        }
        button("Torna a Companion") { finish() }
        lifecycleScope.launch {
            repeatOnLifecycle(androidx.lifecycle.Lifecycle.State.RESUMED) {
                DisplayService.pickFile.collect { if (it) pick() }
            }
        }
        lifecycleScope.launch { Glasses.status.collect { status.text = it } }
        lifecycleScope.launch {
            Wearables.registrationErrorStream.collect {
                Glasses.status.value = "Meta AI · " + it.name + "\n" + it.description
            }
        }
        lifecycleScope.launch {
            Wearables.registrationState.collect { reg ->
                open.isEnabled = reg != RegistrationState.REGISTERING && reg != RegistrationState.UNREGISTERING
                registered = reg == RegistrationState.REGISTERED
                if (registered || reg == RegistrationState.AVAILABLE)
                    prefs.edit().putBoolean("glasses", registered).apply()
                info.text = if (registered) "Registrato con Meta AI" else "Meta AI · " + reg.name
                open.text = if (registered) "Apri sessioni" else "Collega Meta AI"
                listOf(mic, camera, pair, revoke, stop, disconnect).forEach { it.isEnabled = registered }
                if (registered && requested != null) connect()
            }
        }
    }
}
