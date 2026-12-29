plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }

// The game's version is VERSION in ../src/ui.js. 3.1.4 becomes version code 30104.
val gameVersion = Regex("const VERSION = '([0-9.]+)'").find(rootProject.file("../src/ui.js").readText())!!.groupValues[1]

android {
    namespace = "io.github.lionblaze55.helion"
    compileSdk = 35
    defaultConfig {
        applicationId = "io.github.lionblaze55.helion"
        minSdk = 26; targetSdk = 35
        versionName = gameVersion
        versionCode = gameVersion.split(".").map { it.toInt() }.let { it[0] * 10000 + it[1] * 100 + it[2] }
    }
    // Release builds are signed with the key these variables point to (see docs/Releasing.md), and with the
    // debug key when they are not set. Every release needs the same key, or Android refuses it as an update.
    val key = System.getenv("HELION_KEYSTORE")
    if (key != null) signingConfigs.create("release") {
        storeFile = file(key); storePassword = System.getenv("HELION_KEYSTORE_PASSWORD")
        keyAlias = System.getenv("HELION_KEY_ALIAS"); keyPassword = System.getenv("HELION_KEY_PASSWORD") ?: System.getenv("HELION_KEYSTORE_PASSWORD")
    }
    buildTypes { release { isMinifyEnabled = false; signingConfig = signingConfigs.getByName(if (key != null) "release" else "debug") } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")      // the real one: Android's is only a stub in unit tests
}

// The game itself is ../dist/index.html, built by build.py.
val copyGame by tasks.registering(Copy::class) { from(rootProject.file("../dist/index.html")); into("src/main/assets") }
tasks.named("preBuild") { dependsOn(copyGame) }
