package com.geokatu.edt

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.ParcelFileDescriptor
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.content.FileProvider
import com.google.android.gms.nearby.Nearby
import com.google.android.gms.nearby.connection.AdvertisingOptions
import com.google.android.gms.nearby.connection.ConnectionInfo
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback
import com.google.android.gms.nearby.connection.ConnectionResolution
import com.google.android.gms.nearby.connection.ConnectionsStatusCodes
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo
import com.google.android.gms.nearby.connection.DiscoveryOptions
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback
import com.google.android.gms.nearby.connection.Payload
import com.google.android.gms.nearby.connection.PayloadCallback
import com.google.android.gms.nearby.connection.PayloadTransferUpdate
import com.google.android.gms.nearby.connection.Strategy
import org.json.JSONObject
import java.io.File
import java.util.concurrent.ConcurrentHashMap

class NearbyBridge(
    private val activity: MainActivity,
    private val webView: WebView
) {
    private val serviceId = "com.geokatu.edt.p2p.v1"
    private val connections by lazy { Nearby.getConnectionsClient(activity) }
    private val connected = ConcurrentHashMap.newKeySet<String>()
    private val peerNames = ConcurrentHashMap<String, String>()
    private val incomingFiles = ConcurrentHashMap<Long, Payload>()
    private val incomingPeers = ConcurrentHashMap<Long, String>()
    private var localLabel = "KATU-${Build.MODEL.take(16)}"

    private val payloadCallback = object : PayloadCallback() {
        override fun onPayloadReceived(endpointId: String, payload: Payload) {
            val peer = peerNames[endpointId] ?: endpointId
            when (payload.type) {
                Payload.Type.BYTES -> {
                    val raw = payload.asBytes()?.toString(Charsets.UTF_8) ?: return
                    dispatchPacket(raw, peer)
                }
                Payload.Type.FILE -> {
                    incomingFiles[payload.id] = payload
                    incomingPeers[payload.id] = peer
                }
            }
        }

        override fun onPayloadTransferUpdate(endpointId: String, update: PayloadTransferUpdate) {
            if (update.status != PayloadTransferUpdate.Status.SUCCESS) return
            val payload = incomingFiles.remove(update.payloadId) ?: return
            val peer = incomingPeers.remove(update.payloadId) ?: (peerNames[endpointId] ?: endpointId)
            try {
                val pfd = payload.asFile()?.asParcelFileDescriptor() ?: return
                val raw = ParcelFileDescriptor.AutoCloseInputStream(pfd)
                    .bufferedReader(Charsets.UTF_8)
                    .use { it.readText() }
                dispatchPacket(raw, peer)
            } catch (_: Exception) {
                notify("No se pudo leer paquete P2P recibido.")
            }
        }
    }

    private val lifecycleCallback = object : ConnectionLifecycleCallback() {
        override fun onConnectionInitiated(endpointId: String, info: ConnectionInfo) {
            peerNames[endpointId] = info.endpointName
            connections.acceptConnection(endpointId, payloadCallback)
        }

        override fun onConnectionResult(endpointId: String, result: ConnectionResolution) {
            if (result.status.statusCode == ConnectionsStatusCodes.STATUS_OK) {
                connected.add(endpointId)
                notify("Conectado vía BT/Wi-Fi con ${peerNames[endpointId] ?: endpointId}")
            }
        }

        override fun onDisconnected(endpointId: String) {
            connected.remove(endpointId)
        }
    }

    private val discoveryCallback = object : EndpointDiscoveryCallback() {
        override fun onEndpointFound(endpointId: String, info: DiscoveredEndpointInfo) {
            peerNames[endpointId] = info.endpointName
            connections.requestConnection(localLabel, endpointId, lifecycleCallback)
        }

        override fun onEndpointLost(endpointId: String) = Unit
    }

    private fun notify(msg: String) {
        activity.runOnUiThread {
            Toast.makeText(activity, msg, Toast.LENGTH_SHORT).show()
        }
    }

    private fun dispatchPacket(raw: String, peer: String) {
        val js = "window.dispatchEvent(new CustomEvent('katu:p2p-packet',{detail:{raw:${JSONObject.quote(raw)},peer:${JSONObject.quote(peer)}}}));"
        activity.runOnUiThread { webView.evaluateJavascript(js, null) }
    }

    @JavascriptInterface
    fun startAdvertising(deviceName: String?) {
        if (!deviceName.isNullOrBlank()) localLabel = deviceName.take(28)
        activity.ensureNearbyPermissions {
            val opts = AdvertisingOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build()
            connections.startAdvertising(localLabel, serviceId, lifecycleCallback, opts)
                .addOnSuccessListener { notify("Anunciando KATU por Bluetooth / Wi-Fi Direct…") }
                .addOnFailureListener { notify("Error al anunciar: ${it.localizedMessage ?: "sin permisos"}") }
        }
    }

    @JavascriptInterface
    fun startDiscovery() {
        activity.ensureNearbyPermissions {
            val opts = DiscoveryOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build()
            connections.startDiscovery(serviceId, discoveryCallback, opts)
                .addOnSuccessListener { notify("Buscando dispositivos KATU cercanos…") }
                .addOnFailureListener { notify("Error buscando pares: ${it.localizedMessage ?: "sin permisos"}") }
        }
    }

    @JavascriptInterface
    fun sendPacket(raw: String) {
        val targets = connected.toList()
        if (targets.isEmpty()) {
            notify("Sin pares conectados. Usa Anunciar o Buscar pares primero.")
            return
        }
        val bytes = raw.toByteArray(Charsets.UTF_8)
        val payload = if (bytes.size <= 30_000) {
            Payload.fromBytes(bytes)
        } else {
            val dir = File(activity.cacheDir, "p2p").apply { mkdirs() }
            val tmp = File(dir, "pkt-${System.currentTimeMillis()}.json")
            tmp.writeBytes(bytes)
            Payload.fromFile(tmp)
        }
        connections.sendPayload(targets, payload)
    }

    @JavascriptInterface
    fun stopAll() {
        connections.stopAdvertising()
        connections.stopDiscovery()
        connections.stopAllEndpoints()
        connected.clear()
    }

    @JavascriptInterface
    fun openCloudMode() {
        activity.runOnUiThread {
            CustomTabsIntent.Builder()
                .setShowTitle(true)
                .build()
                .launchUrl(activity, Uri.parse("https://www.geokatu.com/edt"))
        }
    }

    @JavascriptInterface
    fun shareApk() {
        activity.runOnUiThread {
            try {
                val src = File(activity.applicationInfo.sourceDir)
                val dir = File(activity.cacheDir, "share").apply { mkdirs() }
                val dest = File(dir, "KATU-EDT.apk")
                src.copyTo(dest, overwrite = true)
                val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", dest)
                val intent = Intent(Intent.ACTION_SEND).apply {
                    type = "application/vnd.android.package-archive"
                    putExtra(Intent.EXTRA_STREAM, uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                activity.startActivity(Intent.createChooser(intent, "Compartir KATU · EDT Studio (sin internet)"))
            } catch (_: Exception) {
                notify("No se pudo preparar el APK para compartir.")
            }
        }
    }
}
