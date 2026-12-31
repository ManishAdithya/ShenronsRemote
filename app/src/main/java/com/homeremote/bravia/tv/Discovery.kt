package com.homeremote.bravia.tv

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.SocketTimeoutException

/** LAN operations that need UDP. Faked in tests. */
interface Lan {
    suspend fun discover(): List<DiscoveredTv>
    suspend fun wake(mac: String, lastIp: String)
}

object Ssdp {
    const val RENDERER = "urn:schemas-upnp-org:device:MediaRenderer:1"
    const val LG = "urn:lge-com:service:webos-second-screen:1"
    const val SAMSUNG = "urn:schemas-upnp-org:device:MainTVAgent2:1"
    const val SCALAR = "urn:schemas-sony-com:service:ScalarWebAPI:1"
    const val IRCC = "urn:schemas-sony-com:service:IRCC:1"

    fun search(st: String) =
        "M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 1\r\nST: $st\r\n\r\n"

    fun headers(packet: String): Map<String, String> = packet.lineSequence().drop(1).mapNotNull {
        val i = it.indexOf(':')
        if (i <= 0) null else it.substring(0, i).trim().lowercase() to it.substring(i + 1).trim()
    }.toMap()

    /** Folds one reply into what is known about that address. */
    fun merge(old: DiscoveredTv?, ip: String, packet: String): DiscoveredTv {
        val h = headers(packet)
        val st = h["st"].orEmpty()
        val sony = st.startsWith("urn:schemas-sony-com:")
        val base = old ?: DiscoveredTv(ip, isSony = false)
        val uuid = Regex("uuid:([0-9A-Za-z-]+)").find(h["usn"].orEmpty())?.groupValues?.get(1)
        return base.copy(
            // Only the Sony service's UUID identifies the TV.
            uuid = if (sony) uuid ?: base.uuid else base.uuid,
            isSony = base.isSony || sony,
            platform = when {
                sony || base.isSony -> Platform.SONY
                st == LG -> Platform.LG
                st == SAMSUNG -> Platform.SAMSUNG
                old != null -> old.platform
                else -> Platform.DLNA
            },
            location = if (st == RENDERER) h["location"] ?: base.location else base.location,

        )
    }

    fun magicPacket(mac: String): ByteArray {
        val hex = mac.filter { it.isLetterOrDigit() }
        require(hex.length == 12) { "Bad MAC address" }
        val bytes = hex.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
        return ByteArray(6) { -1 } + ByteArray(96) { bytes[it % 6] }
    }
}

class UdpLan(
    private val openSocket: () -> DatagramSocket,
    private val withMulticast: suspend (suspend () -> List<DiscoveredTv>) -> List<DiscoveredTv> = { it() },
    private val description: suspend (ip: String, url: String) -> String?,
) : Lan {
    override suspend fun discover(): List<DiscoveredTv> = withContext(Dispatchers.IO) {
        withMulticast {
            val found = LinkedHashMap<String, DiscoveredTv>()
            val locations = HashMap<String, String>()
            openSocket().use { socket ->
                socket.soTimeout = 250
                val group = InetAddress.getByName("239.255.255.250")
                val buffer = ByteArray(4096)
                repeat(2) { // UDP is lossy, so ask twice
                    for (st in listOf(Ssdp.SCALAR, Ssdp.IRCC, Ssdp.LG, Ssdp.SAMSUNG, Ssdp.RENDERER)) {
                        val data = Ssdp.search(st).toByteArray()
                        socket.send(DatagramPacket(data, data.size, group, 1900))
                    }
                    val end = System.nanoTime() + 1_600_000_000L
                    while (System.nanoTime() < end) {
                        ensureActive()
                        val packet = DatagramPacket(buffer, buffer.size)
                        try { socket.receive(packet) } catch (_: SocketTimeoutException) { continue }
                        val ip = packet.address.hostAddress ?: continue
                        if (!LanGuard.isLocal(ip)) continue
                        val text = String(packet.data, 0, packet.length)
                        found[ip] = Ssdp.merge(found[ip], ip, text)
                        val h = Ssdp.headers(text)
                        if (h["st"].orEmpty().startsWith("urn:schemas-sony-com:")) h["location"]?.let { locations[ip] = it }
                    }
                }
            }
            found.values.filter { it.platform != Platform.DLNA || it.location != null }.map { tv ->
                val xml = (tv.location ?: locations[tv.ip])?.let { runCatching { description(tv.ip, it) }.getOrNull() }.orEmpty()
                fun tag(name: String) = Regex("<$name>([^<]+)</$name>").find(xml)?.groupValues?.get(1)?.trim()
                val vendor = tag("manufacturer").orEmpty().lowercase()
                val type = when {
                    tv.isSony || "sony" in vendor -> Platform.SONY
                    "samsung" in vendor -> Platform.SAMSUNG
                    "lg electronics" in vendor -> Platform.LG
                    "philips" in vendor -> Platform.PHILIPS
                    else -> tv.platform
                }
                tv.copy(name = tag("friendlyName") ?: tag("modelName"), platform = type)
            }
        }
    }

    override suspend fun wake(mac: String, lastIp: String) = withContext(Dispatchers.IO) {
        val data = Ssdp.magicPacket(mac)
        openSocket().use { socket ->
            socket.broadcast = true
            repeat(3) {
                for (target in listOf("255.255.255.255", lastIp.substringBeforeLast('.') + ".255"))
                    socket.send(DatagramPacket(data, data.size, InetAddress.getByName(target), 9))
            }
        }
    }
}
