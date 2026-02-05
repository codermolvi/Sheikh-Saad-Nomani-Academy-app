package com.example.tarteel_student

import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder

class IncomingCallService : Service() {
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent == null) {
            stopSelf()
            return START_NOT_STICKY
        }

        val callId = intent.getStringExtra(EXTRA_CALL_ID) ?: run {
            stopSelf()
            return START_NOT_STICKY
        }
        val callerName = intent.getStringExtra(EXTRA_CALLER_NAME) ?: "Teacher"

        val payload = HashMap<String, String>()
        intent.extras?.keySet()?.forEach { key ->
            if (key.startsWith("data_")) {
                val value = intent.extras?.getString(key)
                if (value != null) {
                    payload[key.removePrefix("data_")] = value
                }
            }
        }

        val notification = CallNotificationHelper.buildIncomingCallNotification(
            this,
            callId,
            callerName,
            payload
        )

        startForeground(CallNotificationHelper.notificationId(callId), notification)
        return START_STICKY
    }

    override fun onDestroy() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val EXTRA_CALL_ID = "call_id"
        const val EXTRA_CALLER_NAME = "caller_name"
    }
}
