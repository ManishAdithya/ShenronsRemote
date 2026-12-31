package com.homeremote.bravia

import android.app.Application
import android.net.*
import android.net.wifi.WifiManager
import androidx.compose.runtime.*
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.homeremote.bravia.tv.*
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import java.net.DatagramSocket
import java.net.InetAddress

private const val QUEUE = 8

class Remote(app: Application) : AndroidViewModel(app) {
    private val prefs = app.getSharedPreferences("remote", 0)
    private val storage = object : KeyValue {
        override fun get(key: String) = prefs.getString(key, null)
        override fun put(key: String, value: String?) = prefs.edit().putString(key, value).apply()
    }
    private val store = Store(storage)
    private val cm = app.getSystemService(ConnectivityManager::class.java)
    private val wifi = app.getSystemService(WifiManager::class.java)
    private fun network() = cm.activeNetwork?.takeIf {
        cm.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
    }
    private var net: Network? = null
    private lateinit var api: SonyClient
    private lateinit var lan: Lan
    private var session: Job? = null
    private var monitor: Job? = null
    private var scan: Job? = null
    private var candidate: DiscoveredTv? = null
    // Holds a quickly typed channel number: a dropped digit would tune the wrong channel.
    private var queue = Channel<suspend () -> Unit>(QUEUE)
    var saved by mutableStateOf(store.tv)
    var platform by mutableStateOf(saved?.platform ?: Platform.SONY)
    private var androidCode: CompletableDeferred<String>? = null
    private var connecting: NetworkRemote? = null
    fun pairedAndroid() = storage.get("android.remote.key.${address.trim()}") != null
    fun pairAgain() {
        storage.put("android.remote.key.${address.trim()}",null)
        connect()
    }
    private var other: NetworkRemote? = null
    val sony get() = saved?.platform == Platform.SONY
    var address by mutableStateOf(saved?.ip ?: "192.168.1.5")
    var setup by mutableStateOf(saved == null)
    var status by mutableStateOf("Connecting")
    var error by mutableStateOf("")
    var pinNeeded by mutableStateOf(false)
    var busy by mutableStateOf(false)
    var online by mutableStateOf(false)
    var devices by mutableStateOf(emptyList<DiscoveredTv>())
    var scanning by mutableStateOf(false)
    var volume by mutableStateOf<Volume?>(null)
    var codes by mutableStateOf(emptyMap<String, String>())
    var youtube by mutableStateOf<String?>(null)
    var keyboard by mutableStateOf(false)
    var standby by mutableStateOf(false)
    val canShare get() = sony || saved?.platform == Platform.DLNA
    var casting by mutableStateOf(false)
        private set
    var castStatus by mutableStateOf("")
    private var castJob: Job? = null
    private var share: MediaShare? = null
    private var renderer = false

    fun stopCast(sendStop: Boolean = true) {
        castJob?.cancel()
        share?.close()
        share = null
        val ip = saved?.ip
        if (sendStop && renderer && ip != null && online) {
            val client = api
            val target = other?.rendererUrl
            viewModelScope.launch { runCatching { client.stopRenderer(ip, target) } }
        }
        renderer = false
        casting = false
        castStatus = ""
    }

    fun cast(uri: Uri) {
        val ip = saved?.ip ?: return
        val wifiNetwork = net ?: return
        if (!canShare || casting || !online || uri.scheme != "content") return
        val client = api
        val target = if (sony) null else other?.rendererUrl ?: return
        casting = true
        castStatus = "Opening media…"
        castJob = viewModelScope.launch {
            try {
                val resolver = getApplication<Application>().contentResolver
                val (mime, size) = withContext(Dispatchers.IO) {
                    val type = resolver.getType(uri).orEmpty()
                    val length = resolver.openAssetFileDescriptor(uri, "r")?.use { it.length } ?: -1L
                    type to length
                }
                val local = cm.getLinkProperties(wifiNetwork)?.linkAddresses?.firstOrNull {
                    it.address is java.net.Inet4Address && LanGuard.isLocal(it.address.hostAddress.orEmpty())
                }?.address ?: error("No Wi-Fi address")
                val source = MediaShare(local, ip, mime, size) {
                    resolver.openInputStream(uri) ?: throw java.io.IOException()
                }
                share = source
                castStatus = "Contacting TV…"
                renderer = client.cast(ip, source, target)
                castStatus = "Waiting for the TV to request media…"
                repeat(60) {
                    if (source.requested) {
                        castStatus = "Sharing with $ip"
                        return@launch
                    }
                    delay(250)
                }
                stopCast(false)
                castStatus = "TV didn’t fetch this file. Check Renderer Access Control and try a local JPEG or MP4."
            } catch (e: Exception) {
                ensureActive()
                stopCast(false)
                castStatus = if (e is TvException) e.message.orEmpty()
                    else "Couldn’t share this file. Choose a downloaded video, photo or song with a known size."
            }
        }
    }

