package com.example.tarteel_student

import android.content.Intent
import android.os.Build
import androidx.core.content.ContextCompat
import android.util.Log
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class CallFirebaseMessagingService : FirebaseMessagingService() {
    override fun onMessageReceived(message: RemoteMessage) {
        Log.i("SSNA-CallFCM", "onMessageReceived: data=${message.data}")
        val data = message.data
        if (data.isNullOrEmpty()) return

        when (data["type"]) {
            "call_invite" -> {
                val callId = data["callId"] ?: return
                val callerName = data["callerName"] ?: "Teacher"
                val serviceIntent = Intent(this, IncomingCallService::class.java).apply {
                    putExtra(IncomingCallService.EXTRA_CALL_ID, callId)
                    putExtra(IncomingCallService.EXTRA_CALLER_NAME, callerName)
                    for ((k, v) in data) {
                        putExtra("data_$k", v)
                    }
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    ContextCompat.startForegroundService(this, serviceIntent)
                } else {
                    startService(serviceIntent)
                }

                CallNotificationHelper.showIncomingCall(this, callId, callerName, data)
            }
            "call_cancel" -> {
                val callId = data["callId"]
                CallNotificationHelper.cancel(this, callId)
                stopService(Intent(this, IncomingCallService::class.java))
            }
        }
    }
}
