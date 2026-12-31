package com.homeremote.bravia

import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import com.homeremote.bravia.tv.*
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import java.net.Socket
import java.security.*
import java.security.cert.X509Certificate
import javax.net.ssl.X509ExtendedKeyManager
import javax.security.auth.x500.X500Principal

/** The private key stays inside Android Keystore, including during TLS handshakes. */
internal fun androidIdentity(): X509ExtendedKeyManager {
    val alias = "shenron-atv-v2-tls"
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    if (!store.containsAlias(alias)) {
        val spec = KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY)
            .setKeySize(2048)
            .setCertificateSubject(X500Principal("CN=Shenron Remote"))
            // Conscrypt supplies the already hashed and padded TLS signature input.
            .setDigests(KeyProperties.DIGEST_NONE,"SHA-256","SHA-384","SHA-512")
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setSignaturePaddings(KeyProperties.SIGNATURE_PADDING_RSA_PKCS1,KeyProperties.SIGNATURE_PADDING_RSA_PSS)
            .build()
        KeyPairGenerator.getInstance("RSA","AndroidKeyStore").apply { initialize(spec) }.generateKeyPair()
    }
    val entry = store.getEntry(alias,null) as KeyStore.PrivateKeyEntry
    return object : X509ExtendedKeyManager() {
        override fun getPrivateKey(name: String?) = entry.privateKey.takeIf { name == alias }
        override fun getCertificateChain(name: String?) = arrayOf(entry.certificate as X509Certificate).takeIf { name == alias }
        override fun getClientAliases(type: String?, issuers: Array<out Principal>?) = arrayOf(alias).takeIf { type == "RSA" }
        override fun chooseClientAlias(types: Array<out String>?, issuers: Array<out Principal>?, socket: Socket?) = alias.takeIf { types?.contains("RSA") == true }
        override fun chooseEngineClientAlias(types: Array<out String>?, issuers: Array<out Principal>?, engine: javax.net.ssl.SSLEngine?) =
            chooseClientAlias(types, issuers, null)
        override fun getServerAliases(type: String?, issuers: Array<out Principal>?) = null
        override fun chooseServerAlias(type: String?, issuers: Array<out Principal>?, socket: Socket?) = null
    }
}

@Suppress("DEPRECATION")
internal suspend fun androidDisplays(nsd: NsdManager): List<DiscoveredTv> {
    val results = mutableListOf<DiscoveredTv>()
    val pending = Channel<NsdServiceInfo>(16)
    val listener = object : NsdManager.DiscoveryListener {
        override fun onServiceFound(info: NsdServiceInfo) { pending.trySend(info) }
        override fun onServiceLost(info: NsdServiceInfo) {}
        override fun onDiscoveryStarted(type: String) {}
        override fun onDiscoveryStopped(type: String) {}
        override fun onStartDiscoveryFailed(type: String, code: Int) { pending.close() }
        override fun onStopDiscoveryFailed(type: String, code: Int) {}
    }
    try {
        nsd.discoverServices("_androidtvremote2._tcp.", NsdManager.PROTOCOL_DNS_SD, listener)
        withTimeoutOrNull(3400) {
            for (info in pending) {
                val reply = CompletableDeferred<NsdServiceInfo?>()
                nsd.resolveService(info,object : NsdManager.ResolveListener {
                    override fun onResolveFailed(service: NsdServiceInfo, code: Int) { reply.complete(null) }
                    override fun onServiceResolved(service: NsdServiceInfo) { reply.complete(service) }
                })
                val device = withTimeoutOrNull(1100) { reply.await() } ?: continue
                val ip = device.host?.hostAddress ?: continue
                if (device.port == 6466 && LanGuard.isLocal(ip)) {
                    results.add(DiscoveredTv(ip,name = device.serviceName,isSony = false,platform = Platform.ANDROID))
                }
            }
        }
    } finally {
        pending.close()
        runCatching { nsd.stopServiceDiscovery(listener) }
    }
    return results.distinctBy { it.ip }
}
