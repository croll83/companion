package app.companion.mobile

internal enum class VoiceSource(val label: String) { LAUNCHER("Android"), STREAM("Meta") }

// Both callbacks run on the main thread. Pair only opposite sources for one launch.
internal class VoiceGate {
    private var source: VoiceSource? = null
    private var started = 0L

    fun launch(from: VoiceSource, now: Long, start: () -> Boolean): Boolean {
        if (source != null && source != from && now - started < 1500) {
            reset()
            return true
        }
        reset()
        if (!start()) return false
        source = from
        started = now
        return true
    }

    fun reset() { source = null }
}
