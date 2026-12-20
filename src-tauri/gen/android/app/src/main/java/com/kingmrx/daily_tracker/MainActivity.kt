package com.kingmrx.daily_tracker

import android.os.Bundle
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import kotlin.math.max

class MainActivity : TauriActivity() {
  private var immersive = false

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
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    // Bridge untuk VideoPlayer.jsx: window.AndroidImmersive.setImmersive(bool)
    webView.addJavascriptInterface(ImmersiveBridge(), "AndroidImmersive")
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) applyImmersive(immersive)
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
