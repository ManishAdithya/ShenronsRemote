package com.homeremote.bravia.tv

import com.homeremote.bravia.tv.TvException.Kind.*
import kotlinx.coroutines.suspendCancellableCoroutine
import okhttp3.*
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit
import javax.net.SocketFactory
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** Sony's pre-Android BRAVIA REST API, IRCC-IP SOAP. */
class SonyClient(
    private val cookies: PersistentCookies,
    socketFactory: SocketFactory = SocketFactory.getDefault(),
    private val port: Int = 80,
    private val rendererPort: Int = 52323,
    private val allowed: (String) -> Boolean = LanGuard::isLocal,
) {
    enum class Registration { OK, PIN_REQUIRED }
    class Reply(val status: Int, val body: String, val headers: Headers)

    /** Sends no credentials: used until a device has shown that it is the TV. */
    private val anonymous = OkHttpClient.Builder()
        .socketFactory(socketFactory)
        .protocols(listOf(Protocol.HTTP_1_1))
        .proxy(java.net.Proxy.NO_PROXY)
        .followRedirects(false)
        // A silently re-sent request would press a button twice.
        .retryOnConnectionFailure(false)
        .connectionPool(ConnectionPool(0, 1, TimeUnit.SECONDS))
        .connectTimeout(2500, TimeUnit.MILLISECONDS)
        .readTimeout(5, TimeUnit.SECONDS)
        .callTimeout(8, TimeUnit.SECONDS)
        .build()
    private val session = anonymous.newBuilder().cookieJar(cookies).build()

    internal suspend fun local(request: Request) = execute(request, false)

    internal fun socket(ip: String, url: String, listener: WebSocketListener): WebSocket {
        val request = Request.Builder().url(url).build()
        require(url.startsWith("ws://") && request.url.host == ip && allowed(ip) &&
            request.url.username.isEmpty() && request.url.password.isEmpty())
        return anonymous.newBuilder().pingInterval(20, TimeUnit.SECONDS).build().newWebSocket(request, listener)
    }

    // ---- Pairing

    /** @param sendSession only true for the already paired TV. */
    suspend fun register(ip: String, clientId: String, pin: String? = null, sendSession: Boolean): Registration {
        val body = JSONObject().put("method", "actRegister").put("id", 1).put("version", "1.0").put(
            "params", JSONArray()
                .put(JSONObject().put("clientid", clientId).put("nickname", "Shenron's Remote").put("level", "private"))
                .put(JSONArray())
        )
        val request = json(ip, "accessControl", body)
            .apply { if (pin != null) header("Authorization", Credentials.basic("", pin)) }.build()
        val reply = execute(request, sendSession)
        val error = errorOf(reply)
        return when {
            reply.status == 401 || error?.first == 401 -> Registration.PIN_REQUIRED
            reply.status == 200 && error == null -> {
                val fresh = Cookie.parseAll(request.url, reply.headers)
                if (!sendSession) {
                    if (fresh.isEmpty()) throw TvException(REJECTED, "The TV accepted pairing but returned no session. Try again.")
                    cookies.clear()
                }
                cookies.saveFromResponse(request.url, fresh)
                Registration.OK
            }
            else -> throw failure(reply, error)
        }
    }

    // ---- Queries

    suspend fun remoteCodes(ip: String): Map<String, String> {
        val list = call(ip, "system", "getRemoteControllerInfo", id = 54, auth = false).optJSONArray(1).objects()
        return list.mapNotNull { o -> o.text("name")?.let { n -> o.text("value")?.let { n to it } } }.toMap(LinkedHashMap())
            .ifEmpty { throw TvException(UNSUPPORTED, "This device didn't return any remote-control buttons.") }
    }

    suspend fun powerStatus(ip: String): String? =
        call(ip, "system", "getPowerStatus").optJSONObject(0)?.text("status")

    suspend fun setPower(ip: String, on: Boolean) {
        call(ip, "system", "setPowerStatus", JSONArray().put(JSONObject().put("status", on)))
    }

    suspend fun systemInfo(ip: String): SystemInfo {
        val o = call(ip, "system", "getSystemInformation").optJSONObject(0)
        return SystemInfo(o?.text("model"), o?.text("macAddr"))
    }

    suspend fun wolEnabled(ip: String): Boolean =
        call(ip, "system", "getWolMode").optJSONObject(0)?.optBoolean("enabled") == true

    suspend fun volume(ip: String): Volume? {
        val all = call(ip, "audio", "getVolumeInformation", id = 2).optJSONArray(0).objects()
        val o = all.firstOrNull { it.optString("target") == "speaker" } ?: all.firstOrNull() ?: return null
        return Volume(o.getInt("volume"), o.optInt("maxVolume", 100).coerceAtLeast(1), o.optBoolean("mute"))
    }

    suspend fun apps(ip: String): List<TvApp> = call(ip, "appControl", "getApplicationList").optJSONArray(0).objects()
        .mapNotNull { o -> o.text("uri")?.let { TvApp(o.text("title") ?: it, it) } }

    suspend fun appMethods(ip: String): Set<String> {
        val methods = call(ip, "appControl", "getMethodTypes", JSONArray().put(""))
        return (0 until methods.length()).mapNotNull {
            val entry = methods.optJSONArray(it) ?: return@mapNotNull null
            if (entry.optString(3) != "1.0" && entry.optJSONArray(3)?.optString(0) != "1.0") return@mapNotNull null
            if (entry.optString(0) == "setTextForm" && entry.optJSONArray(1)?.optString(0) != "string") return@mapNotNull null
            entry.optString(0)
        }.toSet()
    }

    suspend fun youtube(ip: String, methods: Set<String>): String? {
        return if ("setActiveApp" in methods) apps(ip).firstOrNull { it.title.trim().equals("YouTube", true) }?.uri else null
    }

    suspend fun setText(ip: String, text: String) {
        call(ip, "appControl", "setTextForm", JSONArray().put(text))
    }

    suspend fun launchApp(ip: String, uri: String) {
        call(ip, "appControl", "setActiveApp", JSONArray().put(JSONObject().put("uri", uri)))
    }

    // ---- Buttons

    suspend fun sendIrcc(ip: String, code: String) {
        require(code.matches(Regex("[A-Za-z0-9+/=]+"))) { "Malformed IRCC code" }
        val soap = """<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:X_SendIRCC xmlns:u="urn:schemas-sony-com:service:IRCC:1"><IRCCCode>$code</IRCCCode></u:X_SendIRCC></s:Body></s:Envelope>"""
        val request = Request.Builder().url(url(ip, "sony/IRCC"))
            .header("SOAPACTION", "\"urn:schemas-sony-com:service:IRCC:1#X_SendIRCC\"")
            .post(soap.toByteArray().toRequestBody("text/xml; charset=UTF-8".toMediaType())).build()
        val reply = execute(request, auth = true)
        if (reply.status != 200 || reply.body.contains(":Fault")) throw failure(reply, null)
    }

    /** Fetches a URL advertised by the TV, but only if it really points at the TV. */
    suspend fun get(ip: String, url: String): Reply? =
        sameHost(ip, url)?.let { execute(Request.Builder().url(it).build(), auth = false) }?.takeIf { it.status == 200 }

    // The W900B advertises this renderer on a separate port. Never send Sony cookies there.
    suspend fun cast(ip: String, share: MediaShare, renderer: String? = null): Boolean {
        if (renderer != null) {
            startMedia(ip, share, renderer)
            return true
        }
        val description = try { get(ip, "http://$ip:$rendererPort/dmr.xml")?.body }
            catch (_: TvException) { null }
        if (description?.contains("urn:schemas-upnp-org:service:AVTransport:1") == true &&
            description.contains("/upnp/control/AVTransport")) {
            try {
                startMedia(ip, share, null)
                return true
            } catch (e: TvException) {
                if (e.kind == UNREACHABLE) throw e
            }
        }
        // Some sets allow only registered remote devices to start playback.
        try {
            call(ip, "avContent", "setPlayContent", JSONArray().put(JSONObject().put("uri", share.url)))
        } catch (e: TvException) {
            if (e.kind == AUTH || e.kind == UNREACHABLE) throw e
            throw TvException(REJECTED, "TV refused playback. Check Renderer Access Control for this phone and try an MP4 or JPEG.")
        }
        return false
    }

    private suspend fun startMedia(ip: String, share: MediaShare, renderer: String?) {
        val kind = when (share.mime.substringBefore('/')) {
            "image" -> "imageItem.photo"
            "audio" -> "audioItem.musicTrack"
            else -> "videoItem"
        }
        val didl = """<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"><item id="1" parentID="0" restricted="1"><dc:title>Phone media</dc:title><upnp:class>object.item.$kind</upnp:class><res protocolInfo="http-get:*:${share.mime}:*">${share.url}</res></item></DIDL-Lite>"""
        val metadata = didl.replace("<", "&lt;").replace(">", "&gt;")
        transport(ip, "SetAVTransportURI", "<CurrentURI>${share.url}</CurrentURI><CurrentURIMetaData>$metadata</CurrentURIMetaData>", renderer)
        transport(ip, "Play", "<Speed>1</Speed>", renderer)
    }

    suspend fun stopRenderer(ip: String, renderer: String? = null) = transport(ip, "Stop", "", renderer)

    private suspend fun transport(ip: String, action: String, args: String, renderer: String?) {
        val service = "urn:schemas-upnp-org:service:AVTransport:1"
        val body = """<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:$action xmlns:u="$service"><InstanceID>0</InstanceID>$args</u:$action></s:Body></s:Envelope>"""
        val target = sameHost(ip, renderer ?: "http://$ip:$rendererPort/upnp/control/AVTransport")
            ?: throw TvException(REJECTED,"Invalid renderer address.")
        val request = Request.Builder().url(target)
            .header("SOAPACTION", "\"$service#$action\"")
            .post(body.toRequestBody("text/xml; charset=UTF-8".toMediaType())).build()
        val reply = execute(request, auth = false)
        if (reply.status != 200 || reply.body.contains(":Fault")) throw failure(reply, null)
    }

    // ---- Plumbing

    private fun sameHost(ip: String, url: String) = url.toHttpUrlOrNull()?.takeIf { it.host == ip && it.scheme == "http" }

    private fun url(ip: String, path: String): HttpUrl =
        "http://$ip:$port/$path".toHttpUrlOrNull() ?: throw TvException(REJECTED, "“$ip” is not a valid IP address.")

    private fun json(ip: String, service: String, body: JSONObject) = Request.Builder().url(url(ip, "sony/$service"))
        .post(body.toString().toByteArray().toRequestBody("application/json; charset=UTF-8".toMediaType()))

    private suspend fun call(
        ip: String, service: String, method: String, params: JSONArray = JSONArray(), id: Int = 1, auth: Boolean = true,
    ): JSONArray {
        val body = JSONObject().put("method", method).put("id", id).put("params", params).put("version", "1.0")
        val reply = execute(json(ip, service, body).build(), auth)
        val error = errorOf(reply)
        if (reply.status != 200 || error != null) throw failure(reply, error)
        return runCatching { JSONObject(reply.body).let { it.optJSONArray("result") ?: it.optJSONArray("results") ?: throw IllegalArgumentException() } }
            .getOrElse { throw TvException(UNSUPPORTED, "The device at $ip didn't answer like a Sony TV.") }
    }

    private suspend fun execute(request: Request, auth: Boolean): Reply {
        if (!allowed(request.url.host)) throw TvException(REJECTED, "Only addresses on your home network are allowed.")
        val call = (if (auth) session else anonymous).newCall(request)
        return suspendCancellableCoroutine { cont ->
            cont.invokeOnCancellation { call.cancel() }
            call.enqueue(object : Callback {
                override fun onFailure(call: Call, e: IOException) =
                    cont.resumeWithException(TvException(UNREACHABLE, "The TV isn't responding.", e))

                override fun onResponse(call: Call, response: Response) {
                    val reply = runCatching { response.use { Reply(it.code, it.body?.string().orEmpty(), it.headers) } }
                    reply.fold({ cont.resume(it) }) {
                        cont.resumeWithException(TvException(UNREACHABLE, "The connection to the TV was interrupted.", it))
                    }
                }
            })
        }
    }

    /** Sony reports many failures as HTTP 200 with {"error":[code,"message"]}. */
    private fun errorOf(r: Reply): Pair<Int, String>? = runCatching {
        JSONObject(r.body).optJSONArray("error")?.let { it.optInt(0) to it.optString(1) }
    }.getOrNull()

    private fun failure(r: Reply, error: Pair<Int, String>?): TvException {
        val code = error?.first ?: r.status
        return when (code) {
            401, 403 -> TvException(AUTH, "The TV no longer accepts this phone. Pair again.")
            12, 14, 15, 404, 501 -> TvException(UNSUPPORTED, "This TV doesn't support that function.")
            7, 40005 -> TvException(TV_OFF, "The TV can't do that right now. Its screen may be off.")
            else -> TvException(REJECTED, "The TV refused the command (${error?.second?.ifBlank { null } ?: "error $code"}).")
        }
    }

    private fun JSONArray?.objects(): List<JSONObject> =
        if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }
}
