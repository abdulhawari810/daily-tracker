package com.kingmrx.daily_tracker

import android.Manifest
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import kotlin.math.max

class MainActivity : TauriActivity() {
  private var immersive = false

  private companion object {
    const val PERMISSION_REQUEST_CODE = 4242
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    // Edge-to-edge aktif secara default di Android 15+, jadi konten diberi
    // padding setebal status bar / navigation bar / cutout agar tidak tertimpa.
    val content = findViewById<ViewGroup>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      if (immersive) {
        view.setPadding(0, 0, 0, 0)
      } else {
        val safe = insets.getInsets(
          WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
        )
        val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
        view.setPadding(safe.left, safe.top, safe.right, max(safe.bottom, ime.bottom))
      }
      insets
    }

    applyImmersive(false)

    // Minta izin berbahaya (kamera, lokasi, mikrofon, kontak, media) saat runtime.
    // Deklarasi di AndroidManifest saja tidak cukup sejak Android 6.
    content.post { requestRuntimePermissions() }
  }

  private fun requestRuntimePermissions() {
    val wanted = mutableListOf(
      Manifest.permission.CAMERA,
      Manifest.permission.ACCESS_FINE_LOCATION,
      Manifest.permission.ACCESS_COARSE_LOCATION,
      Manifest.permission.RECORD_AUDIO,
      Manifest.permission.READ_CONTACTS,
      Manifest.permission.WRITE_CONTACTS,
    )
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      wanted += listOf(
        Manifest.permission.READ_MEDIA_IMAGES,
        Manifest.permission.READ_MEDIA_VIDEO,
        Manifest.permission.READ_MEDIA_AUDIO,
      )
    } else {
      wanted += Manifest.permission.READ_EXTERNAL_STORAGE
    }

    val missing = wanted
      .filter { ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED }
      .toTypedArray()
    if (missing.isNotEmpty()) {
      ActivityCompat.requestPermissions(this, missing, PERMISSION_REQUEST_CODE)
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    // Bridge untuk VideoPlayer.jsx: window.AndroidImmersive.setImmersive(bool)
    webView.addJavascriptInterface(ImmersiveBridge(), "AndroidImmersive")
    // Bridge untuk upload file: window.AndroidFileInfo.displayName(uri)
    webView.addJavascriptInterface(FileInfoBridge(), "AndroidFileInfo")
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) applyImmersive(immersive)
  }

  /**
   * Mengembalikan nama asli file yang dipilih dari file picker Android.
   * Memakai ContentResolver + OpenableColumns.DISPLAY_NAME, dengan fallback
   * ke segmen terakhir URI yang sudah di-decode.
   */
  private inner class FileInfoBridge {
    @JavascriptInterface
    fun displayName(uri: String): String = resolveDisplayName(uri)
  }

  private fun resolveDisplayName(uriString: String): String {
    var name: String? = null
    if (uriString.startsWith("content://")) {
      try {
        contentResolver.query(
          Uri.parse(uriString),
          arrayOf(OpenableColumns.DISPLAY_NAME),
          null,
          null,
          null,
        )?.use { cursor ->
          if (cursor.moveToFirst()) {
            val index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (index >= 0) name = cursor.getString(index)
          }
        }
      } catch (_: Exception) {
        // pakai fallback di bawah
      }
    }
    if (name.isNullOrBlank()) {
      name = Uri.parse(uriString).lastPathSegment
    }
    return sanitizeFileName(name ?: uriString)
  }

  /** Decode URL encoding dan pastikan tidak ada sisa %3A / %2F atau separator path. */
  private fun sanitizeFileName(raw: String): String {
    var name = raw
    var attempts = 0
    while (attempts < 3 && name.contains('%')) {
      val decoded = try { Uri.decode(name) } catch (_: Exception) { name }
      if (decoded == name) break
      name = decoded
      attempts++
    }
    name = name
      .replace('/', '_')
      .replace('\\', '_')
      .replace("%3A", "_", ignoreCase = true)
      .replace("%2F", "_", ignoreCase = true)
      .trim()
    return name.ifBlank { "file" }
  }

  private inner class ImmersiveBridge {
    @JavascriptInterface
    fun setImmersive(enabled: Boolean) {
      runOnUiThread { applyImmersive(enabled) }
    }
  }

  private fun applyImmersive(enabled: Boolean) {
    immersive = enabled
    val window = window ?: return
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    if (enabled) {
      controller.systemBarsBehavior =
        WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      controller.hide(WindowInsetsCompat.Type.systemBars())
    } else {
      controller.show(WindowInsetsCompat.Type.systemBars())
    }
    ViewCompat.requestApplyInsets(findViewById(android.R.id.content))
  }
}