    fun start() {
        monitor?.cancel()
        monitor = viewModelScope.launch {
            while (isActive) {
                val current = network()
                if (net != current || current == null && status != "No Wi-Fi") {
                    stopWork()
                    net = current
                    devices = emptyList()
                    if (current == null) {
                        status = "No Wi-Fi"
                        error = "Join the same Wi-Fi as your TV."
                    } else {
                        api = SonyClient(store.cookies, current.socketFactory, allowed = { ip ->
                            LanGuard.isLocal(ip) && cm.getLinkProperties(current)?.routes?.any {
                                it.gateway?.isAnyLocalAddress != false && it.destination.prefixLength > 0 &&
                                    it.matches(InetAddress.getByName(ip))
                            } == true
                        })
                        lan = UdpLan({ DatagramSocket().apply { current.bindSocket(this) } }, { search ->
                            val lock = wifi.createMulticastLock("home-remote")
                            lock.acquire()
                            try { search() } finally { lock.release() }
                        }) { ip, url -> api.get(ip, url)?.body }
                        error = ""
                        if (saved != null && !setup) connect(auto = true)
                        else {
                            status = if (net == null) "No Wi-Fi" else "Choose TV"
                            discover()
                        }
                    }
                }
                delay(1200)
            }
        }
    }

    private fun stopWork() {
        if (casting) stopCast(false)
        connecting?.close()
        connecting = null
        other?.close()
        androidCode?.cancel()
        if (androidCode != null) pinNeeded = false
        androidCode = null
        other = null
        session?.cancel()
        scan?.cancel()
        online = false
        busy = false
        scanning = false
        volume = null
    }

    fun stop() {
        monitor?.cancel()
        stopWork()
        net = null
    }

    fun settings() {
        stopWork()
        setup = true
        status = if (net == null) "No Wi-Fi" else "Choose TV"
        pinNeeded = false
        error = ""
        discover()
    }

    fun discover() {
        if (net == null || scanning) return
        scanning = true
        scan = viewModelScope.launch {
            val android = async {
                runCatching { androidDisplays(getApplication<Application>().getSystemService(android.net.nsd.NsdManager::class.java)) }
                    .getOrDefault(emptyList())
            }
            val ssdp = runCatching { lan.discover() }.getOrDefault(emptyList())
            devices = (android.await() + ssdp).distinctBy { it.ip to it.platform }
            ensureActive()
            scanning = false
        }
    }

    val history get() = store.history

    fun switchTo(tv: SavedTv) {
        select(DiscoveredTv(tv.ip, tv.uuid, tv.name, tv.platform == Platform.SONY, tv.platform, tv.location))
    }

    fun select(tv: DiscoveredTv) {
        platform = tv.platform
        candidate = tv
        address = tv.ip
        connect()
    }

