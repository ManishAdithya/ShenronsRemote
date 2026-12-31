package com.homeremote.bravia.tv

import com.homeremote.bravia.tv.TvKey.*
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import okhttp3.*
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.Closeable
import java.util.Base64

/** One TV session. No Sony cookies or PINs are shared with other protocols. */
class NetworkRemote(private val api: SonyClient, val tv: SavedTv, private val storage: KeyValue,
                    private val port: Int? = null) : Closeable {
    internal var androidTv: AndroidRemote? = null
    private val ip = tv.ip
    private val sockets = mutableListOf<WebSocket>()
    private val messages = Channel<String>(64)
    private var pointer: WebSocket? = null
    private var endpoint = ""
    val rendererUrl get() = endpoint.takeIf { tv.platform == Platform.DLNA && it.isNotEmpty() }
    private val disconnected = CompletableDeferred<Unit>()
    private val lost get() = TvException(TvException.Kind.UNREACHABLE, "Lost connection to ${tv.platform.title}.")
    private fun reject(message: String): Nothing = throw TvException(TvException.Kind.REJECTED, message)

    private suspend fun open(url: String, buttons: Boolean = false): WebSocket {
        val ready = CompletableDeferred<Unit>()
        val socket = api.socket(ip, url, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) { ready.complete(Unit) }
            override fun onMessage(webSocket: WebSocket, text: String) {
                if (!buttons) messages.trySend(text)
            }
            fun ended() {
                ready.completeExceptionally(lost)
                disconnected.complete(Unit)
                messages.close(lost)
            }
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = ended()
            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) = ended()
        })
        sockets.add(socket)
        ready.await()
        return socket
    }

    private suspend fun read() = JSONObject(messages.receive())
    private fun send(socket: WebSocket, data: String) {
        if (!socket.send(data)) throw lost
    }

    suspend fun connect(): Map<String,String> {
        androidTv?.let { return it.connect().mapKeys { entry -> entry.key.names.first() } }
        val keys = withTimeoutOrNull(45000) {
            when (tv.platform) {
                Platform.SAMSUNG -> samsung()
                Platform.LG -> lg()
                Platform.PHILIPS -> philips()
                Platform.DLNA -> dlna()
                else -> error("Use Sony registration")
            }
        } ?: reject("Approval timed out. Allow the remote on your TV and try again.")
        return keys.mapKeys { it.key.names.first() }
    }

    private fun digits(prefix: String) = TvKey.digits.withIndex().associate { (n, key) -> key to "$prefix$n" }

    private suspend fun samsung(): Map<TvKey,String> {
        val name = Base64.getEncoder().encodeToString("Shenron Remote".toByteArray())
        open("ws://$ip:${port ?: 8001}/api/v2/channels/samsung.remote.control?name=$name")
        while (true) {
            when (read().optString("event")) {
                "ms.channel.connect" -> break
                "ms.channel.unauthorized", "ms.channel.timeOut" -> reject("Allow this phone in Samsung Device Connection Manager.")
            }
        }
        return mapOf(UP to "UP", DOWN to "DOWN", LEFT to "LEFT", RIGHT to "RIGHT", OK to "ENTER",
            HOME to "HOME", BACK to "RETURN", VOLUME_UP to "VOLUP", VOLUME_DOWN to "VOLDOWN",
            MUTE to "MUTE", INPUT to "SOURCE", PLAY to "PLAY", PAUSE to "PAUSE", POWER_OFF to "POWEROFF",
            CHANNEL_UP to "CHUP", CHANNEL_DOWN to "CHDOWN", GUIDE to "GUIDE").plus(digits(""))
            .mapValues { "KEY_" + it.value }
    }

    private suspend fun lg(): Map<TvKey,String> {
        val socket = open("ws://$ip:${port ?: 3000}/")
        val key = "webos:$ip"
        val permissions = JSONArray(listOf("CONTROL_MOUSE_AND_KEYBOARD", "CONTROL_AUDIO", "CONTROL_POWER", "CONTROL_INPUT_MEDIA_PLAYBACK"))
        val manifest = JSONObject().put("manifestVersion",1).put("appVersion","2.0").put("permissions",permissions)
        val payload = JSONObject().put("pairingType","PROMPT").put("manifest",manifest).put("client-key",storage.get(key))
        send(socket, JSONObject().put("type","register").put("id","pair").put("payload",payload).toString())
        while (true) {
            val msg = read()
            when (msg.optString("type")) {
                "registered" -> {
                    msg.optJSONObject("payload")?.text("client-key")?.let { storage.put(key,it) }
                    break
                }
                "error" -> { storage.put(key,null); reject("LG pairing refused. Enable LG Connect Apps and approve this phone.") }
            }
        }
        send(socket, """{"type":"request","id":"keys","uri":"ssap://com.webos.service.networkinput/getPointerInputSocket"}""")
        val reply = read()
        val path = reply.optJSONObject("payload")?.text("socketPath") ?: reject("LG did not grant remote button access.")
        if (!path.startsWith("ws://") || path.removePrefix("ws://").substringBefore(':') != ip)
            reject("Unsupported LG button connection.")
        pointer = open(path, true)
        return mapOf(UP to "UP", DOWN to "DOWN", LEFT to "LEFT", RIGHT to "RIGHT", OK to "ENTER",
            BACK to "BACK", HOME to "HOME", VOLUME_UP to "VOLUMEUP", VOLUME_DOWN to "VOLUMEDOWN",
            MUTE to "MUTE", INPUT to "INPUT_HUB", PLAY to "PLAY", PAUSE to "PAUSE", POWER_OFF to "turnOff",
            CHANNEL_UP to "CHANNELUP", CHANNEL_DOWN to "CHANNELDOWN", GUIDE to "PROGRAM") + digits("")
    }

    private suspend fun philips(): Map<TvKey,String> {
        endpoint = "http://$ip:${port ?: 1925}/1"
        val body = api.get(ip,"$endpoint/system")?.body ?: reject("JointSpace v1 was unavailable.")
        val info = JSONObject(body)
        if (!info.has("model") && !info.has("name") && !info.has("softwareversion")) reject("Unexpected Philips response.")
        return mapOf(UP to "CursorUp", DOWN to "CursorDown", LEFT to "CursorLeft", RIGHT to "CursorRight",
            OK to "Confirm", BACK to "Back", HOME to "Home", INPUT to "Source", VOLUME_UP to "VolumeUp",
            VOLUME_DOWN to "VolumeDown", MUTE to "Mute", PLAY to "Play", PAUSE to "Pause",
            PREVIOUS to "Previous", NEXT to "Next", POWER_OFF to "Standby",
            CHANNEL_UP to "ChannelStepUp", CHANNEL_DOWN to "ChannelStepDown") + digits("Digit")
    }

    private suspend fun dlna(): Map<TvKey,String> {
        val location = tv.location ?: reject("Scan and select a nearby media renderer first.")
        val xml = api.get(ip,location)?.body ?: reject("Renderer description unavailable.")
        val service = Regex("<service>[\\s\\S]*?</service>").findAll(xml).firstOrNull {
            it.value.contains("urn:schemas-upnp-org:service:AVTransport:1")
        }?.value ?: reject("No compatible AVTransport service.")
        val path = Regex("<controlURL>([^<]+)</controlURL>").find(service)?.groupValues?.get(1)?.trim()
            ?: reject("No playback address.")
        val url = location.toHttpUrlOrNull()?.resolve(path)
        if (url == null || url.host != ip || url.scheme != "http" || url.username.isNotEmpty() || url.password.isNotEmpty())
            reject("Invalid renderer address.")
        endpoint = url.toString()
        return mapOf(PLAY to "Play", PAUSE to "Pause", PREVIOUS to "Previous", NEXT to "Next")
    }

    suspend fun press(code: String) {
        if (disconnected.isCompleted) throw lost
        when (tv.platform) {
            Platform.ANDROID -> checkNotNull(androidTv).press(code)
            Platform.SAMSUNG -> send(sockets.first(), """{"method":"ms.remote.control","params":{"Cmd":"Click","DataOfCmd":"$code","Option":"false","TypeOfRemote":"SendRemoteKey"}}""")
            Platform.LG -> if (code == "turnOff") send(sockets.first(),"""{"type":"request","id":"off","uri":"ssap://system/turnOff"}""")
                else send(checkNotNull(pointer),"type:button\nname:$code\n\n")
            Platform.PHILIPS -> post("$endpoint/input/key",JSONObject().put("key",code).toString())
            Platform.DLNA -> {
                val service = "urn:schemas-upnp-org:service:AVTransport:1"
                val args = if (code == "Play") "<Speed>1</Speed>" else ""
                post(endpoint, """<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:$code xmlns:u="$service"><InstanceID>0</InstanceID>$args</u:$code></s:Body></s:Envelope>""",service+"#"+code)
            }
            else -> error("Unexpected platform")
        }
    }

    private suspend fun post(url: String, body: String, action: String? = null) {
        val type = if (action == null) "application/json" else "text/xml; charset=UTF-8"
        val req = Request.Builder().url(url).post(body.toRequestBody(type.toMediaType()))
        if (action != null) req.header("SOAPACTION","\"$action\"")
        val response = api.local(req.build())
        if (response.status !in 200..299 || response.body.contains(":Fault")) reject("TV refused that control.")
    }

    suspend fun monitor() {
        androidTv?.let { return it.monitor() }
        if (sockets.isNotEmpty()) disconnected.await()
        else while (true) {
            delay(10000)
            if (api.get(ip,tv.location.takeIf { tv.platform == Platform.DLNA } ?: "$endpoint/system") == null) break
        }
        throw lost
    }

    override fun close() { androidTv?.close(); sockets.forEach { it.cancel() } }
}
