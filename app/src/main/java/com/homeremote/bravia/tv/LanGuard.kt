package com.homeremote.bravia.tv

/** The app may only ever talk to literal private IPv4 addresses. Names are refused, so DNS can't redirect us. */
object LanGuard {
    private val ipv4 = Regex("""(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})""")

    fun isLocal(host: String): Boolean {
        val (a, b, c, d) = ipv4.matchEntire(host)?.destructured?.toList()?.map(String::toInt) ?: return false
        if (listOf(a, b, c, d).any { it > 255 } || d == 0 || d == 255) return false
        return a == 10 || (a == 172 && b in 16..31) || (a == 192 && b == 168) || (a == 169 && b == 254)
    }
}