    fun connect(pin: String? = null, auto: Boolean = false) {
        if (net == null) { error = "Connect to your home Wi-Fi first."; return }
        if (pin != null && platform == Platform.ANDROID) {
            if (androidCode?.complete(pin) == true) { busy = true; error = "" }
            else error = "Pairing expired. Cancel and connect again."
            return
        }
        val target = if (auto) saved?.ip ?: return else address.trim()
        if (!LanGuard.isLocal(target)) { error = "Enter a private IPv4 address, such as 192.168.1.5."; return }
        val type = if (auto) saved?.platform ?: return else platform
        platform = type
        stopWork()
        if (type != Platform.SONY) {
            val device = candidate?.takeIf { it.ip == target && it.platform == type } ?: devices.find { it.ip == target }
            val previous = saved?.takeIf { it.ip == target && it.platform == type }
            val tv = if (auto) checkNotNull(saved) else SavedTv(target,
                device?.name ?: previous?.name ?: type.title, platform = type,
                location = if (type == Platform.DLNA) device?.location ?: previous?.location else null)
            session = viewModelScope.launch { connectOther(tv, auto) }
            return
        }
        session = viewModelScope.launch {
            var ip = target
            var identity = devices.find { it.ip == ip && it.platform == Platform.SONY } ?: candidate?.takeIf { it.ip == ip && it.isSony }
            var paired = auto
            var supplied = pin
            var renew = !auto
            while (isActive) {
                busy = true
                status = "Connecting"
                error = ""
                try {
                    val keys = api.remoteCodes(ip)
                    val previous = saved
                    if (renew || previous?.ip != ip || store.cookies.expiresAt() == null) {
                        val result = api.register(ip, store.clientId, supplied, sendSession = false)
                        if (result == SonyClient.Registration.PIN_REQUIRED) {
                            address = ip
                            candidate = identity
                            setup = true
                            pinNeeded = true
                            busy = false
                            status = "Pairing"
                            if (supplied != null) error = "PIN rejected. Check the code on the TV."
                            return@launch
                        }
                        supplied = null
                    }
                    val info = optional { api.systemInfo(ip) }
                    ensureActive()
                    val mac = info?.mac?.takeIf { it.matches(Regex("(?i)([0-9a-f]{2}[:-]?){5}[0-9a-f]{2}")) && it.any { c -> c in '1'..'9' || c.isLetter() } }
                    val wol = mac != null && runCatching { api.wolEnabled(ip) }.getOrNull() == true
                    ensureActive()
                    val tv = SavedTv(ip, info?.model ?: identity?.name ?: "Sony BRAVIA",
                        identity?.uuid ?: previous?.takeIf { it.ip == ip && it.platform == Platform.SONY }?.uuid, mac, wol)
                    saved = tv
                    store.remember(tv)
                    paired = true
                    renew = false
                    address = ip
                    setup = false
                    pinNeeded = false
                    codes = keys
                    youtube = null
                    keyboard = false
                    busy = false
                    active(tv)
                } catch (e: Exception) {
                    ensureActive()
                    if (casting) stopCast(false)
                    online = false
                    busy = false
                    volume = null
                    if (e is TvException && e.kind == TvException.Kind.AUTH && paired && !renew) {
                        renew = true
                        continue
                    }
                    status = if (standby) "Standby" else "Offline"
                    error = e.message ?: "Check Wi-Fi and the TV address."
                    if (!paired) return@launch
                    val uuid = saved?.uuid
                    if (uuid != null) {
                        val match = runCatching { lan.discover() }.getOrNull()?.find { it.uuid == uuid }
                        if (match != null) { identity = match; ip = match.ip }
                    }
                    delay(4000)
                }
            }
        }
    }

    private suspend fun connectOther(tv: SavedTv, retry: Boolean) {
        var reconnect = retry
        while (currentCoroutineContext().isActive) {
            val remote = NetworkRemote(api, tv, storage)
            connecting = remote
            if (tv.platform == Platform.ANDROID) {
                val network = net ?: return
                val owner = currentCoroutineContext()[Job]!!
                remote.androidTv = AndroidRemote(storage,tv.ip,::androidIdentity, { port ->
                    val target = InetAddress.getByName(tv.ip)
                    require(cm.getLinkProperties(network)?.routes?.any {
                        it.gateway?.isAnyLocalAddress != false && it.destination.prefixLength > 0 && it.matches(target)
                    } == true)
                    network.socketFactory.createSocket().apply {
                        connect(java.net.InetSocketAddress(target,port),4500)
                    }
                }, { warning ->
                    withContext(Dispatchers.Main) {
                        ensureActive()
                        val input = CompletableDeferred<String>()
                        androidCode = input
                        setup = true
                        pinNeeded = true
                        status = "Pairing"
                        busy = false
                        error = warning.orEmpty()
                        input.await()
                    }
                }, { level ->
                    viewModelScope.launch { if (owner.isActive) volume = level }
                })
            }
            busy = true
            error = ""
            status = "Connecting"
            try {
                val mapping = remote.connect()
                currentCoroutineContext().ensureActive()
                androidCode = null
                saved = tv
                store.remember(tv)
                platform = tv.platform
                address = tv.ip
                codes = mapping
                youtube = null
                keyboard = false
                standby = false
                setup = false
                pinNeeded = false
                busy = false
                online = true
                reconnect = true
                status = if (tv.platform == Platform.DLNA) "Playback only" else "Connected"
                other = remote
                coroutineScope {
                    queue = Channel(QUEUE)
                    launch {
                        for (action in queue) {
                            try { error = ""; action() } catch (e: TvException) {
                                if (e.kind == TvException.Kind.UNREACHABLE) throw e
                                error = e.message.orEmpty()
                            }
                        }
                    }
                    remote.monitor()
                }
            } catch (e: Exception) {
                currentCoroutineContext().ensureActive()
                busy = false
                online = false
                status = "Offline"
                if (tv.platform == Platform.ANDROID) {
                    androidCode = null
                    pinNeeded = false
                    volume = null
                }
                error = if (e is TvException && e.kind == TvException.Kind.REJECTED) e.message.orEmpty()
                    else "Can't reach ${tv.platform.title} at ${tv.ip}. Check Wi-Fi and enable local TV control."
                if (!reconnect || e !is TvException || e.kind != TvException.Kind.UNREACHABLE) return
            } finally {
                if (connecting === remote) connecting = null
                if (other === remote) other = null
                remote.close()
            }
            delay(8000)
        }
    }

