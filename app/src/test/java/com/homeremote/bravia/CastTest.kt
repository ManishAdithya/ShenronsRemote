package com.homeremote.bravia

import com.homeremote.bravia.tv.*
import kotlinx.coroutines.runBlocking
import okhttp3.*
import okhttp3.mockwebserver.*
import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress

class CastTest {
    private val ip = "127.0.0.1"
    private val address = InetAddress.getByName(ip)
    private val http = OkHttpClient.Builder().proxy(java.net.Proxy.NO_PROXY).build()
    private fun share() = MediaShare(address, ip, "video/mp4", 10) { "0123456789".byteInputStream() }

    @Test fun boundedShare() {
        val item = share()
        fun fetch(range: String? = null, head: Boolean = false, url: String = item.url): Response {
            val req = Request.Builder().url(url)
            if (range != null) req.header("Range", "bytes=$range")
            if (head) req.head()
            return http.newCall(req.build()).execute()
        }
        item.use {
            fetch(head = true).use { assertEquals("10",it.header("Content-Length")) }
            assertFalse(item.requested)
            fetch(url = item.url + "other").use { assertEquals(404,it.code) }
            fetch("10-").use { assertEquals(416,it.code) }
            fetch("2-5").use {
                assertEquals(206,it.code)
                assertEquals("bytes 2-5/10",it.header("Content-Range"))
                assertEquals("2345",it.body!!.string())
            }
            fetch("-3").use { assertEquals("789",it.body!!.string()) }
            fetch("7-").use { assertEquals("789",it.body!!.string()) }
            fetch().use { assertEquals("0123456789",it.body!!.string()) }
            assertTrue(item.requested)
        }
        assertTrue(runCatching { fetch().close() }.isFailure)
    }

    @Test fun rendererAndPairedFallback() = runBlocking {
        val kv = object : KeyValue {
            val data = mutableMapOf<String,String?>()
            override fun get(key: String) = data[key]
            override fun put(key: String, value: String?) { data[key] = value }
        }
        MockWebServer().use { server ->
            val api = SonyClient(Store(kv).cookies, port = server.port, rendererPort = server.port, allowed = { it == ip })
            server.enqueue(MockResponse().addHeader("Set-Cookie","auth=secret; Path=/").setBody("{}"))
            api.register(ip,"phone",sendSession = false)
            server.takeRequest()
            val xml = "<service><serviceType>urn:schemas-upnp-org:service:AVTransport:1</serviceType><controlURL>/upnp/control/AVTransport</controlURL></service>"
            share().use { item ->
                server.enqueue(MockResponse().setBody(xml))
                repeat(3) { server.enqueue(MockResponse().setBody("<ok/>")) }
                assertTrue(api.cast(ip,item))
                api.stopRenderer(ip)
                assertNull(server.takeRequest().getHeader("Cookie"))
                for (action in listOf("SetAVTransportURI","Play","Stop")) {
                    val req = server.takeRequest()
                    assertNull(req.getHeader("Cookie"))
                    assertEquals("/upnp/control/AVTransport",req.path)
                    assertTrue(req.getHeader("SOAPACTION")!!.contains("#$action"))
                    if (action == "SetAVTransportURI") assertTrue(req.body.readUtf8().contains(item.url))
                }
                server.enqueue(MockResponse().setBody(xml))
                server.enqueue(MockResponse().setResponseCode(403))
                server.enqueue(MockResponse().setBody("""{"result":[]}"""))
                assertFalse(api.cast(ip,item))
                repeat(2) { server.takeRequest() }
                val fallback = server.takeRequest()
                assertEquals("/sony/avContent",fallback.path)
                assertEquals("auth=secret",fallback.getHeader("Cookie"))
                assertTrue(fallback.body.readUtf8().contains("setPlayContent"))
            }
        }
    }
}
