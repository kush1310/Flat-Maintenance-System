package com.shreejicomplex.finance.plugin

import android.Manifest
import android.app.Activity
import android.app.KeyguardManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.graphics.pdf.PdfRenderer
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.provider.MediaStore
import android.provider.Settings
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.view.WindowManager
import androidx.activity.result.ActivityResult
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.shreejicomplex.finance.BuildConfig
import com.shreejicomplex.finance.MainActivity
import com.shreejicomplex.finance.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedReader
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * ShreejiBridgePlugin
 *
 * Native Android security, biometric, UPI chooser, PDF rendering/export,
 * notification, and multi-OEM compatibility bridge for Shreeji Complex Finance.
 */
@CapacitorPlugin(
    name = "ShreejiBridge",
    permissions = [
        Permission(
            strings = [Manifest.permission.POST_NOTIFICATIONS],
            alias = "notifications"
        )
    ]
)
class ShreejiBridgePlugin : Plugin() {

    private val pluginScope = CoroutineScope(Dispatchers.IO)

    companion object {
        private const val KEYSTORE_ALIAS = "ShreejiTokenAesKey_v1"
        private const val PREFS_VAULT = "shreeji_secure_vault"
        private const val PREFS_SETTINGS = "shreeji_prefs"
        private const val CHANNEL_ALERTS = "solvance_finance_alerts"
        private const val MAX_PDF_BYTES = 8 * 1024 * 1024
    }

    override fun load() {
        super.load()
        ensureNotificationChannel()
    }

    /* =========================================================================
       ANDROID KEYSTORE AES-256-GCM TOKEN STORAGE (EHEv1-eBook M2)
       ========================================================================= */

    private fun getOrCreateAesKey(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val existing = keyStore.getKey(KEYSTORE_ALIAS, null) as? SecretKey
        if (existing != null) return existing

        val keyGenerator = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES,
            "AndroidKeyStore"
        )
        val spec = KeyGenParameterSpec.Builder(
            KEYSTORE_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        keyGenerator.init(spec)
        return keyGenerator.generateKey()
    }

    @PluginMethod
    fun saveSecureValue(call: PluginCall) {
        val key = call.getString("key")?.trim()
        val value = call.getString("value")
        if (key.isNullOrEmpty() || value == null) {
            call.reject("Key and value are required.")
            return
        }

        try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, getOrCreateAesKey())
            val encrypted = cipher.doFinal(value.toByteArray(StandardCharsets.UTF_8))
            val ivBase64 = Base64.encodeToString(cipher.iv, Base64.NO_WRAP)
            val dataBase64 = Base64.encodeToString(encrypted, Base64.NO_WRAP)

            context.getSharedPreferences(PREFS_VAULT, Context.MODE_PRIVATE)
                .edit()
                .putString("enc_$key", "$ivBase64:$dataBase64")
                .apply()

