package com.homeremote.bravia.tv

import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** Minimal string storage, so the logic can be tested without Android. */
interface KeyValue {
    fun get(key: String): String?
    fun put(key: String, value: String?)
}

class Store(private val kv: KeyValue) {
    /** Stable per-install ID; the TV recognises it on re-registration. */
    val clientId: String
        get() = kv.get("clientId") ?: "HomeRemote:${UUID.randomUUID()}".also { kv.put("clientId", it) }

    var tv: SavedTv?
        get() = kv.get("tv")?.let { runCatching { JSONObject(it) }.getOrNull() }?.let {
            SavedTv(it.getString("ip"), it.optString("name", "Sony TV"), it.text("uuid"), it.text("mac"), it.optBoolean("wol"),
                Platform.entries.find { p -> p.name == it.text("platform") } ?: Platform.SONY, it.text("location"))
        }
        set(v) = kv.put("tv", v?.let {
            JSONObject().put("ip", it.ip).put("name", it.name).put("uuid", it.uuid)
                .put("mac", it.mac).put("wol", it.wolEnabled).put("platform", it.platform.name).put("location", it.location).toString()
        })

    val history: List<SavedTv> get() {
        val list = JSONArray(kv.get("devices") ?: "[]")
        return (listOfNotNull(tv) + (0 until list.length()).map { i ->
            val o = list.getJSONObject(i)
            SavedTv(o.getString("ip"),o.getString("name"),o.text("uuid"),
                platform = Platform.valueOf(o.getString("platform")),location = o.text("location"))
        }).distinctBy { it.ip to it.platform }.take(10)
    }

    fun remember(device: SavedTv) {
        val old = history
        tv = device
        kv.put("devices", JSONArray(old.map {
            JSONObject().put("ip", it.ip).put("name", it.name).put("uuid", it.uuid)
                .put("platform", it.platform.name).put("location", it.location)
        }).toString())
    }

    val cookies = PersistentCookies(kv)
}

class PersistentCookies(private val kv: KeyValue, private val now: () -> Long = System::currentTimeMillis) : CookieJar {
    @Synchronized
    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        if (cookies.isEmpty()) return
        val names = cookies.map { it.name }.toSet()
        write(read().filter { it.name !in names && it.domain == url.host } + cookies.filterNot { it.secure })
    }

    @Synchronized
    override fun loadForRequest(url: HttpUrl): List<Cookie> = read()
        .filter { it.expiresAt > now() && it.domain == url.host }
        .filter { it.matches(url) }

    @Synchronized fun clear() = kv.put("cookies", null)
    @Synchronized fun expiresAt(): Long? = read().filter { it.expiresAt > now() }.minOfOrNull { it.expiresAt }

    private fun write(list: List<Cookie>) = kv.put("cookies", JSONArray(list.map {
        JSONObject().put("host", it.domain).put("n", it.name).put("v", it.value).put("p", it.path).put("e", it.expiresAt)
    }).toString())

    private fun read(): List<Cookie> = runCatching {
        val a = JSONArray(kv.get("cookies") ?: return emptyList())
        (0 until a.length()).map { a.getJSONObject(it) }
            .map { build(it.getString("n"), it.getString("v"), it.getString("p"), it.getLong("e"), it.getString("host")) }
    }.getOrDefault(emptyList())

    private fun build(name: String, value: String, path: String, expires: Long, host: String) =
        Cookie.Builder().name(name).value(value).path(path).expiresAt(expires).hostOnlyDomain(host).build()
}

internal fun JSONObject.text(key: String): String? = if (isNull(key)) null else optString(key).takeIf { it.isNotBlank() }
