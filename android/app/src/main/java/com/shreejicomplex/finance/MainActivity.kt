package com.shreejicomplex.finance

import android.content.ComponentCallbacks2
import android.os.Bundle
import android.view.WindowManager
import android.webkit.WebSettings
import com.getcapacitor.BridgeActivity
import com.shreejicomplex.finance.plugin.ShreejiBridgePlugin

/**
 * MainActivity
 *
 * Hosts Capacitor WebView for Shreeji Complex Finance.
 * Registers ShreejiBridgePlugin, hardens WebView sandbox settings,
 * enforces FLAG_SECURE for privileged financial screens, and clears
 * transient form caches on lifecycle pause.
 */
class MainActivity : BridgeActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(ShreejiBridgePlugin::class.java)
        super.onCreate(savedInstanceState)
        configureWebViewSandbox()
        applyScreenSecureFlag()
    }

    override fun onResume() {
        super.onResume()
        applyScreenSecureFlag()
    }

    override fun onPause() {
        super.onPause()
        try {
            bridge?.webView?.clearFormData()
        } catch (_: Exception) {}
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN) {
            System.gc()
        }
    }

    private fun configureWebViewSandbox() {
        try {
            bridge?.webView?.settings?.apply {
                cacheMode = WebSettings.LOAD_DEFAULT
                setGeolocationEnabled(false)
                allowContentAccess = false
                @Suppress("DEPRECATION")
                allowFileAccessFromFileURLs = false
                @Suppress("DEPRECATION")
                allowUniversalAccessFromFileURLs = false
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
