package com.homeremote.bravia

import com.homeremote.bravia.tv.*
import kotlinx.coroutines.runBlocking
import okhttp3.Credentials
import okhttp3.mockwebserver.*
import org.json.*
import org.junit.Assert.*
import org.junit.*
import java.util.UUID

class SonyTest {
    private val server = MockWebServer()
    private val ip = "127.0.0.1"
    private val data = mutableMapOf<String,String?>()
    private val kv = object : KeyValue {
        override fun get(key: String) = data[key]
        override fun put(key: String, value: String?) { data[key] = value }
    }
    private val store = Store(kv)
    private fun client() = SonyClient(Store(kv).cookies, port = server.port, allowed = { it == ip })
    private fun reply(body: String = "{}", code: Int = 200) {
        server.enqueue(MockResponse().setResponseCode(code).setBody(body))
    }
    @After fun close() = server.shutdown()

    @Test fun registrationAndEveryButton() = runBlocking {
        val api = client()
        val id = store.clientId
        val pin = kotlin.random.Random.nextInt(1000,10000).toString()
        reply(code = 401)
        reply(code = 401)
        server.enqueue(MockResponse().addHeader("Set-Cookie","auth=local; Path=/; HttpOnly").setBody("{}"))
        assertEquals(SonyClient.Registration.PIN_REQUIRED, api.register(ip,id,null,false))
        assertEquals(SonyClient.Registration.PIN_REQUIRED, api.register(ip,id,"wrong",false))
        assertEquals(SonyClient.Registration.OK, api.register(ip,id,pin,false))
        val first = server.takeRequest()
        assertEquals("/sony/accessControl",first.path)
        assertNull(first.getHeader("Authorization"))
        server.takeRequest()
        val last = server.takeRequest()
        assertEquals(Credentials.basic("",pin), last.getHeader("Authorization"))
        assertEquals(first.body.readUtf8(),last.body.readUtf8())
        assertEquals(id, Store(kv).clientId)
        val restored = client()
        val list = JSONArray()
        val expected = TvKey.entries.associateWith { key ->
            when (key) {
                TvKey.VOLUME_UP -> "AAAAAQAAAAEAAAASAw=="
                TvKey.VOLUME_DOWN -> "AAAAAQAAAAEAAAATAw=="
                else -> java.util.Base64.getEncoder().encodeToString(UUID.randomUUID().toString().toByteArray())
            }
        }
        expected.forEach { (key,code) -> list.put(JSONObject().put("name",key.names.first()).put("value",code)) }
        reply("""{"result":[{},$list]}""")
        val codes = restored.remoteCodes(ip)
        val req = server.takeRequest()
        assertNull(req.getHeader("Cookie"))
        assertEquals(54,JSONObject(req.body.readUtf8()).getInt("id"))
        expected.forEach { (key,code) ->
            reply()
            restored.sendIrcc(ip, codes[key.nameIn(codes)]!!)
            val sent = server.takeRequest()
            assertEquals("/sony/IRCC",sent.path)
            assertEquals("auth=local",sent.getHeader("Cookie"))
            assertEquals("text/xml; charset=UTF-8",sent.getHeader("Content-Type"))
            assertEquals("\"urn:schemas-sony-com:service:IRCC:1#X_SendIRCC\"",sent.getHeader("SOAPACTION"))
            assertTrue(sent.body.readUtf8().contains("<IRCCCode>$code</IRCCCode>"))
        }
    }

    @Test fun volumeAndAppDetection() = runBlocking {
        val api = client()
        reply("""{"result":[[{"target":"speaker","volume":19,"mute":true}]]}""")
        assertEquals(Volume(19,100,true),api.volume(ip))
        reply("""{"result":[]}""")
        assertNull(api.youtube(ip,api.appMethods(ip)))
        reply("""{"results":[["setActiveApp",[],[],"1.0"]]}""")
        reply("""{"result":[[{"title":"YouTube","uri":"tv:abc"}]]}""")
        assertEquals("tv:abc",api.youtube(ip,api.appMethods(ip)))
        reply("""{"result":[]}""")
        api.launchApp(ip,"tv:abc")
        repeat(4) { server.takeRequest() }
        assertTrue(server.takeRequest().body.readUtf8().contains("tv:abc"))
    }

    @Test fun phoneKeyboard() = runBlocking {
        val api = client()
        reply("""{"results":[["setTextForm",["object"],[],"1.1"]]}""")
        assertFalse("setTextForm" in api.appMethods(ip))
        reply("""{"results":[["setTextForm",["string"],["int"],"1.0"]]}""")
        assertTrue("setTextForm" in api.appMethods(ip))
        repeat(2) { server.takeRequest() }
        val query = "தமிழ் \"music\" & Hindi 🎵"
        reply("""{"result":[0]}""")
        api.setText(ip, query)
        val req = server.takeRequest()
        assertEquals("/sony/appControl",req.path)
        val body = JSONObject(req.body.readUtf8())
        assertEquals("setTextForm",body.getString("method"))
        assertEquals(query,body.getJSONArray("params").getString(0))
        assertEquals("1.0",body.getString("version"))
        reply("""{"error":[7,"no active form"]}""")
        assertTrue(runCatching { api.setText(ip,query) }.exceptionOrNull() is TvException)
    }

    @Test fun errorsAndRedirects() = runBlocking {
        val api = client()
        reply(code = 403)
        reply("""{"error":[12,"unsupported"]}""")
        reply("not json")
        server.enqueue(MockResponse().setResponseCode(302).addHeader("Location","http://example.org/"))
        server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START))
        for (kind in listOf("AUTH","UNSUPPORTED","UNSUPPORTED","REJECTED","UNREACHABLE")) {
            val e = runCatching { api.volume(ip) }.exceptionOrNull()
            assertEquals(kind,(e as TvException).kind.name)
        }
        assertNull(api.get(ip,"http://other.local/tv"))
    }

    @Test fun limitsDiscoveryAndWake() {
        listOf("8.8.8.8","127.0.0.1","192.168.1.256","foo","172.32.1.1","192.168.1.1:80").forEach {
            assertFalse(LanGuard.isLocal(it))
        }
        assertTrue(LanGuard.isLocal("192.168.1.5"))
        val tv = Ssdp.merge(null,"192.168.1.5","HTTP/1.1 200 OK\r\nST: ${Ssdp.IRCC}\r\nUSN: uuid:abc::service")
        assertTrue(tv.isSony)
        assertEquals("abc",tv.uuid)
        assertEquals(102,Ssdp.magicPacket("00:11:22:33:44:55").size)
    }
}
