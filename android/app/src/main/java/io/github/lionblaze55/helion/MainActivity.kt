package io.github.lionblaze55.helion

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import java.util.concurrent.Executors

/** Shows the game (assets/index.html) full screen and lends it what a web page in an app cannot do: host over LAN, files, updates. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private val beacon = Beacon()
    private val server by lazy { LanServer({ assets.open("index.html").use { it.readBytes() } }) { what, id, data -> tell(what, id, data) } }
    private var lock: WifiManager.MulticastLock? = null
    private var awake: WifiManager.WifiLock? = null
    private val store by lazy { getSharedPreferences("helion", Context.MODE_PRIVATE) }
    private var topRate = 60f
    private val worker = Executors.newSingleThreadExecutor()          // updates and files, one at a time
    @Volatile private var release: AppUpdater.Release? = null         // what the last check found; the page cannot choose what gets installed
    private var outgoing = ""                                         // text waiting for the player to pick where to save it
    private var hostName = ""; private var players = 1

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        if (Build.VERSION.SDK_INT >= 28) window.attributes = window.attributes.apply { layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES }
        // Ask for the screen's fastest mode at the current resolution.
        @Suppress("DEPRECATION") val d = windowManager.defaultDisplay
        d.supportedModes.filter { it.physicalWidth == d.mode.physicalWidth && it.physicalHeight == d.mode.physicalHeight }.maxByOrNull { it.refreshRate }?.let { m ->
            topRate = m.refreshRate; window.attributes = window.attributes.apply { preferredDisplayModeId = m.modeId; preferredRefreshRate = m.refreshRate }
        }
        if (Build.VERSION.SDK_INT >= 35) window.isFrameRatePowerSavingsBalanced = false   // or Android may slow the screen down mid-match
        web = WebView(this).apply {
            setBackgroundColor(0xFF070D17.toInt()); overScrollMode = View.OVER_SCROLL_NEVER
            settings.javaScriptEnabled = true; settings.domStorageEnabled = true; settings.mediaPlaybackRequiresUserGesture = false; settings.textZoom = 100
            addJavascriptInterface(Bridge(), "Native")
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = true      // the game never leaves its page
                override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean { recreate(); return true }
            }
            if (Build.VERSION.SDK_INT >= 35) requestedFrameRate = topRate      // a plain number: Android holds games that name none at 60
            loadUrl("file:///android_asset/index.html")
        }
        setContentView(web); fullScreen()
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(0) { tell("back", "", "") }
    }

    /** Hand something to the page. Strings are quoted as JSON, so nothing in them can run as code. */
    private fun tell(what: String, id: String, data: String) = web.post { web.evaluateJavascript("window.HELION_native&&HELION_native(${JSONObject.quote(what)},${JSONObject.quote(id)},${JSONObject.quote(data)})", null) }

    private fun fullScreen() {
        if (Build.VERSION.SDK_INT >= 30) { window.setDecorFitsSystemWindows(false); window.insetsController?.run { hide(WindowInsets.Type.systemBars()); systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE } }
        else @Suppress("DEPRECATION") { window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION }
    }
    override fun onWindowFocusChanged(has: Boolean) { super.onWindowFocusChanged(has); if (has) fullScreen() }
    @Deprecated("Used below Android 13") override fun onBackPressed() { tell("back", "", "") }
    // Out of sight the page is stopped altogether, or it would use power all night. Not while in a room: a host
    // that glances at another app must keep the match running. The page leaves a forgotten room by itself.
    @Volatile private var inRoom = false; private var seen = false
    private fun rest() { if (!seen && !inRoom) { web.onPause(); web.pauseTimers() } }
    override fun onStart() { super.onStart(); seen = true; web.resumeTimers(); web.onResume() }
    override fun onStop() { super.onStop(); seen = false; web.postDelayed({ rest() }, 1500) }      // time to save and to put the sound to sleep
    override fun onPause() { super.onPause(); tell("pause", "", "") }
    override fun onResume() { super.onResume(); tell("resume", "", "") }
    override fun onDestroy() { stopLan(); beacon.deaf(); lock?.release(); lock = null; seen = true; web.resumeTimers(); web.destroy(); super.onDestroy() }

    private fun announce() { beacon.message = Beacon.TAG + JSONObject().put("name", hostName).put("players", players) }
    private fun stopLan() { server.stop(); beacon.quiet(); awake?.let { if (it.isHeld) it.release() }; awake = null }

    // ---- files: Android's own picker, so no storage permission is needed ----
    @Deprecated("The replacement needs AndroidX") override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        @Suppress("DEPRECATION") super.onActivityResult(code, result, data)
        val uri = data?.data
        if (code == SAVE) { val text = outgoing; outgoing = ""; if (result != RESULT_OK || uri == null) tell("saved", "", "no") else worker.execute { tell("saved", "", if (write(uri, text)) "ok" else "failed") } }
        if (code == OPEN && result == RESULT_OK && uri != null) worker.execute { tell("file", "", read(uri)) }
    }
    private fun write(uri: Uri, text: String) = runCatching { contentResolver.openOutputStream(uri, "wt")!!.use { it.write(text.toByteArray()) } }.isSuccess
    /** A file's text, or as much of it as shows that it is far too big to be ours. */
    private fun read(uri: Uri): String = runCatching {
        contentResolver.openInputStream(uri)!!.use { s -> val out = java.io.ByteArrayOutputStream(); val b = ByteArray(64 * 1024); while (out.size() < 4_100_000) { val n = s.read(b); if (n < 0) break; out.write(b, 0, n) }; out.toString("UTF-8") }
    }.getOrDefault("")

    // ---- updates: Android's installer answers here ----
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent); if (intent.action != AppUpdater.INSTALL_ACTION) return
        when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> { @Suppress("DEPRECATION") val ask = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT); if (ask != null) { tell("upd", "installing", ""); runCatching { startActivity(ask) }.onFailure { updateFailed("Android would not open its installer.") } } }
            PackageInstaller.STATUS_SUCCESS -> {}
            PackageInstaller.STATUS_FAILURE_ABORTED -> updateFailed("The update was not installed.")
            else -> updateFailed(intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)?.let { "Android could not install it: $it" } ?: "Android could not install the update.")
        }
    }
    private fun updateFailed(why: String) = tell("upd", "error", JSONObject().put("why", why).toString())

    private companion object { const val SAVE = 1; const val OPEN = 2 }

    /** What the page can call, as window.Native. */
    inner class Bridge {
        private val wifi get() = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        @JavascriptInterface fun lanStart(port: Int, name: String): String = try {
            val ip = Beacon.address() ?: throw Exception("Connect to Wi-Fi first, or turn on this phone's hotspot.")
            server.start(port); hostName = name; players = 1; announce(); beacon.shout(port + 1)
            @Suppress("DEPRECATION") val mode = if (Build.VERSION.SDK_INT >= 29) WifiManager.WIFI_MODE_FULL_LOW_LATENCY else WifiManager.WIFI_MODE_FULL_HIGH_PERF
            awake = wifi.createWifiLock(mode, "helion").apply { setReferenceCounted(false); acquire() }
            JSONObject().put("ok", true).put("ip", ip).toString()
        } catch (e: Exception) { stopLan(); JSONObject().put("ok", false).put("error", e.message ?: "Could not start a LAN game.").toString() }
        @JavascriptInterface fun lanStop() = stopLan()
        @JavascriptInterface fun lanSend(id: String, text: String) = server.send(id, text)
        @JavascriptInterface fun lanKick(id: String) = server.kick(id)
        @JavascriptInterface fun lanInfo(n: Int) { players = n; announce() }
        @JavascriptInterface fun scanStart(port: Int) {
            if (lock == null) lock = wifi.createMulticastLock("helion").apply { setReferenceCounted(false); acquire() }
            try { beacon.listen(port) { ip, t -> try { tell("found", "", JSONObject(t).put("ip", ip).toString()) } catch (_: Exception) {} } } catch (_: Exception) {}
        }
        @JavascriptInterface fun scanStop() { beacon.deaf(); lock?.release(); lock = null }
        @JavascriptInterface fun buzz(ms: Int) { @Suppress("DEPRECATION") (getSystemService(Context.VIBRATOR_SERVICE) as Vibrator).vibrate(VibrationEffect.createOneShot(ms.coerceIn(1, 200).toLong(), 90)) }
        /** Progress. commit() is on disk before it returns, so it survives the app being closed right after. */
        @JavascriptInterface fun save(text: String) { if (text.length < 8_000_000) store.edit().putString("save", text).commit() }
        @JavascriptInterface fun load(): String = store.getString("save", "") ?: ""
        /** The fastest this screen can refresh, which is what we asked for above. */
        @JavascriptInterface fun hz(): Float = topRate
        /** What the screen gives us right now. Less than hz() while Android saves power or holds the app back. */
        @JavascriptInterface fun rate(): Float { @Suppress("DEPRECATION") return windowManager.defaultDisplay.refreshRate }
        // Files and the clipboard. Answers come back as 'saved' and 'file'.
        @JavascriptInterface fun saveFile(name: String, text: String) = runOnUiThread { outgoing = text; pickWith(Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), SAVE) { tell("saved", "", "failed") } }
        @JavascriptInterface fun openFile() = runOnUiThread { pickWith(Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/json", "text/plain", "application/octet-stream")), OPEN) {} }
        private fun pickWith(i: Intent, code: Int, failed: () -> Unit) { @Suppress("DEPRECATION") runCatching { startActivityForResult(i.addCategory(Intent.CATEGORY_OPENABLE), code) }.onFailure { failed() } }
        @JavascriptInterface fun copy(text: String) = runOnUiThread { runCatching { (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("Helion", text)) } }
        @JavascriptInterface fun share(text: String) = runOnUiThread { runCatching { startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)) } }
        /** Ask GitHub for a newer release. manual comes back with the answer, so the page knows whether to mention that there is none. */
        @JavascriptInterface fun updateCheck(manual: Boolean) = worker.execute {
            runCatching { AppUpdater.latest()?.takeIf { AppUpdater.isNewer(it.version, AppUpdater.installedVersion(this@MainActivity)) } }
                .onSuccess { r -> release = r; if (r == null) tell("upd", "none", JSONObject().put("manual", manual).toString()) else tell("upd", "found", JSONObject().put("version", r.version).put("notes", r.notes).put("size", r.size).toString()) }
                .onFailure { tell("upd", "failed", JSONObject().put("manual", manual).toString()) }
        }
        /** Download the release that was found and hand it to Android. */
        @JavascriptInterface fun updateGet() { val r = release; if (r == null) { updateFailed("Check for updates again first."); return }; worker.execute { runCatching { AppUpdater.install(this@MainActivity, AppUpdater.download(this@MainActivity, r) { tell("upd", "progress", JSONObject().put("percent", it).toString()) }) }.onFailure { updateFailed("The download did not work. Try again later.") } } }
        @JavascriptInterface fun inRoom(on: Boolean) { this@MainActivity.inRoom = on; if (!on) runOnUiThread { rest() } }
        /** Keep the screen on, while a match runs. */
        @JavascriptInterface fun stayOn(on: Boolean) = runOnUiThread { if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
        @JavascriptInterface fun exit() = runOnUiThread { finish() }
    }
}
