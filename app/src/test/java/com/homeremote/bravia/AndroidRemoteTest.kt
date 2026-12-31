package com.homeremote.bravia

import com.homeremote.bravia.tv.*
import kotlinx.coroutines.*
import okhttp3.tls.HandshakeCertificates
import okhttp3.tls.HeldCertificate
import org.junit.Assert.*
import org.junit.Test
import java.net.*
import java.security.interfaces.RSAPublicKey
import javax.net.ssl.*

class AndroidRemoteTest {
    private val data = mutableMapOf<String,String?>()
    private val store = object : KeyValue {
        override fun get(key: String) = data[key]
        override fun put(key: String,value: String?) { data[key] = value }
    }
    private val phone = HeldCertificate.Builder().rsa2048().build()
    private val tv = HeldCertificate.Builder().rsa2048().build()
    private val keys = HandshakeCertificates.Builder().heldCertificate(phone).build()
    private val host = InetAddress.getByName("127.0.0.1")
    private fun listener(cert: HeldCertificate = tv): SSLServerSocket {
        val context = HandshakeCertificates.Builder().heldCertificate(cert).addTrustedCertificate(phone.certificate).build()
        return (context.sslContext().serverSocketFactory.createServerSocket(0,3,host) as SSLServerSocket).apply {
            needClientAuth = true
            soTimeout = 8000
        }
    }
    private fun SSLSocket.next(id: Int) = Wire.Fields(checkNotNull(Wire.read(inputStream).bytes[id]))
    private fun SSLSocket.emit(id: Int, vararg values: Pair<Int,Any>) =
        Wire.write(outputStream, Wire.msg(id to Wire.msg(*values)))

    @Test fun pairControlAndReconnect() = runBlocking {
        val proof = Wire.proof(phone.certificate.publicKey as RSAPublicKey,tv.certificate.publicKey as RSAPublicKey,"00ABCD")
        var attempts = 0
        var level: Volume? = null
        listener().use { server ->
            val responder = async(Dispatchers.IO) {
                (server.accept() as SSLSocket).use { s ->
                    for ((request,ack) in listOf(10 to 11,20 to 20,30 to 31,40 to 41)) {
                        val packet = Wire.read(s.inputStream)
                        assertEquals(200,packet[2])
                        val body = Wire.Fields(checkNotNull(packet.bytes[request]))
                        if (request == 40) assertArrayEquals(proof,body.bytes[1])
                        Wire.write(s.outputStream,Wire.msg(1 to 2,2 to 200,ack to Wire.msg()))
                    }
                }
                repeat(2) {
                    (server.accept() as SSLSocket).use { s ->
                        s.emit(1,1 to 99)
                        assertEquals(99,s.next(1)[1])
                        s.emit(2)
                        assertEquals(99,s.next(2)[1])
                        s.emit(8,1 to 127)
                        assertEquals(127,s.next(9)[1])
                        s.emit(50,6 to 100,7 to 24,8 to 1)
                        s.emit(40,1 to 1)
                        val button = s.next(10)
                        assertEquals(23,button[1])
                        assertEquals(3,button[2])
                    }
                }
            }
            repeat(2) {
                AndroidRemote(store,"tv",{keys.keyManager},{ Socket(host,server.localPort) }, {
                    attempts++
                    val byte = proof.first().toInt() and 255
                    val first = if (it == null) byte xor 1 else byte
                    "%02XABCD".format(first)
                },{ level = it }).use { client ->
                    val mapping = client.connect()
                    assertEquals(listOf("166","167","172","7","16"),listOf(TvKey.CHANNEL_UP,TvKey.CHANNEL_DOWN,
                        TvKey.GUIDE,TvKey.NUM_0,TvKey.NUM_9).map(mapping::get))
                    assertEquals(Volume(24,100,true),level)
                    client.press(mapping.getValue(TvKey.OK))
                }
            }
            responder.await()
            assertEquals(2,attempts)
        }
    }

    @Test fun refuseChangedIdentity() = runBlocking {
        data["android.remote.key.tv"] = "different"
        listener().use { server ->
            val responder = async(Dispatchers.IO) {
                (server.accept() as SSLSocket).use { runCatching { it.startHandshake() } }
            }
            AndroidRemote(store,"tv",{keys.keyManager},{ Socket(host,server.localPort) },{ error("Unexpected pairing") },{}).use { client ->
                val error = runCatching { client.connect() }.exceptionOrNull()
                assertEquals(TvException.Kind.REJECTED,(error as TvException).kind)
            }
            responder.await()
            Unit
        }
    }
}
