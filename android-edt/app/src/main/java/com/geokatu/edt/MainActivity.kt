package com.geokatu.edt

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var nearby: NearbyBridge
    private var pendingPermAction: (() -> Unit)? = null
    private var pendingFileCb: ValueCallback<Array<Uri>>? = null

    private val permLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        if (results.values.all { it }) pendingPermAction?.invoke()
        pendingPermAction = null
    }

    private val filePicker = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        pendingFileCb?.onReceiveValue(if (uri != null) arrayOf(uri) else null)
        pendingFileCb = null
    }

    fun ensureNearbyPermissions(onReady: () -> Unit) {
        val needed = buildList {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                add(Manifest.permission.BLUETOOTH_ADVERTISE)
                add(Manifest.permission.BLUETOOTH_CONNECT)
                add(Manifest.permission.BLUETOOTH_SCAN)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.NEARBY_WIFI_DEVICES)
            } else {
                add(Manifest.permission.ACCESS_FINE_LOCATION)
            }
        }.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (needed.isEmpty()) {
            onReady()
        } else {
            pendingPermAction = onReady
            permLauncher.launch(needed.toTypedArray())
        }
    }

    private fun mimeFor(path: String): String = when (path.substringAfterLast('.', "").lowercase()) {
        "html" -> "text/html"
        "mjs", "js" -> "application/javascript"
        "css" -> "text/css"
        "json" -> "application/json"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "woff" -> "font/woff"
        "woff2" -> "font/woff2"
        else -> "application/octet-stream"
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val localHost = "edt.local.geokatu.com"
        val assetLoader = WebViewAssetLoader.Builder()
            .setDomain(localHost)
            .addPathHandler("/") { rawPath ->
                val clean = when (val p = rawPath.trimStart('/')) {
                    "", "edt", "edt/", "edt.html" -> "edt.html"
                    else -> p
                }
                if (clean.contains("..")) return@addPathHandler null
                try {
                    val mime = mimeFor(clean)
                    val enc = if (mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json") || mime.contains("svg")) "utf-8" else null
                    WebResourceResponse(mime, enc, assets.open(clean))
                } catch (_: Exception) {
                    null
                }
            }
            .build()

        webView = WebView(this)
        setContentView(webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = true
        }

        nearby = NearbyBridge(this, webView)
        webView.addJavascriptInterface(nearby, "KatuNearby")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                pendingFileCb?.onReceiveValue(null)
                pendingFileCb = filePathCallback
                filePicker.launch(arrayOf("application/json", "text/plain", "*/*"))
                return true
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                return if (request.url.host == localHost) {
                    assetLoader.shouldInterceptRequest(request.url)
                } else null
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                if (request.url.host == localHost) return false
                nearby.openCloudMode()
                return true
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })

        webView.loadUrl("https://$localHost/edt")
    }

    override fun onDestroy() {
        if (::nearby.isInitialized) nearby.stopAll()
        super.onDestroy()
    }
}
