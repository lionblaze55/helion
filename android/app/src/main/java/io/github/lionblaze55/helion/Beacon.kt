package io.github.lionblaze55.helion

import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface

/** How phones on the same Wi-Fi find each other: the host shouts once a second, others listen. */
class Beacon {
    @Volatile private var shouting: DatagramSocket? = null
    @Volatile private var listening: DatagramSocket? = null
    @Volatile var message = ""

    fun shout(port: Int) {
        quiet(); val s = DatagramSocket().apply { broadcast = true }; shouting = s
        run("lan-shout") {
            while (shouting === s) {
                val b = message.toByteArray()
                for (a in broadcasts()) try { s.send(DatagramPacket(b, b.size, a, port)) } catch (_: Exception) {}
                Thread.sleep(1000)
            }
        }
    }
    fun quiet() { val s = shouting; shouting = null; s?.close() }

    fun listen(port: Int, heard: (ip: String, text: String) -> Unit) {
        deaf(); val s = DatagramSocket(null).apply { reuseAddress = true; broadcast = true; bind(InetSocketAddress(port)) }; listening = s
        run("lan-listen") {
            val buf = ByteArray(1024)
            while (listening === s) try {
                val p = DatagramPacket(buf, buf.size); s.receive(p)
                val t = String(p.data, 0, p.length); if (t.startsWith(TAG)) heard(p.address.hostAddress ?: continue, t.substring(TAG.length))
            } catch (_: Exception) { if (listening !== s) break }
        }
    }
    fun deaf() { val s = listening; listening = null; s?.close() }

    private fun run(name: String, body: () -> Unit) = Thread({ try { body() } catch (_: Exception) {} }, name).apply { isDaemon = true; start() }

    companion object {
        const val TAG = "HELION1 "
        private fun nets() = try { NetworkInterface.getNetworkInterfaces().toList().filter { it.isUp && !it.isLoopback } } catch (_: Exception) { emptyList() }
        private fun broadcasts(): List<InetAddress> = nets().flatMap { n -> n.interfaceAddresses.mapNotNull { it.broadcast } }.ifEmpty { listOf(InetAddress.getByName("255.255.255.255")) }
        /** This phone's address on the Wi-Fi or its own hotspot, never the mobile network's. */
        fun address(): String? = nets().filter { n -> LOCAL.any { n.name.startsWith(it) } }.sortedBy { n -> LOCAL.indexOfFirst { n.name.startsWith(it) } }
            .flatMap { it.inetAddresses.toList() }.firstOrNull { it is java.net.Inet4Address && it.isSiteLocalAddress }?.hostAddress
        private val LOCAL = listOf("wlan", "ap", "swlan", "eth", "softap", "rndis")
    }
}
