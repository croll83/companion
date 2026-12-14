package app.companion.mobile

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.media.*
import android.net.Uri
import com.meta.wearable.dat.camera.addCamera
import com.meta.wearable.dat.camera.types.*
import com.meta.wearable.dat.core.session.DeviceSession
import java.io.ByteArrayOutputStream
import java.io.File
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*

internal data class Media(val mime: String, val bytes: ByteArray) {
    init { require(bytes.size in 1..10 * 1024 * 1024) }

    companion object {
        suspend fun read(resolver: ContentResolver, uri: Uri): Media = withContext(Dispatchers.IO) {
            require(uri.scheme == "content")
            val mime = resolver.getType(uri) ?: error("type")
            require(mime in setOf("image/jpeg", "image/png", "video/mp4"))
            val output = ByteArrayOutputStream()
            resolver.openInputStream(uri)!!.use { input ->
                val buffer = ByteArray(16384)
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    require(output.size() + count <= 10 * 1024 * 1024)
                    output.write(buffer, 0, count)
                }
            }
            Media(mime, output.toByteArray())
        }

        suspend fun capture(session: DeviceSession, video: Boolean, cache: File): Media {
            val camera = session.addCamera(StreamConfiguration(videoQuality = VideoQuality.MEDIUM, frameRate = 15))
                .fold({ it }, { _, _ -> error("camera") })
            try {
                val stream = camera.stream
                stream.start().onFailure { _, _ -> error("start") }
                val frames = stream.videoStream
                frames.first()
                if (!video) {
                    val photo = stream.capturePhoto().fold({ it }, { _, _ -> error("capture") })
                    return withContext(Dispatchers.IO) {
                        val bitmap = when (photo) {
                            is PhotoData.HEIC -> ImageDecoder.decodeBitmap(ImageDecoder.createSource(photo.data.duplicate().apply { rewind() }))
                            is PhotoData.Bitmap -> photo.bitmap
                            else -> error("format")
                        }
                        val output = ByteArrayOutputStream()
                        check(bitmap.compress(Bitmap.CompressFormat.JPEG, 90, output))
                        Media("image/jpeg", output.toByteArray())
                    }
                }
                return withContext(Dispatchers.IO) {
                    val file = File.createTempFile("clip", ".mp4", cache)
                    var clip: Clip? = null
                    try {
                        frames.first { frame ->
                            require(!frame.isCompressed)
                            val encoder = clip ?: Clip(file, frame.width, frame.height).also { clip = it }
                            encoder.frame(frame.buffer.duplicate())
                        }
                        clip!!.finish()
                        Media("video/mp4", file.readBytes())
                    } finally {
                        clip?.close()
                        file.delete()
                    }
                }
            } finally { camera.close() }
        }
    }
}

// Five seconds of silent video. DAT delivers planar I420, while codec planes can be interleaved.
private class Clip(file: File, val width: Int, val height: Int) {
    val codec = MediaCodec.createEncoderByType("video/avc")
    val muxer = MediaMuxer(file.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
    val start = System.nanoTime()
    var track = -1
    init {
        try {
            val format = MediaFormat.createVideoFormat("video/avc", width, height).apply {
                setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
                setInteger(MediaFormat.KEY_BIT_RATE, 2000000)
                setInteger(MediaFormat.KEY_FRAME_RATE, 15)
                setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1)
            }
            codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            codec.start()
        } catch (e: Exception) { close(); throw e }
    }
    fun frame(src: java.nio.ByteBuffer): Boolean {
        drain(false)
        val index = codec.dequeueInputBuffer(10000)
        if (index < 0) return false
        val size = width * height * 3 / 2
        require(src.remaining() == size)
        codec.getInputImage(index)!!.planes.forEachIndexed { plane, p ->
            val w = if (plane == 0) width else width / 2
            val h = if (plane == 0) height else height / 2
            val out = p.buffer
            val start = out.position()
            repeat(h) { y ->
                out.position(start + y * p.rowStride)
                if (p.pixelStride == 1) {
                    val row = src.slice()
                    row.limit(w)
                    out.put(row)
                    src.position(src.position() + w)
                } else repeat(w) { x -> out.put(start + y * p.rowStride + x * p.pixelStride, src.get()) }
            }
        }
        val us = (System.nanoTime() - start) / 1000
        codec.queueInputBuffer(index, 0, size, us, 0)
        return us >= 5000000L
    }
    fun finish() {
        drain(false)
        val index = codec.dequeueInputBuffer(500000)
        check(index >= 0)
        codec.queueInputBuffer(index, 0, 0, (System.nanoTime() - start) / 1000, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
        drain(true)
        muxer.stop()
    }
    private fun drain(final: Boolean) {
        val info = MediaCodec.BufferInfo()
        while (true) {
            val index = codec.dequeueOutputBuffer(info, if (final) 500000 else 0)
            if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                track = muxer.addTrack(codec.outputFormat)
                muxer.start()
            } else if (index < 0) { check(!final); return }
            else {
                if (info.size > 0 && info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0)
                    muxer.writeSampleData(track, codec.getOutputBuffer(index)!!, info)
                codec.releaseOutputBuffer(index, false)
                if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
            }
        }
    }
    fun close() { try { codec.release() } finally { muxer.release() } }
}
