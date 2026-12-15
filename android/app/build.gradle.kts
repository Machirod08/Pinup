plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// La interfaz es la misma página web de la app (index.html en la carpeta NEXT).
// Se copia a los assets en cada compilación, así hay una sola fuente.
val webDir = layout.buildDirectory.dir("generated/web")
val copyWeb by tasks.registering(Copy::class) {
    from(rootProject.file("../index.html"))
    into(webDir)
}

android {
    namespace = "co.pinup.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "co.pinup.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // Firmado con la llave de depuración para poder instalarlo directo.
            // Para publicar en Play Store, crea tu propia llave de firma.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    sourceSets["main"].assets.srcDir(webDir)

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
}
