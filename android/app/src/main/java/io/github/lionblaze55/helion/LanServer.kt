package io.github.lionblaze55.helion

import java.io.BufferedInputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.security.MessageDigest
import java.util.Base64
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.atomic.AtomicInteger

/**
 * The little server behind "Host on this phone".
 *
 *  GET /      the game page, so anyone on the Wi-Fi can play in a browser
 *  GET /play  a WebSocket; every text message is handed to the game's JavaScript
 *
 * It only carries messages. The match itself runs in the page. Plain JVM code with no
 * Android in it, so it can be tested on a computer (see LanServerTest).
 */
class LanServer(
    private val page: () -> ByteArray,
    private val on: (what: String, id: String, data: String) -> Unit,
) {
    private inner class Client(val id: String, val sock: Socket) {
        val out = LinkedBlockingQueue<ByteArray>(4000)
        fun close() { try { sock.close() } catch (_: Exception) {} ; out.offer(END) }
    }

    private val clients = ConcurrentHashMap<String, Client>()
    private val nextId = AtomicInteger(1)
    @Volatile private var server: ServerSocket? = null
    val running get() = server != null

    fun start(port: Int) {
        stop()
        val s = ServerSocket(); s.reuseAddress = true; s.bind(InetSocketAddress(port)); server = s
        thread("lan-accept") {
            while (server === s) {
                val c = try { s.accept() } catch (_: Exception) { break }
                if (clients.size >= MAX_CLIENTS) { c.close(); continue }
                thread("lan-client") { try { serve(c) } catch (_: Exception) {} finally { try { c.close() } catch (_: Exception) {} } }
            }
        }
    }

    fun stop() { val s = server; server = null; try { s?.close() } catch (_: Exception) {} ; clients.values.forEach { it.close() }; clients.clear() }

    fun send(id: String, text: String) {
        val c = clients[id] ?: return
        // A client this far behind is gone; dropping it lets the game put a bot in its seat.
        if (!c.out.offer(frame(1, text.toByteArray()))) c.close()
    }

    fun kick(id: String) { clients[id]?.close() }

    private fun serve(sock: Socket) {
        sock.tcpNoDelay = true; sock.soTimeout = 15_000
        val inp = BufferedInputStream(sock.getInputStream()); val out = sock.getOutputStream()
        val head = readHead(inp) ?: return
        val path = head.first().split(' ').getOrElse(1) { "/" }.substringBefore('?')
        val fields = head.drop(1).associate { it.substringBefore(':').trim().lowercase() to it.substringAfter(':').trim() }
        val key = fields["sec-websocket-key"]
        when {
            path == "/play" && key != null -> play(sock, inp, out, key)
            path == "/" || path == "/index.html" -> reply(out, "200 OK", "text/html; charset=utf-8", page())
            else -> reply(out, "404 Not Found", "text/plain", "Not found".toByteArray())
        }
    }

    private fun play(sock: Socket, inp: InputStream, out: OutputStream, key: String) {
        val hash = MessageDigest.getInstance("SHA-1").digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").toByteArray())
        out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + Base64.getEncoder().encodeToString(hash) + "\r\n\r\n").toByteArray()); out.flush()
        val c = Client("c" + nextId.getAndIncrement(), sock); clients[c.id] = c
        thread("lan-write") {
            try { while (true) { val b = c.out.take(); if (b === END) break; out.write(b); if (c.out.isEmpty()) out.flush() } } catch (_: Exception) {} finally { c.close() }
        }
        on("join", c.id, "")
        try {
            val msg = java.io.ByteArrayOutputStream()
            while (true) {
                val b0 = inp.read(); val b1 = inp.read(); if (b0 < 0 || b1 < 0) break
                var len = (b1 and 0x7f).toLong()
                if (len == 126L) len = number(inp, 2) else if (len == 127L) len = number(inp, 8)
                if (len < 0 || len > MAX_MESSAGE || b1 and 0x80 == 0) break          // clients must mask what they send
                val mask = bytes(inp, 4); val body = bytes(inp, len.toInt())
                for (i in body.indices) body[i] = (body[i].toInt() xor mask[i and 3].toInt()).toByte()
                when (b0 and 0x0f) {
                    0, 1, 2 -> { msg.write(body); if (msg.size() > MAX_MESSAGE) break; if (b0 and 0x80 != 0) { on("msg", c.id, msg.toString("UTF-8")); msg.reset() } }
                    8 -> break
                    9 -> c.out.offer(frame(10, body))
                }
            }
        } catch (_: Exception) {} finally { if (clients.remove(c.id) != null) on("leave", c.id, ""); c.close() }
    }

    private fun readHead(inp: InputStream): List<String>? {
        val sb = StringBuilder()
        while (!sb.endsWith("\r\n\r\n")) { val b = inp.read(); if (b < 0 || sb.length > 16_000) return null; sb.append(b.toChar()) }
        return sb.trim().split("\r\n")
    }
    private fun reply(out: OutputStream, status: String, type: String, body: ByteArray) {
        out.write("HTTP/1.1 $status\r\nContent-Type: $type\r\nContent-Length: ${body.size}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n".toByteArray()); out.write(body); out.flush()
    }
    private fun number(inp: InputStream, n: Int): Long { var v = 0L; repeat(n) { val b = inp.read(); if (b < 0) throw java.io.EOFException(); v = (v shl 8) or b.toLong() }; return v }
    private fun bytes(inp: InputStream, n: Int): ByteArray { val b = ByteArray(n); var i = 0; while (i < n) { val k = inp.read(b, i, n - i); if (k < 0) throw java.io.EOFException(); i += k }; return b }
    private fun thread(name: String, run: () -> Unit) = Thread(run, name).apply { isDaemon = true; start() }

    companion object {
        private val END = ByteArray(0)
        private const val MAX_CLIENTS = 8
        private const val MAX_MESSAGE = 200_000
        fun frame(op: Int, body: ByteArray): ByteArray {
            val n = body.size
            val head = when {
                n < 126 -> byteArrayOf((0x80 or op).toByte(), n.toByte())
                n < 65536 -> byteArrayOf((0x80 or op).toByte(), 126, (n shr 8).toByte(), n.toByte())
                else -> byteArrayOf((0x80 or op).toByte(), 127, 0, 0, 0, 0, (n shr 24).toByte(), (n shr 16).toByte(), (n shr 8).toByte(), n.toByte())
            }
            return head + body
        }
    }
}
