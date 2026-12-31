package com.homeremote.bravia

import com.homeremote.bravia.tv.*
import kotlinx.coroutines.*
import okhttp3.*
import okhttp3.mockwebserver.*
import org.json.JSONObject
import org.junit.*
import org.junit.Assert.*
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

class NetworkRemoteTest {
    private val ip = "127.0.0.1"
    private val server = MockWebServer()
    private val data = mutableMapOf<String,String?>()
    private val kv = object : KeyValue {
        override fun get(key: String) = data[key]
        override fun put(key: String,value: String?) { data[key] = value }
    }
    private val store = Store(kv)
    private val received = LinkedBlockingQueue<String>()
    private fun remote(platform: Platform): NetworkRemote {
        val url = server.url("/dmr.xml").newBuilder().host(ip).build()
        store.cookies.saveFromResponse(url,listOf(Cookie.Builder().name("auth").value("sony").hostOnlyDomain(ip).build()))
        val client = SonyClient(store.cookies, allowed = { it == ip })
        return NetworkRemote(client,SavedTv(ip,platform = platform,location = url.toString()),kv,server.port)
    }
    @After fun stop() { server.shutdown() }
    private fun socket(hello: String? = null) = server.enqueue(MockResponse().withWebSocketUpgrade(object: WebSocketListener(){
        override fun onOpen(webSocket: WebSocket, response: Response) { hello?.let { webSocket.send(it) } }
        override fun onMessage(webSocket: WebSocket,text: String) {
            received.add(text)
            if (text.contains("register")) webSocket.send("""{"type":"registered","payload":{"client-key":"paired"}}""")
            if (text.contains("getPointerInputSocket")) webSocket.send("""{"type":"response","payload":{"socketPath":"ws://$ip:${server.port}/buttons"}}""")
        }
    }))
    @Test fun samsungApproval() = runBlocking {
        socket("""{"event":"ms.channel.connect"}""")
        remote(Platform.SAMSUNG).use {
            val keys = it.connect()
            for ((name,code) in listOf("Confirm" to "ENTER","ChannelUp" to "CHUP","Num0" to "0","Num9" to "9")) {
                it.press(keys.getValue(name))
                assertTrue(received.poll(3,TimeUnit.SECONDS).contains("\"KEY_$code\""))
            }
            assertNull(server.takeRequest().getHeader("Cookie"))
        }
    }
    @Test fun denied() = runBlocking {
        socket("""{"event":"ms.channel.unauthorized"}""")
        remote(Platform.SAMSUNG).use { assertTrue(runCatching { it.connect() }.exceptionOrNull() is TvException) }
    }
    @Test fun webos() = runBlocking {
        socket()
        socket()
        remote(Platform.LG).use {
            val keys = it.connect()
            assertEquals(listOf("CHANNELDOWN","PROGRAM","0","9"),listOf("ChannelDown","EPG","Num0","Num9").map(keys::get))
            it.press(keys.getValue("VolumeUp"))
            assertEquals("paired",data["webos:$ip"])
            repeat(2) { assertNull(server.takeRequest().getHeader("Cookie")); received.poll(3,TimeUnit.SECONDS) }
            assertEquals("type:button\nname:VOLUMEUP\n\n",received.poll(3,TimeUnit.SECONDS))
        }
    }
    @Test fun philips() = runBlocking {
        server.enqueue(MockResponse().setBody("""{"model":"test"}"""))
        server.enqueue(MockResponse())
        remote(Platform.PHILIPS).use {
            val keys = it.connect()
            assertEquals(listOf("ChannelStepUp","Digit0","Digit9",null),listOf("ChannelUp","Num0","Num9","EPG").map(keys::get))
            it.press(keys.getValue("Up"))
            assertEquals("/1/system",server.takeRequest().path)
            val key = server.takeRequest()
            assertNull(key.getHeader("Cookie"))
            assertEquals("CursorUp",JSONObject(key.body.readUtf8()).getString("key"))
        }
    }
    @Test fun renderer() = runBlocking {
        fun xml(path: String) = MockResponse().setBody("<service><serviceType>urn:schemas-upnp-org:service:AVTransport:1</serviceType><controlURL>$path</controlURL></service>")
        server.enqueue(xml("http://other.invalid/ctrl"))
        server.enqueue(xml("/ctrl"))
        server.enqueue(MockResponse())
        remote(Platform.DLNA).use {
            assertTrue(runCatching { it.connect() }.isFailure)
            val keys = it.connect()
            assertFalse("Home" in keys)
            it.press(keys.getValue("Play"))
            repeat(2) { server.takeRequest() }
            val req = server.takeRequest()
            assertNull(req.getHeader("Cookie"))
            assertEquals("/ctrl",req.path)
            assertTrue(req.body.readUtf8().contains("<u:Play"))
        }
    }
    @Test fun genericCasting() = runBlocking {
        val endpoint = "http://$ip:${server.port}/media"
        val client = SonyClient(store.cookies, allowed = { it == ip })
        repeat(3) { server.enqueue(MockResponse()) }
        MediaShare(java.net.InetAddress.getByName(ip),ip,"image/jpeg",1) { byteArrayOf(1).inputStream() }.use { file ->
            assertTrue(runCatching { client.cast(ip,file,"http://other.invalid/") }.isFailure)
            assertTrue(client.cast(ip,file,endpoint))
            client.stopRenderer(ip,endpoint)
            for (action in listOf("SetAVTransportURI","Play","Stop")) {
                val req = server.takeRequest()
                assertEquals("/media",req.path)
                assertTrue(req.getHeader("SOAPACTION")!!.contains(action))
                assertNull(req.getHeader("Cookie"))
            }
        }
    }

    @Test fun migration() {
        data["tv"] = """{"ip":"192.168.1.5","name":"BRAVIA"}"""
        assertEquals(Platform.SONY,store.tv?.platform)
        store.remember(SavedTv("192.168.1.7",platform = Platform.LG))
        assertEquals(listOf(Platform.LG,Platform.SONY),Store(kv).history.map { it.platform })
        assertEquals(Platform.LG,Ssdp.merge(null,ip,"200 OK\r\nST: ${Ssdp.LG}").platform)
    }
}
