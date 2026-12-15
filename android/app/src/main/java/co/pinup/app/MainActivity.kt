package co.pinup.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import org.json.JSONObject
import java.lang.ref.WeakReference

class MainActivity : AppCompatActivity() {

    companion object {
        var live: WeakReference<MainActivity>? = null
        private const val REQ = 7
        private const val HOST = "appassets.androidplatform.net"
        private const val ASKED = "asked_sms"
    }

    private lateinit var web: WebView
    private var pageReady = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Notifier.channel(this)

        val root = FrameLayout(this).apply { setBackgroundColor(Color.parseColor("#06222e")) }
        web = WebView(this)
        root.addView(web)
        setContentView(root)

        // Android 15 dibuja bajo las barras del sistema: se deja espacio para ellas y el teclado.
        WindowCompat.getInsetsController(window, root).isAppearanceLightStatusBars = false
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val i = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            v.setPadding(i.left, i.top, i.right, i.bottom)
            WindowInsetsCompat.CONSUMED
        }

        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == HOST) return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                return true
            }
        }
        web.addJavascriptInterface(Bridge(this), "Android")
        web.loadUrl("https://$HOST/assets/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (web.canGoBack()) web.goBack() else finish()
            }
        })

        if (!hasSms() && !Store.flag(this, ASKED)) askPerms(fromUser = false)
    }

    override fun onResume() {
        super.onResume()
        live = WeakReference(this)
        js("window.onNativePerm&&window.onNativePerm()")
        deliverPending()
    }

    override fun onPause() {
        live = null
        super.onPause()
    }

    fun onPageReady() {
        pageReady = true
        deliverPending()
    }

    /** Pasa a la interfaz los cobros que llegaron por SMS. */
    fun deliverPending() = runOnUiThread {
        if (!pageReady) return@runOnUiThread
        val json = Store.drainPending(this)
        if (json != "[]") js("window.onNativeSms&&window.onNativeSms(${JSONObject.quote(json)})")
    }

    private fun js(code: String) = runOnUiThread { if (pageReady) web.evaluateJavascript(code, null) }

    fun hasSms(): Boolean =
        ContextCompat.checkSelfPermission(this, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED

    fun askPerms(fromUser: Boolean) {
        val perms = mutableListOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS)
        if (Build.VERSION.SDK_INT >= 33) perms += Manifest.permission.POST_NOTIFICATIONS
        val blocked = Store.flag(this, ASKED) &&
            !ActivityCompat.shouldShowRequestPermissionRationale(this, Manifest.permission.READ_SMS) && !hasSms()
        if (fromUser && blocked) {
            // El usuario dijo "no volver a preguntar": se abre la configuración de la app.
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
            return
        }
        Store.setFlag(this, ASKED)
        ActivityCompat.requestPermissions(this, perms.toTypedArray(), REQ)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        js("window.onNativePerm&&window.onNativePerm()")
    }
}
