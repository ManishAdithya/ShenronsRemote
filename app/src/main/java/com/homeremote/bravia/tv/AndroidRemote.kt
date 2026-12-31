package com.homeremote.bravia.tv

import com.google.protobuf.CodedInputStream
import com.google.protobuf.CodedOutputStream
import com.homeremote.bravia.tv.TvKey.*
import kotlinx.coroutines.*
import java.io.*
import java.net.Socket
import java.security.MessageDigest
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import java.security.interfaces.RSAPublicKey
import java.util.Base64
import javax.net.ssl.*

/** The subset of the Android TV Remote v2 protobuf messages used by this app. */
internal object Wire {
    fun msg(vararg fields: Pair<Int, Any>): ByteArray {
        val bytes = ByteArrayOutputStream()
        val out = CodedOutputStream.newInstance(bytes)
        for ((id, value) in fields) when (value) {
            is Int -> out.writeInt32(id, value)
            is String -> out.writeString(id, value)
            is ByteArray -> out.writeByteArray(id, value)
            else -> error("Invalid field")
        }
        out.flush()
        return bytes.toByteArray()
    }

    class Fields(data: ByteArray) {
        val numbers = mutableMapOf<Int,Int>()
        val bytes = mutableMapOf<Int,ByteArray>()
        init {
            val input = CodedInputStream.newInstance(data)
            while (!input.isAtEnd) {
                val tag = input.readTag()
                val id = tag ushr 3
                when (tag and 7) {
                    0 -> numbers[id] = input.readInt32()
                    2 -> bytes[id] = input.readByteArray()
                    else -> if (!input.skipField(tag)) break
                }
            }
        }
        operator fun get(id: Int) = numbers[id] ?: 0
    }

    fun read(input: InputStream): Fields {
        val first = input.read()
        if (first < 0) throw EOFException()
        val length = CodedInputStream.readRawVarint32(first,input)
        if (length !in 1..1048576) throw IOException("Bad frame")
        return Fields(ByteArray(length).also { DataInputStream(input).readFully(it) })
    }

    fun write(out: OutputStream, frame: ByteArray) = synchronized(out) {
        val writer = CodedOutputStream.newInstance(out)
        writer.writeByteArrayNoTag(frame)
        writer.flush()
        out.flush()
    }

    fun proof(client: RSAPublicKey, server: RSAPublicKey, code: String): ByteArray {
        require(Regex("[a-fA-F0-9]{6}").matches(code))
        val digest = MessageDigest.getInstance("SHA-256")
        for (key in listOf(client,server)) {
            for (value in listOf(key.modulus,key.publicExponent)) {
                val data = value.toByteArray()
                val offset = if (data.first() == 0.toByte()) 1 else 0
                digest.update(data,offset,data.size-offset)
            }
        }
        return digest.digest(code.drop(2).chunked(2).map { it.toInt(16).toByte() }.toByteArray())
    }
}

