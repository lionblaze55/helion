package io.github.lionblaze55.helion

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AppUpdaterTest {
    private val base = "https://github.com/${AppUpdater.REPO}/releases/download/v3.1.0"

    @Test fun comparesVersionsNumberByNumber() {
        assertTrue(AppUpdater.isNewer("3.10.0", "3.9.2")); assertTrue(AppUpdater.isNewer("v3.0.1", "3.0.0"))
        assertFalse(AppUpdater.isNewer("3.0.0", "3.0.0")); assertFalse(AppUpdater.isNewer("3.0", "3.0.0")); assertFalse(AppUpdater.isNewer("2.9.9", "3.0.0"))
    }
    @Test fun readsAReleaseAndPicksItsApk() {
        val r = AppUpdater.parse("""{"tag_name":"v3.1.0","body":"- New","assets":[{"name":"Helion-3.1.0.html","browser_download_url":"$base/a.html","size":5},{"name":"Helion-3.1.0.apk","browser_download_url":"$base/a.apk","size":9}]}""")
        assertEquals(AppUpdater.Release("3.1.0", "• New", "$base/a.apk", 9), r)
        assertNull(AppUpdater.parse("""{"tag_name":"v3.1.0","assets":[]}"""))
        assertNull("only this repository's files", AppUpdater.parse("""{"tag_name":"v9","assets":[{"name":"x.apk","browser_download_url":"https://example.com/x.apk"}]}"""))
    }
    @Test fun turnsReleaseNotesIntoPlainText() {
        assertEquals("News\n\n• Reefs. Units cross them now.\n• Fixes", AppUpdater.cleanNotes("## News\n\n- **Reefs.** Units cross\n  them [now](https://x).\n- `Fixes`\n\n**Install:** download it"))
    }
}
