package io.github.lionblaze55.helion

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class LanServerTest {
    @Test fun framesCarryTheirLength() {
        assertArrayEquals(byteArrayOf(0x81.toByte(), 2, 104, 105), LanServer.frame(1, "hi".toByteArray()))
        val long = LanServer.frame(1, ByteArray(70_000)); assertEquals(70_010, long.size); assertEquals(127, long[1].toInt())
    }

    /**
     * Does nothing unless HELION_LAN_SECONDS is set. Then it serves the game on 8787 like the app does, and a
     * second copy of the server on 8790 stands in for the app's Native bridge, so test/lan.py can host from a page.
     */
    @Test fun serveForBrowsers() {
        val secs = System.getenv("HELION_LAN_SECONDS")?.toLongOrNull() ?: return
        var bridge = ""; lateinit var game: LanServer
        val control = LanServer({ ByteArray(0) }) { what, id, data ->
            if (what == "join") bridge = id
            if (what == "msg") { val p = data.split("\u0001"); if (p[0] == "send") game.send(p[1], p[2]) else game.kick(p[1]) }
        }
        game = LanServer({ File("../../dist/index.html").readBytes() }) { what, id, data -> control.send(bridge, "$what\u0001$id\u0001$data") }
        game.start(8787); control.start(8790)
        Thread.sleep(secs * 1000); game.stop(); control.stop()
    }
}
