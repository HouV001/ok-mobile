import groovy.json.JsonSlurper
import javax.inject.Inject

plugins {
    id("com.android.application") version "9.5.3"
}

// package.json has the version, for everything. Android also wants a number that grows: 1.2.3 becomes 10203.
// Read this way, Gradle notices when it changes. Otherwise it would go on with what it has kept from the last time.
val appVersion = (JsonSlurper().parseText(providers.fileContents(rootProject.layout.projectDirectory.file("../package.json")).asText.get()) as Map<*, *>)["version"] as String
val appVersionCode = appVersion.split(".").map(String::toInt).let { (major, minor, patch) -> major * 10000 + minor * 100 + patch }

android {
    namespace = "app.okmanager.mobile"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.okmanager.mobile"
        minSdk = 26
        targetSdk = 36
        versionCode = appVersionCode
        versionName = appVersion
        manifestPlaceholders["appName"] = "OK-Mobile"
    }

    // The key is never kept in this folder. tools/apk.js says where it is, see docs/DEVELOPMENT.md.
    signingConfigs {
        providers.environmentVariable("OK_MOBILE_KEY_FILE").orNull?.let { key ->
            create("release") {
                storeFile = file(key)
                storePassword = providers.environmentVariable("OK_MOBILE_KEY_PASSWORD").get()
                keyAlias = providers.environmentVariable("OK_MOBILE_KEY_ALIAS").get()
                keyPassword = storePassword
            }
        }
    }

    buildTypes {
        // For trying things out: another app with its own name, icon (src/debug) and data, beside the one that is used every day.
        debug {
            applicationIdSuffix = ".dev"
            versionNameSuffix = "-dev"
            manifestPlaceholders["appName"] = "OK-Mobile 开发版"
        }
        // For phones. Without the key it stays unsigned, and no phone takes it.
        release {
            signingConfig = signingConfigs.findByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

/** Puts the page from web/ into the app, so the phone, the browser preview and the tests share one copy. */
abstract class WebAssets : DefaultTask() {
    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val web: ConfigurableFileCollection

    @get:Input
    abstract val version: Property<String>

    @get:OutputDirectory
    abstract val output: DirectoryProperty

    @get:Inject
    abstract val files: FileSystemOperations

    @TaskAction
    fun copy() {
        files.sync {
            from(web)
            into(output.dir("web"))
        }
        // From here OK-Manager knows which version it has for download (PhoneApp.cs).
        output.file("web/version.txt").get().asFile.writeText(version.get())
    }
}

val webAssets = tasks.register<WebAssets>("webAssets") {
    version = appVersion
    web.from(fileTree(rootDir.resolveSibling("web")) {
        include("index.html", "app.css", "src/**", "icons/ok-mobile.svg", "icons/projects/**")
    })
}

androidComponents.onVariants { variant ->
    variant.sources.assets?.addGeneratedSourceDirectory(webAssets, WebAssets::output)
}
