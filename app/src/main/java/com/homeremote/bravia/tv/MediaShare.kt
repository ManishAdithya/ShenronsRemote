package com.homeremote.bravia.tv

import java.io.*
import java.net.*
import java.util.UUID
import java.util.concurrent.*
import kotlin.concurrent.thread

/** One local item, one receiver and a fresh URL for each cast. */
class MediaShare(address: InetAddress, private val receiver: String, val mime: String,
                 private val size: Long, private val open: () -> InputStream) : Closeable {
    private val path = "/" + UUID.randomUUID() + "." + when (mime) {
        "audio/mpeg" -> "mp3"
        "image/jpeg" -> "jpg"
        "audio/mp4" -> "m4a"
        "video/x-matroska" -> "mkv"
        else -> mime.substringAfter('/').filter { it.isLetterOrDigit() }
    }
    init { require(size > 0 && mime.matches(Regex("(audio|image|video)/[a-zA-Z0-9.+-]+"))) }
    private val listener = ServerSocket(0, 4, address)
    val url = "http://" + address.hostAddress + ":" + listener.localPort + path
    private val clients = ConcurrentHashMap.newKeySet<Socket>()
    private val workers = ThreadPoolExecutor(0, 4, 10, TimeUnit.SECONDS, SynchronousQueue())
    @Volatile var requested = false
        private set

    init {
        thread(name = "TV media", isDaemon = true) {
            try {
                while (!listener.isClosed) {
                    val socket = listener.accept()
                    if (socket.inetAddress.hostAddress != receiver) {
                        socket.close()
                        continue
                    }
                    clients.add(socket)
                    try {
                        workers.execute {
                            try { socket.use { respond(it) } }
                            catch (_: IOException) { /* Receivers disconnect while seeking. */ }
                            catch (_: SecurityException) { /* Revoked file access. */ }
                            finally { clients.remove(socket) }
                        }
                    } catch (_: RejectedExecutionException) {
                        clients.remove(socket)
                        socket.close()
                    }
                }
            } catch (_: IOException) { close() }
        }
    }

    private fun respond(socket: Socket) {
        socket.soTimeout = 8000
        val input = socket.getInputStream().buffered()
        val out = socket.getOutputStream().buffered()
        fun headers(status: String, extra: String = "Content-Length: 0\r\n") {
            out.write("HTTP/1.1 $status\r\nConnection: close\r\n$extra\r\n".toByteArray())
            out.flush()
        }
        val raw = StringBuilder()
        while (!raw.endsWith("\r\n\r\n")) {
            val c = input.read()
            if (c < 0 || raw.length >= 16384) return
            raw.append(c.toChar())
        }
        val lines = raw.toString().split("\r\n")
        val request = lines.first().split(' ')
        if (request.size != 3 || request[1] != path || request[0] !in listOf("GET","HEAD"))
            return headers("404 Not Found")
        val range = lines.firstOrNull { it.startsWith("Range:", true) }?.substringAfter(':')?.trim()
        var first = 0L
        var last = size - 1
        var extra = ""
        if (range != null) {
            fun invalid() = headers("416 Range Not Satisfiable", "Content-Length: 0\r\nContent-Range: bytes */$size\r\n")
            val parts = Regex("bytes=(\\d*)-(\\d*)", RegexOption.IGNORE_CASE).matchEntire(range)?.groupValues ?: return invalid()
            if (parts[1].isEmpty()) {
                first = (size - (parts[2].toLongOrNull() ?: return invalid())).coerceAtLeast(0)
            } else {
                first = parts[1].toLongOrNull() ?: return invalid()
                if (parts[2].isNotEmpty()) last = minOf(last, parts[2].toLongOrNull() ?: return invalid())
            }
            if (first > last) return invalid()
            extra = "Content-Range: bytes $first-$last/$size\r\n"
        }
        var remaining = last - first + 1
        val mode = if (mime.startsWith("image/")) "Interactive" else "Streaming"
        headers(if (range == null) "200 OK" else "206 Partial Content",
            extra + "Content-Type: $mime\r\nContent-Length: $remaining\r\nAccept-Ranges: bytes\r\n" +
                "transferMode.dlna.org: $mode\r\ncontentFeatures.dlna.org: DLNA.ORG_OP=01;DLNA.ORG_CI=0\r\n")
        if (request[0] == "HEAD") return
        open().use { source ->
            var skip = first
            while (skip > 0 && !socket.isClosed) {
                val n = source.skip(skip)
                if (n > 0) skip -= n else if (source.read() < 0) return else skip--
            }
            val buffer = ByteArray(65536)
            while (remaining > 0 && !socket.isClosed) {
                val n = source.read(buffer, 0, minOf(remaining, buffer.size.toLong()).toInt())
                if (n <= 0) break
                out.write(buffer, 0, n)
                out.flush()
                requested = true
                remaining -= n
            }
        }
    }

    override fun close() {
        listener.close()
        workers.shutdownNow()
        clients.forEach { runCatching { it.close() } }
    }
}
