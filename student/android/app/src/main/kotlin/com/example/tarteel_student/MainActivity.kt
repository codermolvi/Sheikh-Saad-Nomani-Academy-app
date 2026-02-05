package com.example.tarteel_student

import android.content.Intent
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    private val channelName = "tarteel/student/push_intents"
    private var methodChannel: MethodChannel? = null
    private val batteryChannelName = "tarteel/student/battery_optimization"
    private var batteryChannel: MethodChannel? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        methodChannel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, channelName)
        batteryChannel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, batteryChannelName)

        methodChannel?.setMethodCallHandler { call, result ->
            when (call.method) {
                "clear_intent" -> {
                    result.success(true)
                }
                "startCallListener" -> {
                    val intent = Intent(this, CallListenerService::class.java)
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        ContextCompat.startForegroundService(this, intent)
                    } else {
                        startService(intent)
                    }
                    result.success(true)
                }
                "stopCallListener" -> {
                    stopService(Intent(this, CallListenerService::class.java))
                    result.success(true)
                }
                "dismissCallActivity" -> {
                    val callId = call.argument<String>("callId")
                    CallNotificationHelper.cancel(this, callId)
                    result.success(true)
                }
                "canUseFullScreenIntent" -> {
                    result.success(true)
                }
                "requestFullScreenIntentPermission" -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        val intent = Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT).apply {
                            data = android.net.Uri.parse("package:$packageName")
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        startActivity(intent)
                    }
                    result.success(true)
                }
                "areNotificationsFullyEnabled" -> {
                    val enabled = NotificationManagerCompat.from(this).areNotificationsEnabled()
                    result.success(enabled)
                }
                "isRestrictiveManufacturer" -> {
                    val manufacturer = Build.MANUFACTURER.lowercase()
                    val restrictive = listOf("xiaomi", "oppo", "vivo", "realme", "huawei", "honor").contains(manufacturer)
                    result.success(restrictive)
                }
                "getManufacturerName" -> {
                    result.success(Build.MANUFACTURER)
                }
                "getNotificationSetupInstructions" -> {
                    result.success("Please enable notifications and allow full screen intents in Settings.")
                }
                "openNotificationSettings" -> {
                    val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                        putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(intent)
                    result.success(true)
                }
                "setUserSession" -> {
                    // Store minimal session info (used by native services if needed)
                    val userId = call.argument<String>("userId")
                    val role = call.argument<String>("role")
                    val prefs = getSharedPreferences("ssna_session", MODE_PRIVATE)
                    prefs.edit().putString("userId", userId).putString("role", role).apply()
                    result.success(true)
                }
                "clearUserSession" -> {
                    val prefs = getSharedPreferences("ssna_session", MODE_PRIVATE)
                    prefs.edit().clear().apply()
                    result.success(true)
                }
                else -> result.notImplemented()
            }
        }

        batteryChannel?.setMethodCallHandler { call, result ->
            when (call.method) {
                "isIgnoringBatteryOptimizations" -> {
                    val powerManager = getSystemService(PowerManager::class.java)
                    val ignoring = powerManager?.isIgnoringBatteryOptimizations(packageName) ?: false
                    result.success(ignoring)
                }
                "requestIgnoreBatteryOptimizations" -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                            data = android.net.Uri.parse("package:$packageName")
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        startActivity(intent)
                    }
                    result.success(true)
                }
                else -> result.notImplemented()
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleCallIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        handleCallIntent(intent)
    }

    private fun handleCallIntent(intent: Intent?) {
        if (intent == null) return
        val action = intent.getStringExtra("call_action") ?: return
        val callId = intent.getStringExtra("call_id")
        val callerName = intent.getStringExtra("caller_name")

        val payload = HashMap<String, Any?>()
        payload["callId"] = callId
        payload["callerName"] = callerName
        payload["action"] = action

        // Pass through data_* extras from notification
        intent.extras?.keySet()?.forEach { key ->
            if (key.startsWith("data_")) {
                val value = intent.extras?.getString(key)
                if (value != null) {
                    payload[key.removePrefix("data_")] = value
                }
            }
        }

        methodChannel?.invokeMethod(
            if (action == "invite") "call_invite" else "call_action",
            payload
        )
    }
}
