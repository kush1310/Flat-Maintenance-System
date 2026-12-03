package com.shreejicomplex.finance

import android.content.ComponentCallbacks2
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.WindowManager
import android.webkit.WebSettings
import com.getcapacitor.BridgeActivity
import com.shreejicomplex.finance.plugin.ShreejiBridgePlugin

/**
 * MainActivity
 *
 * Hosts Capacitor WebView for Solvance (Shreeji Complex Members Flat Association).
 * Enforces selective FLAG_SECURE during active payments and implements a strict
 * 5-minute user inactivity timeout that closes and evicts the app task from memory.
 */
class MainActivity : BridgeActivity() {

    companion object {
        private const val INACTIVITY_TIMEOUT_MS = 5L * 60L * 1000L
    }

    private val inactivityHandler = Handler(Looper.getMainLooper())
    @Volatile
    private var lastInteractionMs: Long = System.currentTimeMillis()

    private val inactivityExitRunnable = Runnable {
        if (System.currentTimeMillis() - lastInteractionMs >= INACTIVITY_TIMEOUT_MS) {
            closeFromMemory()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(ShreejiBridgePlugin::class.java)
        super.onCreate(savedInstanceState)
        lastInteractionMs = System.currentTimeMillis()
        configureWebViewSandbox()
        applyScreenSecureFlag()
        scheduleInactivityWatchdog()
    }

    override fun onResume() {
        super.onResume()
        if (System.currentTimeMillis() - lastInteractionMs >= INACTIVITY_TIMEOUT_MS) {
            closeFromMemory()
            return
        }
        applyScreenSecureFlag()
        scheduleInactivityWatchdog()
    }

    override fun onUserInteraction() {
        super.onUserInteraction()
        lastInteractionMs = System.currentTimeMillis()
        scheduleInactivityWatchdog()
    }

    override fun onPause() {
        super.onPause()
        inactivityHandler.removeCallbacks(inactivityExitRunnable)
        try {
            bridge?.webView?.clearFormData()
        } catch (_: Exception) {}
    }

    override fun onDestroy() {
        inactivityHandler.removeCallbacksAndMessages(null)
        super.onDestroy()
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN) {
            System.gc()
        }
    }

    private fun scheduleInactivityWatchdog() {
        inactivityHandler.removeCallbacks(inactivityExitRunnable)
        val elapsed = System.currentTimeMillis() - lastInteractionMs
        val remaining = (INACTIVITY_TIMEOUT_MS - elapsed).coerceAtLeast(1000L)
        inactivityHandler.postDelayed(inactivityExitRunnable, remaining)
    }

    fun closeFromMemory() {
        inactivityHandler.removeCallbacksAndMessages(null)
        runOnUiThread {
            try {
                bridge?.webView?.clearFormData()
                finishAndRemoveTask()
            } catch (_: Exception) {
                finish()
            }
        }
    }

    private fun configureWebViewSandbox() {
        try {
            bridge?.webView?.apply {
                isVerticalScrollBarEnabled = true
                overScrollMode = android.view.View.OVER_SCROLL_IF_CONTENT_SCROLLS
                settings.apply {
                    cacheMode = WebSettings.LOAD_DEFAULT
                    setGeolocationEnabled(false)
                    allowContentAccess = false
                    @Suppress("DEPRECATION")
                    allowFileAccessFromFileURLs = false
                    @Suppress("DEPRECATION")
                    allowUniversalAccessFromFileURLs = false
                }
            }
        } catch (_: Exception) {}
    }

    fun applyScreenSecureFlag() {
        val secureEnabled = getSharedPreferences("shreeji_prefs", MODE_PRIVATE)
            .getBoolean("screen_secure_enabled", false)

        runOnUiThread {
            if (secureEnabled) {
                window.setFlags(
                    WindowManager.LayoutParams.FLAG_SECURE,
                    WindowManager.LayoutParams.FLAG_SECURE
                )
            } else {
                window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            }
        }
    }
}
