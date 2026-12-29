package io.github.lionblaze55.helion

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/**
 * Finds, downloads and installs new versions from GitHub releases. The same idea as the updater in
 * Crownfall and Aquilo, but handing the file to Android directly, so no extra libraries are needed.
 *
 * Releases are signed with the same key as the installed app, so they install over the top and keep
 * the save. Android checks that signature itself and refuses anything else.
 *
 * Everything here blocks, so call it off the main thread. MainActivity's bridge does.
 */
object AppUpdater {
    /** The GitHub repository releases come from. If you fork the game, point this at your fork. */
    const val REPO = "lionblaze55/helion"
    const val INSTALL_ACTION = "io.github.lionblaze55.helion.INSTALL"

    /** A release on GitHub. [url] is its APK. */
    data class Release(val version: String, val notes: String, val url: String, val size: Long)

    fun installedVersion(ctx: Context): String = runCatching { ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName }.getOrNull().orEmpty()

    /** True if [remote] is newer than [local], comparing number by number (3.10.0 is newer than 3.9.2). */
    fun isNewer(remote: String, local: String): Boolean {
        fun parts(v: String) = v.trim().removePrefix("v").split('.', '-').map { it.toIntOrNull() ?: 0 }
        val a = parts(remote); val b = parts(local)
        for (i in 0 until maxOf(a.size, b.size)) { val x = a.getOrElse(i) { 0 }; val y = b.getOrElse(i) { 0 }; if (x != y) return x > y }
        return false
    }

    /** The latest release, or null if there isn't one with an APK. Throws if GitHub can't be reached. */
    fun latest(): Release? {
        val conn = open("https://api.github.com/repos/$REPO/releases/latest")
        try {
            conn.setRequestProperty("Accept", "application/vnd.github+json")
            if (conn.responseCode == 404) return null                       // nothing released yet
            if (conn.responseCode !in 200..299) throw IOException("HTTP ${conn.responseCode}")
            return parse(conn.inputStream.bufferedReader().use { it.readText() })
        } finally { conn.disconnect() }
    }

    /** Reads GitHub's answer about a release. Only an APK from this repository's own releases will do. */
    fun parse(json: String): Release? {
        val r = JSONObject(json); val assets = r.optJSONArray("assets") ?: return null
        val apk = (0 until assets.length()).map { assets.getJSONObject(it) }.firstOrNull { it.optString("name").endsWith(".apk") && it.optString("browser_download_url").startsWith("https://github.com/$REPO/releases/download/") } ?: return null
        return Release(r.optString("tag_name").removePrefix("v"), cleanNotes(r.optString("body")), apk.getString("browser_download_url"), apk.optLong("size"))
    }

    /** Release notes as plain text, up to the install instructions (those are for people on the release page). */
    fun cleanNotes(markdown: String): String {
        val lines = mutableListOf<String>()
        for (raw in markdown.lines()) {
            if (raw.trimStart().startsWith("**Install")) break
            val continues = raw.startsWith("  ") && raw.isNotBlank() && lines.lastOrNull()?.isNotBlank() == true
            val text = raw.trim().trimStart('#').trim().replace("**", "").replace("`", "").replace(Regex("\\[([^]]+)]\\([^)]+\\)"), "$1").let { if (it.startsWith("- ") || it.startsWith("* ")) "• " + it.drop(2) else it }
            if (continues) lines[lines.lastIndex] += " $text" else lines += text
        }
        return lines.joinToString("\n").replace(Regex("\n{3,}"), "\n\n").trim()
    }

    /** Downloads the APK into the app's cache. [progress] gets whole percents. */
    fun download(ctx: Context, release: Release, progress: (Int) -> Unit): File {
        val dir = File(ctx.cacheDir, "updates"); dir.mkdirs(); dir.listFiles()?.forEach { it.delete() }
        val file = File(dir, "Helion.apk"); val conn = open(release.url)
        try {
            if (conn.responseCode !in 200..299) throw IOException("HTTP ${conn.responseCode}")
            var done = 0L; var shown = -1
            conn.inputStream.use { input -> file.outputStream().use { output ->
                val buffer = ByteArray(32 * 1024)
                while (true) {
                    val n = input.read(buffer); if (n < 0) break
                    output.write(buffer, 0, n); done += n
                    val percent = if (release.size > 0) (done * 100 / release.size).toInt().coerceAtMost(100) else 0
                    if (percent != shown) { shown = percent; progress(percent) }
                }
            } }
            if (release.size > 0 && done != release.size) throw IOException("Download was cut off")
            return file
        } finally { conn.disconnect() }
    }

    /** Hands the APK to Android, which answers with an [INSTALL_ACTION] intent to MainActivity: first "ask the player", then how it went. */
    fun install(ctx: Context, apk: File) {
        val installer = ctx.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply { setAppPackageName(ctx.packageName); setSize(apk.length()) }
        val id = installer.createSession(params)
        installer.openSession(id).use { session ->
            session.openWrite("Helion", 0, apk.length()).use { out -> apk.inputStream().use { it.copyTo(out) }; session.fsync(out) }
            val answer = Intent(ctx, MainActivity::class.java).setAction(INSTALL_ACTION).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
            session.commit(PendingIntent.getActivity(ctx, id, answer, flags).intentSender)
        }
    }

    private fun open(url: String): HttpURLConnection = (URL(url).openConnection() as HttpURLConnection).apply { connectTimeout = 15_000; readTimeout = 30_000; setRequestProperty("User-Agent", "Helion (github.com/$REPO)") }
}