internal class AndroidRemote(
    private val storage: KeyValue, private val ip: String,
    private val client: () -> X509KeyManager,
    private val dial: (Int) -> Socket,
    private val prompt: suspend (String?) -> String,
    private val volume: (Volume) -> Unit
) : Closeable {
    private val pinKey = "android.remote.key.$ip"
    private val identity by lazy { client() }
    @Volatile private var raw: Socket? = null
    private lateinit var control: SSLSocket
    private var features = 0
    private fun reject(message: String): Nothing = throw TvException(TvException.Kind.REJECTED,message)
    private fun fingerprint(key: RSAPublicKey) = Base64.getEncoder().encodeToString(
        MessageDigest.getInstance("SHA-256").digest(key.encoded))

    // Only the explicit pairing session accepts a new RSA identity. The on-screen
    // code binds both peers' keys before anything is persisted or control opens.
    private fun tls(port: Int, expected: String?): SSLSocket {
        require(port == 6467 || expected != null)
        val trust = object : X509TrustManager {
            override fun getAcceptedIssuers() = emptyArray<X509Certificate>()
            override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) =
                throw CertificateException("Client trust not used")
            override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {
                val key = chain.firstOrNull()?.publicKey as? RSAPublicKey ?: throw CertificateException("RSA required")
                if (expected != null && fingerprint(key) != expected) throw CertificateException("TV identity changed")
            }
        }
        val context = SSLContext.getInstance("TLS")
        context.init(arrayOf(identity),arrayOf(trust),null)
        val socket = dial(port)
        raw = socket
        val channel = context.socketFactory.createSocket(socket,ip,port,true) as SSLSocket
        channel.soTimeout = 15000
        channel.startHandshake()
        return channel
    }

    private suspend fun pair(): String {
        val socket = tls(6467,null)
        val peer = socket.session.peerCertificates.first().publicKey as RSAPublicKey
        val local = socket.session.localCertificates.first().publicKey as RSAPublicKey
        fun step(id: Int, body: ByteArray, ack: Int) {
            Wire.write(socket.outputStream,Wire.msg(1 to 2, 2 to 200, id to body))
            val reply = Wire.read(socket.inputStream)
            if (reply[2] != 200 || ack !in reply.bytes) reject("Pairing refused. Use the new code on the TV.")
        }
        val hex = Wire.msg(1 to 3,2 to 6)
        step(10,Wire.msg(1 to "atvremote",2 to "Shenron Remote"),11)
        step(20,Wire.msg(1 to hex,3 to 1),20)
        step(30,Wire.msg(1 to hex,2 to 1),31)
        var error: String? = null
        while (true) {
            val code = withTimeoutOrNull(90000) { prompt(error) } ?: reject("Code expired. Connect again.")
            val proof = Wire.proof(local,peer,code)
            if (proof[0] != code.take(2).toInt(16).toByte()) {
                error = "Code doesn’t match. Check all six characters."
                continue
            }
            step(40,Wire.msg(1 to proof),41)
            break
        }
        socket.close()
        return fingerprint(peer).also { storage.put(pinKey,it) }
    }

    suspend fun connect(): Map<TvKey,String> = withContext(Dispatchers.IO) {
        try {
            val pin = storage.get(pinKey) ?: pair()
            control = tls(6466,pin)
            while (!receive()) ensureActive()
            control.soTimeout = 30000
            if (features and 2 == 0) reject("TV did not enable remote keys.")
            val keys = mutableMapOf(UP to "19",DOWN to "20",LEFT to "21",RIGHT to "22",OK to "23",
                HOME to "3",BACK to "4",PLAY to "126",PAUSE to "127",PREVIOUS to "88",NEXT to "87",INPUT to "178",
                CHANNEL_UP to "166",CHANNEL_DOWN to "167",GUIDE to "172")
            TvKey.digits.forEachIndexed { n, key -> keys[key] = "${7 + n}" }
            if (features and 64 != 0) keys.putAll(mapOf(VOLUME_UP to "24",VOLUME_DOWN to "25", MUTE to "164"))
            if (features and 32 != 0) keys[POWER_OFF] = "223"
            keys
        } catch (e: SSLException) {
            reject("TV authentication failed. Select Android TV and use Pair again to verify its identity.")
        } catch (e: IOException) {
            throw TvException(TvException.Kind.UNREACHABLE,"Check Android TV Remote Service and Wi-Fi.",e)
        }
    }

    private fun send(id: Int, body: ByteArray) = Wire.write(control.outputStream,Wire.msg(id to body))

    private fun receive(): Boolean {
        var ready = false
        for ((id,data) in Wire.read(control.inputStream).bytes) {
            val f = Wire.Fields(data)
            when (id) {
                1 -> {
                    features = f[1] and (1 or 2 or 32 or 64)
                    val info = Wire.msg(3 to 1,4 to "1",5 to "com.homeremote.bravia",6 to "2.1")
                    send(1,Wire.msg(1 to features,2 to info))
                }
                2 -> send(2,Wire.msg(1 to features))
                8 -> send(9,Wire.msg(1 to f[1]))
                40 -> ready = true
                50 -> if (f[6] > 0) volume(Volume(f[7],f[6],f[8] != 0))
            }
        }
        return ready
    }

    private suspend fun io(block: () -> Unit) = withContext(Dispatchers.IO) {
        try { block() } catch (e: IOException) {
            throw TvException(TvException.Kind.UNREACHABLE,"Android TV disconnected.",e)
        }
    }
    suspend fun press(code: String) = io { send(10,Wire.msg(1 to code.toInt(),2 to 3)) }
    suspend fun monitor() = io { while (!checkNotNull(raw).isClosed) receive() }
    override fun close() { runCatching { raw?.close() } }
}