            call.resolve(JSObject().apply { put("saved", true) })
        } catch (e: Exception) {
            call.reject("Keystore encryption failed.")
        }
    }

    @PluginMethod
    fun getSecureValue(call: PluginCall) {
        val key = call.getString("key")?.trim()
        if (key.isNullOrEmpty()) {
            call.resolve(JSObject().apply { put("value", null) })
            return
        }

        try {
            val stored = context.getSharedPreferences(PREFS_VAULT, Context.MODE_PRIVATE)
                .getString("enc_$key", null)
            if (stored.isNullOrEmpty() || !stored.contains(":")) {
                call.resolve(JSObject().apply { put("value", null) })
                return
            }
            val parts = stored.split(":", limit = 2)
            val iv = Base64.decode(parts[0], Base64.NO_WRAP)
            val cipherBytes = Base64.decode(parts[1], Base64.NO_WRAP)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateAesKey(), GCMParameterSpec(128, iv))
            val plain = String(cipher.doFinal(cipherBytes), StandardCharsets.UTF_8)

            call.resolve(JSObject().apply { put("value", plain) })
        } catch (_: Exception) {
            call.resolve(JSObject().apply { put("value", null) })
        }
    }

    @PluginMethod
    fun removeSecureValue(call: PluginCall) {
        val key = call.getString("key")?.trim()
        if (!key.isNullOrEmpty()) {
            context.getSharedPreferences(PREFS_VAULT, Context.MODE_PRIVATE)
                .edit()
                .remove("enc_$key")
                .apply()
        }
        call.resolve(JSObject().apply { put("removed", true) })
    }

    /* =========================================================================
       MANDATORY BIOMETRIC & DEVICE CREDENTIAL LOCK (EHEv1-eBook M4)
       ========================================================================= */

    private var activeBiometricPrompt: BiometricPrompt? = null
    private var activeBiometricCall: PluginCall? = null

    private fun resolveBiometricCall(
        success: Boolean,
        error: String?,
        errorCode: Int? = null,
        noSecurityConfigured: Boolean = false
    ) {
        val pending = activeBiometricCall ?: return
        activeBiometricCall = null
        activeBiometricPrompt = null
        pending.resolve(JSObject().apply {
            put("success", success)
            put("error", error)
            if (errorCode != null) put("errorCode", errorCode)
            if (noSecurityConfigured) put("noSecurityConfigured", true)
        })
    }

    override fun handleOnStop() {
        super.handleOnStop()
        if (activeBiometricCall != null) {
            activity.runOnUiThread {
                try {
                    activeBiometricPrompt?.cancelAuthentication()
                } catch (_: Exception) {}
                resolveBiometricCall(
                    false,
                    "Fingerprint prompt cancelled. Tap Unlock with Fingerprint to authenticate.",
                    BiometricPrompt.ERROR_CANCELED
                )
            }
        }
    }

    @PluginMethod
    fun authenticateBiometric(call: PluginCall) {
        val title = call.getString("title", "Verify Identity") ?: "Verify Identity"
        val subtitle = call.getString(
            "subtitle",
            "Fingerprint or screen lock is mandatory for committee accounts"
        ) ?: "Fingerprint or screen lock is mandatory for committee accounts"

        activity.runOnUiThread {
            try {
                if (activeBiometricCall != null) {
                    try {
                        activeBiometricPrompt?.cancelAuthentication()
                    } catch (_: Exception) {}
                    resolveBiometricCall(false, "Authentication restarted.", BiometricPrompt.ERROR_CANCELED)
                }

                val fragmentActivity = activity as? FragmentActivity
                if (fragmentActivity == null) {
                    call.resolve(JSObject().apply {
                        put("success", false)
                        put("error", "Activity context error during authentication.")
                    })
                    return@runOnUiThread
                }

                val biometricManager = BiometricManager.from(context)
                val authenticators = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    BiometricManager.Authenticators.BIOMETRIC_STRONG or
                        BiometricManager.Authenticators.BIOMETRIC_WEAK or
                        BiometricManager.Authenticators.DEVICE_CREDENTIAL
                } else {
                    BiometricManager.Authenticators.BIOMETRIC_WEAK or
                        BiometricManager.Authenticators.DEVICE_CREDENTIAL
                }

                val canAuth = biometricManager.canAuthenticate(authenticators)
                if (canAuth != BiometricManager.BIOMETRIC_SUCCESS) {
                    val keyguard = context.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
                    val hasDeviceLock = keyguard?.isDeviceSecure == true
                    if (!hasDeviceLock) {
                        call.resolve(JSObject().apply {
                            put("success", false)
                            put("noSecurityConfigured", true)
                            put(
                                "error",
                                "No fingerprint or screen lock configured on this Android device. Please enable fingerprint or PIN in Android Security Settings first."
                            )
                        })
                        return@runOnUiThread
                    }
                }

                activeBiometricCall = call
                val executor = ContextCompat.getMainExecutor(context)
                val callback = object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                        super.onAuthenticationSucceeded(result)
                        resolveBiometricCall(true, null)
                    }

                    override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                        super.onAuthenticationError(errorCode, errString)
                        resolveBiometricCall(false, errString.toString(), errorCode)
                    }

                    override fun onAuthenticationFailed() {
                        super.onAuthenticationFailed()
                    }
                }

                val prompt = BiometricPrompt(fragmentActivity, executor, callback)
                activeBiometricPrompt = prompt
                val builder = BiometricPrompt.PromptInfo.Builder()
                    .setTitle(title)
                    .setSubtitle(subtitle)

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    builder.setAllowedAuthenticators(authenticators)
                } else {
                    @Suppress("DEPRECATION")
                    builder.setDeviceCredentialAllowed(true)
                }

                prompt.authenticate(builder.build())
            } catch (e: Exception) {
                resolveBiometricCall(false, e.message ?: "Biometric authentication failed.")
            }
        }
    }

    /* =========================================================================
       UPI APP DISCOVERY & DIRECT CHOOSER LAUNCH
       ========================================================================= */

    private fun drawableToBase64(drawable: Drawable): String {
        val width = 96
        val height = 96
        val bitmap = if (drawable is BitmapDrawable && drawable.bitmap != null) {
            Bitmap.createScaledBitmap(drawable.bitmap, width, height, true)
        } else {
            val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bmp)
            drawable.setBounds(0, 0, width, height)
            drawable.draw(canvas)
            bmp
        }
        val stream = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.PNG, 90, stream)
        return "data:image/png;base64," + Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)
    }

    @PluginMethod
    fun getInstalledUpiApps(call: PluginCall) {
        pluginScope.launch {
            try {
                val pm = context.packageManager
                val probeIntent = Intent(Intent.ACTION_VIEW, Uri.parse("upi://pay"))
                val resolved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    pm.queryIntentActivities(
                        probeIntent,
                        PackageManager.ResolveInfoFlags.of(PackageManager.MATCH_DEFAULT_ONLY.toLong())
                    )
                } else {
                    @Suppress("DEPRECATION")
                    pm.queryIntentActivities(probeIntent, PackageManager.MATCH_DEFAULT_ONLY)
                }

                val appsArray = JSArray()
                val seenPackages = HashSet<String>()

                for (info in resolved) {
                    val pkg = info.activityInfo?.packageName ?: continue
                    if (!seenPackages.add(pkg)) continue
                    val label = info.loadLabel(pm)?.toString() ?: pkg
                    val iconUri = try {
                        drawableToBase64(info.loadIcon(pm))
                    } catch (_: Exception) {
                        ""
                    }
                    appsArray.put(JSObject().apply {
                        put("packageName", pkg)
                        put("appName", label)
                        put("iconBase64", iconUri)
                    })
                }

                call.resolve(JSObject().apply {
                    put("apps", appsArray)
                    put("count", appsArray.length())
                })
            } catch (e: Exception) {
                call.resolve(JSObject().apply {
                    put("apps", JSArray())
                    put("count", 0)
                })
            }
        }
    }

    @PluginMethod
    fun launchUpiIntent(call: PluginCall) {
        val upiUri = call.getString("upiUri")?.trim()
        val packageName = call.getString("packageName")?.trim()
        val appName = call.getString("appName")?.trim() ?: "UPI App"

        if (upiUri.isNullOrEmpty() || !upiUri.startsWith("upi://pay?")) {
            call.reject("Invalid UPI payment URI.")
            return
        }

        try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(upiUri))
            val launchIntent = if (!packageName.isNullOrEmpty()) {
                intent.setPackage(packageName)
                intent
            } else {
                Intent.createChooser(intent, "Pay Shreeji Complex Maintenance with")
            }

            call.save()
            startActivityForResult(call, launchIntent, "handleUpiActivityResult")
        } catch (e: Exception) {
            call.resolve(JSObject().apply {
                put("completed", false)
                put("status", "FAILED")
                put("appName", appName)
                put("error", e.message ?: "No compatible UPI app found.")
            })
        }
    }

    @ActivityCallback
    private fun handleUpiActivityResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val data = result.data
        val rawResponse = data?.getStringExtra("response") ?: ""
        val parsed = parseUpiResponseString(rawResponse)

        val rawStatus = (parsed["status"] ?: "").uppercase()
        val normalizedStatus = when {
            result.resultCode == Activity.RESULT_CANCELED && rawResponse.isEmpty() -> "CANCELLED"
            rawStatus == "SUCCESS" -> "PENDING_VERIFICATION"
            rawStatus == "SUBMITTED" -> "PENDING_VERIFICATION"
            rawStatus == "FAILURE" || rawStatus == "FAILED" -> "FAILED"
            else -> "CANCELLED"
        }

        call.resolve(JSObject().apply {
            put("completed", true)
            put("resultCode", result.resultCode)
            put("status", normalizedStatus)
            put("rawStatus", rawStatus)
            put("txnId", parsed["txnid"] ?: "")
            put("approvalRefNo", parsed["approvalrefno"] ?: "")
            put("txnRef", parsed["txnref"] ?: "")
            put("rawResponse", rawResponse)
        })
    }

    private fun parseUpiResponseString(response: String): Map<String, String> {
        val out = HashMap<String, String>()
        if (response.isBlank()) return out
        response.split("&").forEach { pair ->
            val idx = pair.indexOf('=')
            if (idx > 0) {
                val k = pair.substring(0, idx).lowercase().trim()
                val v = Uri.decode(pair.substring(idx + 1).trim())
                out[k] = v
            }
        }
        return out
    }

    /* =========================================================================
       NATIVE PDF RENDERER (IN-APP PREVIEW) & DOWNLOAD / SHARE
       ========================================================================= */

    @PluginMethod
    fun renderPdfPages(call: PluginCall) {
        val base64Input = call.getString("base64Pdf")?.trim()
        val targetWidth = (call.getInt("maxWidth") ?: 1080).coerceIn(480, 1440)
        if (base64Input.isNullOrEmpty()) {
            call.reject("PDF payload required.")
            return
        }

        pluginScope.launch {
            var tempFile: File? = null
            var descriptor: ParcelFileDescriptor? = null
            var renderer: PdfRenderer? = null
            try {
                val cleanB64 = base64Input.substringAfter("base64,", base64Input)
                val pdfBytes = Base64.decode(cleanB64, Base64.DEFAULT)
                if (pdfBytes.size > MAX_PDF_BYTES) {
                    call.reject("PDF exceeds 8 MB preview limit.")
                    return@launch
                }

                val previewDir = File(context.cacheDir, "preview").apply { mkdirs() }
                tempFile = File(previewDir, "preview_${System.currentTimeMillis()}.pdf")
                FileOutputStream(tempFile).use { it.write(pdfBytes) }

                descriptor = ParcelFileDescriptor.open(tempFile, ParcelFileDescriptor.MODE_READ_ONLY)
                renderer = PdfRenderer(descriptor)

                val pagesArr = JSArray()
                val pageCount = renderer.pageCount.coerceAtMost(20)
                for (i in 0 until pageCount) {
                    val page = renderer.openPage(i)
                    val scale = targetWidth.toFloat() / page.width.coerceAtLeast(1)
                    val bmpWidth = targetWidth
                    val bmpHeight = (page.height * scale).toInt().coerceAtLeast(1)

                    val bitmap = Bitmap.createBitmap(bmpWidth, bmpHeight, Bitmap.Config.ARGB_8888)
                    val canvas = Canvas(bitmap)
                    canvas.drawColor(Color.WHITE)
                    page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                    page.close()

                    val outStream = ByteArrayOutputStream()
                    bitmap.compress(Bitmap.CompressFormat.PNG, 88, outStream)
                    bitmap.recycle()

                    val imgUri = "data:image/png;base64," + Base64.encodeToString(outStream.toByteArray(), Base64.NO_WRAP)
                    pagesArr.put(imgUri)
                }

                call.resolve(JSObject().apply {
                    put("pageCount", renderer.pageCount)
                    put("renderedCount", pagesArr.length())
                    put("pages", pagesArr)
                })
            } catch (e: Exception) {
                call.reject("Could not render PDF preview: ${e.message}")
            } finally {
                try { renderer?.close() } catch (_: Exception) {}
                try { descriptor?.close() } catch (_: Exception) {}
                try { tempFile?.delete() } catch (_: Exception) {}
            }
        }
    }

    @PluginMethod
    fun saveAndSharePdf(call: PluginCall) {
        val base64Input = call.getString("base64Pdf")?.trim()
        val rawName = call.getString("fileName", "SolvanceReport.pdf") ?: "SolvanceReport.pdf"
        val shareAfterSave = call.getBoolean("share", false) ?: false

        if (base64Input.isNullOrEmpty()) {
            call.reject("PDF data is required.")
            return
        }

        val safeName = rawName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        val finalName = if (safeName.endsWith(".pdf", ignoreCase = true)) safeName else "$safeName.pdf"

        pluginScope.launch {
            try {
                val cleanB64 = base64Input.substringAfter("base64,", base64Input)
                val pdfBytes = Base64.decode(cleanB64, Base64.DEFAULT)

                // Always write a scoped cache copy for FileProvider sharing
                val exportDir = File(context.cacheDir, "exports").apply { mkdirs() }
                val cachedFile = File(exportDir, finalName)
                FileOutputStream(cachedFile).use { it.write(pdfBytes) }

                var savedLabel = "App Cache/exports/$finalName"
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = android.content.ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, finalName)
                        put(MediaStore.Downloads.MIME_TYPE, "application/pdf")
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Solvance")
                    }
                    val resolver = context.contentResolver
                    val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    if (uri != null) {
                        resolver.openOutputStream(uri)?.use { it.write(pdfBytes) }
                        savedLabel = "Downloads/Solvance/$finalName"
                    }
                }

                if (shareAfterSave) {
                    val contentUri = FileProvider.getUriForFile(
                        context,
                        "${context.packageName}.fileprovider",
                        cachedFile
                    )
                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "application/pdf"
                        putExtra(Intent.EXTRA_STREAM, contentUri)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    withContext(Dispatchers.Main) {
                        activity.startActivity(Intent.createChooser(shareIntent, "Share Society PDF"))
                    }
                }

                call.resolve(JSObject().apply {
                    put("saved", true)
                    put("location", savedLabel)
                    put("fileName", finalName)
                })
            } catch (e: Exception) {
                call.reject("PDF export failed: ${e.message}")
            }
        }
    }

    /* =========================================================================
       ANDROID NOTIFICATIONS & MULTI-OEM BATTERY / AUTOSTART SETTINGS
       ========================================================================= */

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                ?: return
            val channel = NotificationChannel(
                CHANNEL_ALERTS,
                "Solvance Alerts",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Maintenance confirmations, society circulars, complaints, and shared reports."
                enableVibration(true)
            }
            mgr.createNotificationChannel(channel)
        }
    }

    private fun isNotificationsAllowed(): Boolean {
        val permGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
        return permGranted && NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    @PluginMethod
    fun checkNotificationPermission(call: PluginCall) {
        call.resolve(JSObject().apply { put("granted", isNotificationsAllowed()) })
    }

    @PluginMethod
    fun requestNotificationPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            call.resolve(JSObject().apply { put("granted", isNotificationsAllowed()) })
            return
        }
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED
        ) {
            call.resolve(JSObject().apply { put("granted", isNotificationsAllowed()) })
            return
        }
        requestPermissionForAlias("notifications", call, "handleNotifPermResult")
    }

    @PermissionCallback
    private fun handleNotifPermResult(call: PluginCall) {
        call.resolve(JSObject().apply { put("granted", isNotificationsAllowed()) })
    }

    @PluginMethod
    fun openAppNotificationSettings(call: PluginCall) {
        try {
            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                    putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
            } else {
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:${context.packageName}")
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
            }
            activity.startActivity(intent)
            call.resolve(JSObject().apply { put("opened", true) })
        } catch (_: Exception) {
            try {
                val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:${context.packageName}")
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                activity.startActivity(fallback)
                call.resolve(JSObject().apply { put("opened", true) })
            } catch (_: Exception) {
                call.resolve(JSObject().apply { put("opened", false) })
            }
        }
    }

    @PluginMethod
    fun showLocalNotification(call: PluginCall) {
        val title = call.getString("title", "Solvance") ?: "Solvance"
        val body = call.getString("body", "") ?: ""
        val notifId = call.getInt("id") ?: (System.currentTimeMillis() % Int.MAX_VALUE).toInt()

        if (!isNotificationsAllowed()) {
            call.resolve(JSObject().apply { put("shown", false) })
            return
        }

        ensureNotificationChannel()
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        val pendingIntent = PendingIntent.getActivity(context, notifId, intent, pendingFlags)

        val largeBmp = try {
            BitmapFactory.decodeResource(context.resources, R.mipmap.ic_launcher)
        } catch (_: Exception) {
            null
        }

        val builder = NotificationCompat.Builder(context, CHANNEL_ALERTS)
            .setSmallIcon(R.drawable.ic_stat_solvance)
            .setColor(Color.parseColor("#141414"))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)

        if (largeBmp != null) {
            builder.setLargeIcon(largeBmp)
        }

        val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        mgr?.notify(notifId, builder.build())
        call.resolve(JSObject().apply { put("shown", true) })
    }

    @PluginMethod
    fun closeAppFromMemory(call: PluginCall) {
        (activity as? MainActivity)?.closeFromMemory()
        call.resolve(JSObject().apply { put("closed", true) })
    }

    /* =========================================================================
       RUNTIME SECURITY POSTURE & FLAG_SECURE (EHEv1-eBook M2/M8/M9)
       ========================================================================= */

    @PluginMethod
    fun setScreenSecure(call: PluginCall) {
        val enabled = call.getBoolean("enabled", false) ?: false
        context.getSharedPreferences(PREFS_SETTINGS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean("screen_secure_enabled", enabled)
            .apply()

        activity.runOnUiThread {
            try {
                if (enabled) {
                    activity.window.setFlags(
                        WindowManager.LayoutParams.FLAG_SECURE,
                        WindowManager.LayoutParams.FLAG_SECURE
                    )
                } else {
                    activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
                }
                call.resolve(JSObject().apply { put("enabled", enabled) })
            } catch (_: Exception) {
                call.resolve(JSObject().apply { put("enabled", false) })
            }
        }
    }

    @PluginMethod
    fun checkDeviceSecurity(call: PluginCall) {
        val isRooted = hasRootArtifacts()
        val isEmulator = Build.FINGERPRINT.startsWith("generic") ||
            Build.FINGERPRINT.startsWith("unknown") ||
            Build.MODEL.contains("Emulator") ||
            Build.MODEL.contains("Android SDK built for x86") ||
            Build.MANUFACTURER.contains("Genymotion")
        val keyguard = context.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        val isDeviceSecure = keyguard?.isDeviceSecure == true

        call.resolve(JSObject().apply {
            put("isRooted", isRooted)
            put("isEmulator", isEmulator)
            put("isDeviceSecure", isDeviceSecure)
            put("manufacturer", Build.MANUFACTURER ?: "Android")
            put("model", Build.MODEL ?: "Device")
            put("androidVersion", Build.VERSION.RELEASE ?: "14")
        })
    }

    private fun hasRootArtifacts(): Boolean {
        val tags = Build.TAGS
        if (tags != null && tags.contains("test-keys")) return true
        val paths = arrayOf(
            "/system/app/Superuser.apk",
            "/sbin/su",
            "/system/bin/su",
            "/system/xbin/su",
            "/data/local/xbin/su",
            "/data/local/bin/su",
            "/data/adb/magisk"
        )
        return paths.any { File(it).exists() }
    }

    /* =========================================================================
       FOREGROUND-ONLY GITHUB RELEASE AUTO-UPDATER (ZERO BACKGROUND SERVICES)
       ========================================================================= */

    private fun isNetworkOnline(): Boolean {
        return try {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                ?: return false
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val network = cm.activeNetwork ?: return false
                val caps = cm.getNetworkCapabilities(network) ?: return false
                val hasInternet = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                val validated = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) || hasInternet
                } else {
                    hasInternet
                }
                hasInternet && validated
            } else {
                @Suppress("DEPRECATION")
                cm.activeNetworkInfo?.isConnected == true
            }
        } catch (_: Exception) {
            false
        }
    }

    private fun compareSemverStrings(candidate: String, current: String): Int {
        val cleanA = candidate.trim().removePrefix("v").removePrefix("V").split("-")[0]
        val cleanB = current.trim().removePrefix("v").removePrefix("V").split("-")[0]
        val partsA = cleanA.split(".").map { it.toIntOrNull() ?: 0 }
        val partsB = cleanB.split(".").map { it.toIntOrNull() ?: 0 }
        val maxLen = maxOf(partsA.size, partsB.size)
        for (i in 0 until maxLen) {
            val a = partsA.getOrElse(i) { 0 }
            val b = partsB.getOrElse(i) { 0 }
            if (a != b) return a.compareTo(b)
        }
        return 0
    }

    private fun isTrustedGithubReleaseUrl(urlStr: String): Boolean {
        return urlStr.startsWith("https://github.com/") ||
            urlStr.startsWith("https://api.github.com/") ||
            urlStr.startsWith("https://objects.githubusercontent.com/") ||
            urlStr.startsWith("https://release-assets.githubusercontent.com/")
    }

    @PluginMethod
    fun getInstalledAppVersion(call: PluginCall) {
        val installedVer = try {
            @Suppress("DEPRECATION")
            context.packageManager.getPackageInfo(context.packageName, 0).versionName
                ?: BuildConfig.VERSION_NAME
        } catch (_: Exception) {
            BuildConfig.VERSION_NAME
        }
        val canInstall = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }
        call.resolve(JSObject().apply {
            put("versionName", installedVer)
            put("versionCode", BuildConfig.VERSION_CODE)
            put("online", isNetworkOnline())
            put("canRequestInstallPackages", canInstall)
        })
    }

    @PluginMethod
    fun checkAppUpdate(call: PluginCall) {
        val repoSlug = call.getString("repo", "kush1310/Flat-Maintenance-System")?.trim()
            ?.takeIf { Regex("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$").matches(it) }
            ?: "kush1310/Flat-Maintenance-System"

        val currentVer = try {
            @Suppress("DEPRECATION")
            context.packageManager.getPackageInfo(context.packageName, 0).versionName
                ?: BuildConfig.VERSION_NAME
        } catch (_: Exception) {
            BuildConfig.VERSION_NAME
        }

        if (!isNetworkOnline()) {
            call.resolve(JSObject().apply {
                put("offline", true)
                put("hasUpdate", false)
                put("currentVersion", currentVer)
            })
            return
        }

        pluginScope.launch {
            try {
                // Fast-path lightweight HEAD redirect check (~300ms, zero JSON download or rate limit)
                val headUrl = URL("https://github.com/$repoSlug/releases/latest")
                val rConn = (headUrl.openConnection() as HttpURLConnection).apply {
                    requestMethod = "HEAD"
                    instanceFollowRedirects = false
                    connectTimeout = 2500
                    readTimeout = 2500
                    setRequestProperty("User-Agent", "Solvance-Android/$currentVer")
                }
                val headStatus = rConn.responseCode
                val location = rConn.getHeaderField("Location") ?: ""
                rConn.disconnect()

                val tagMatch = Regex("/releases/tag/(v?[^/?#]+)").find(location)
                if (tagMatch != null) {
                    val tagName = tagMatch.groupValues[1]
                    val latestVer = tagName.removePrefix("v").removePrefix("V")
                    val hasUpdate = compareSemverStrings(latestVer, currentVer) > 0
                    if (!hasUpdate) {
                        call.resolve(JSObject().apply {
                            put("offline", false)
                            put("hasUpdate", false)
                            put("currentVersion", currentVer)
                            put("latestVersion", latestVer)
                            put("tagName", tagName)
                        })
                        return@launch
                    }

                    // Only fetch full release metadata when a newer version is actually detected
                    val fallbackAsset = "Solvance-$tagName.apk"
                    var releaseTitle = "Solvance $tagName"
                    var releaseNotes = "A newer version of Solvance is ready to install."
                    var apkUrl = "https://github.com/$repoSlug/releases/download/$tagName/$fallbackAsset"
                    var assetName = fallbackAsset
                    var assetSize: Long = 0L
                    val releasePageUrl = "https://github.com/$repoSlug/releases/tag/$tagName"

                    try {
                        val tagApi = URL("https://api.github.com/repos/$repoSlug/releases/tags/$tagName")
                        val apiConn = (tagApi.openConnection() as HttpURLConnection).apply {
                            requestMethod = "GET"
                            connectTimeout = 3500
                            readTimeout = 4000
                            setRequestProperty("Accept", "application/vnd.github+json")
                            setRequestProperty("User-Agent", "Solvance-Android/$currentVer")
                        }
                        if (apiConn.responseCode in 200..299) {
                            val rawJson = BufferedReader(InputStreamReader(apiConn.inputStream)).use { it.readText() }
                            val rel = JSONObject(rawJson)
                            releaseTitle = rel.optString("name", releaseTitle).trim()
                            releaseNotes = rel.optString("body", releaseNotes).trim()
                            val assets = rel.optJSONArray("assets")
                            if (assets != null) {
                                for (i in 0 until assets.length()) {
                                    val asset = assets.getJSONObject(i)
                                    val name = asset.optString("name", "")
                                    if (name.endsWith(".apk", ignoreCase = true)) {
                                        apkUrl = asset.optString("browser_download_url", apkUrl)
                                        assetName = name
                                        assetSize = asset.optLong("size", 0L)
                                        break
                                    }
                                }
                            }
                        }
                        apiConn.disconnect()
                    } catch (_: Exception) {
                        /* Fallback direct release download URL remains ready */
                    }

                    call.resolve(JSObject().apply {
                        put("offline", false)
                        put("hasUpdate", true)
                        put("currentVersion", currentVer)
                        put("latestVersion", latestVer)
                        put("tagName", tagName)
                        put("releaseTitle", releaseTitle)
                        put("releaseNotes", releaseNotes)
                        put("downloadUrl", apkUrl)
                        put("assetName", assetName)
                        put("assetSizeBytes", assetSize)
                        put("releasePageUrl", releasePageUrl)
                    })
                    return@launch
                }

                call.resolve(JSObject().apply {
                    put("offline", !isNetworkOnline())
                    put("hasUpdate", false)
                    put("currentVersion", currentVer)
                    put("error", "Release tag temporarily unavailable (HTTP $headStatus).")
                })
            } catch (e: Exception) {
                call.resolve(JSObject().apply {
                    put("offline", !isNetworkOnline())
                    put("hasUpdate", false)
                    put("currentVersion", currentVer)
                    put("error", e.message ?: "Unable to verify updates right now.")
                })
            }
        }
    }

    @PluginMethod
    fun openInstallUnknownAppsSettings(call: PluginCall) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val intent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${context.packageName}")
                ).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                activity.startActivity(intent)
            }
            call.resolve(JSObject().apply { put("opened", true) })
        } catch (_: Exception) {
            call.resolve(JSObject().apply { put("opened", false) })
        }
    }

    @PluginMethod
    fun downloadAndInstallUpdate(call: PluginCall) {
        val rawUrl = call.getString("downloadUrl")?.trim() ?: ""
        val fallbackCachedOnly = call.getBoolean("installCachedIfReady", false) ?: false
        if (rawUrl.isEmpty() || !isTrustedGithubReleaseUrl(rawUrl)) {
            call.reject("Invalid or untrusted update download URL.")
            return
        }

        pluginScope.launch {
            try {
                val updatesDir = File(context.cacheDir, "updates").apply { mkdirs() }
                val apkFile = File(updatesDir, "Solvance-update.apk")

                val cachedValid = fallbackCachedOnly && apkFile.exists() && apkFile.length() > 100_000L
                if (!cachedValid) {
                    updatesDir.listFiles()?.forEach { old -> if (old != apkFile) old.delete() }
                    var currentUrl = rawUrl
                    var conn: HttpURLConnection? = null
                    var hop = 0
                    while (hop < 6) {
                        val c = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                            requestMethod = "GET"
                            instanceFollowRedirects = false
                            connectTimeout = 15000
                            readTimeout = 30000
                            setRequestProperty("User-Agent", "Solvance-Android-Updater")
                        }
                        val code = c.responseCode
                        if (code in 300..399) {
                            val nextLoc = c.getHeaderField("Location") ?: ""
                            c.disconnect()
                            if (!nextLoc.startsWith("https://")) {
                                throw SecurityException("Blocked non-HTTPS update redirect.")
                            }
                            currentUrl = nextLoc
                            hop += 1
                            continue
                        }
                        conn = c
                        break
                    }

                    val activeConn = conn ?: throw RuntimeException("Too many download redirects.")
                    if (activeConn.responseCode !in 200..299) {
                        val errCode = activeConn.responseCode
                        activeConn.disconnect()
                        throw RuntimeException("Download returned HTTP $errCode.")
                    }

                    val totalBytes = activeConn.contentLengthLong
                    val tmpFile = File(updatesDir, "Solvance-update.tmp")
                    BufferedInputStream(activeConn.inputStream).use { input ->
                        FileOutputStream(tmpFile).use { output ->
                            val buf = ByteArray(16 * 1024)
                            var downloaded: Long = 0
                            var lastEmitPercent = -1
                            while (true) {
                                val read = input.read(buf)
                                if (read == -1) break
                                output.write(buf, 0, read)
                                downloaded += read
                                val pct = if (totalBytes > 0) {
                                    ((downloaded * 100) / totalBytes).toInt().coerceIn(0, 100)
                                } else {
                                    -1
                                }
                                if (pct != lastEmitPercent && (pct % 4 == 0 || pct == 100 || pct < 0)) {
                                    lastEmitPercent = pct
                                    notifyListeners(
                                        "updateDownloadProgress",
                                        JSObject().apply {
                                            put("percent", pct)
                                            put("downloadedBytes", downloaded)
                                            put("totalBytes", totalBytes)
                                        }
                                    )
                                }
                            }
                            output.flush()
                        }
                    }
                    activeConn.disconnect()

                    if (tmpFile.length() < 100_000L) {
                        tmpFile.delete()
                        throw RuntimeException("Downloaded update file appears incomplete.")
                    }
                    val magic = ByteArray(2)
                    tmpFile.inputStream().use { it.read(magic) }
                    if (magic[0] != 0x50.toByte() || magic[1] != 0x4B.toByte()) {
                        tmpFile.delete()
                        throw RuntimeException("Downloaded file is not a valid Android APK package.")
                    }
                    if (apkFile.exists()) apkFile.delete()
                    tmpFile.renameTo(apkFile)
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                    !context.packageManager.canRequestPackageInstalls()
                ) {
                    call.resolve(JSObject().apply {
                        put("downloaded", true)
                        put("needsInstallPermission", true)
                    })
                    return@launch
                }

                val apkUri = FileProvider.getUriForFile(
                    context,
                    "${context.packageName}.fileprovider",
                    apkFile
                )
                val installIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(apkUri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                withContext(Dispatchers.Main) {
                    activity.startActivity(installIntent)
                }

                call.resolve(JSObject().apply {
                    put("downloaded", true)
                    put("needsInstallPermission", false)
                    put("installerLaunched", true)
                })
            } catch (e: Exception) {
                call.reject(e.message ?: "Update download failed.")
            }
        }
    }
}