    private suspend fun <T> optional(block: suspend () -> T): T? = try {
        block()
    } catch (e: TvException) {
        if (e.kind == TvException.Kind.AUTH || e.kind == TvException.Kind.UNREACHABLE) throw e
        null
    }

    private suspend fun active(tv: SavedTv): Unit = coroutineScope {
        val ip = tv.ip
        queue = Channel(QUEUE)
        launch {
            val methods = runCatching { api.appMethods(ip) }.getOrDefault(emptySet())
            ensureActive()
            keyboard = "setTextForm" in methods
            val uri = runCatching { api.youtube(ip, methods) }.getOrNull()
            ensureActive()
            youtube = uri
            if (tv.uuid == null) {
                val found = runCatching { lan.discover() }.getOrNull()?.find { it.ip == ip }
                ensureActive()
                if (found?.uuid != null) {
                    saved = tv.copy(uuid = found.uuid)
                    store.tv = saved
                }
            }
        }
        launch {
            for (action in queue) {
                try {
                    error = ""
                    action()
                } catch (e: TvException) {
                    if (e.kind == TvException.Kind.AUTH || e.kind == TvException.Kind.UNREACHABLE) throw e
                    error = e.message.orEmpty()
                }
            }
        }
        var count = 0
        while (isActive) {
            if (count++ % 4 == 0 || standby) {
                standby = try { api.powerStatus(ip) == "standby" } catch (e: TvException) {
                    if (e.kind == TvException.Kind.UNREACHABLE) throw e
                    false
                }
            }
            volume = if (standby) null else optional { api.volume(ip) }
            online = !standby
            if (standby && casting) stopCast(false)
            status = if (standby) "Standby" else "Connected"
            delay(1200)
        }
    }

    @OptIn(ExperimentalCoroutinesApi::class)
    fun press(key: TvKey, repeat: Boolean = false) {
        if (!online || (repeat && !queue.isEmpty)) return
        val ip = saved?.ip ?: return
        val code = codes[key.nameIn(codes)]
        queue.trySend {
            if (!sony) {
                if (code != null) other?.press(code)
                return@trySend
            }
            if (code != null) api.sendIrcc(ip, code)
            else if (key == TvKey.POWER_OFF) api.setPower(ip, false)
            if (key == TvKey.POWER_OFF) {
                standby = true
                online = false
                status = "Standby"
            }
        }
    }

    /** Channel controls this TV accepts. Sony lists its own; the other profiles are fixed. */
    val channels get() = (TvKey.digits + TvKey.CHANNEL_UP + TvKey.CHANNEL_DOWN).any { it.nameIn(codes) != null }
    val gridAvailable get() = YouTubeGrid.required.all { it.nameIn(codes) != null }

    suspend fun typeOnGrid(keys: List<TvKey>, slow: Boolean, progress: (Int) -> Unit): String? {
        val ip = saved?.ip ?: return "Reconnect first."
        val client = api
        val connection = session
        val mapping = codes
        val remote = other
        var count = 0
        try {
            for (key in keys) {
                currentCoroutineContext().ensureActive()
                if (!online || connection !== session || connection?.isActive != true) {
                    return "Connection changed. Clear the search and start again at A."
                }
                val code = mapping[key.nameIn(mapping)] ?: return "Missing remote key: $key"
                if (remote != null) remote.press(code) else client.sendIrcc(ip, code)
                if (key == TvKey.OK) progress(++count)
                delay(if (slow) 370L else if (remote != null) 280L else if (key == TvKey.OK) 260L else 160L)
            }
        } catch (e: TvException) {
            return "Stopped after $count characters. ${e.message} Clear the search and return to A."
        }
        return null
    }

    suspend fun typeText(text: String): String? {
        val ip = saved?.ip
        if (!online || !keyboard || ip == null) return "Reconnect to the TV first."
        return try {
            api.setText(ip, text)
            null
        } catch (e: TvException) {
            if (e.kind == TvException.Kind.UNREACHABLE || e.kind == TvException.Kind.AUTH) e.message
            else "TV rejected direct text. For YouTube, select A and use the YouTube grid."
        }
    }

    fun launchYoutube() {
        val uri = youtube ?: return
        val ip = saved?.ip ?: return
        queue.trySend {
            try { api.launchApp(ip, uri) } catch (e: TvException) {
                youtube = null
                throw e
            }
        }
    }

    fun wake() {
        val tv = saved ?: return
        if (!sony || net == null || !tv.wolEnabled || tv.mac == null || online) return
        viewModelScope.launch {
            error = try { lan.wake(tv.mac, tv.ip); "Wake request sent. Waiting for TV…" }
            catch (_: Exception) { "Could not send wake request." }
        }
    }
}
