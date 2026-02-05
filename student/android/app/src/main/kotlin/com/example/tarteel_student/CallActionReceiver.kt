package com.example.tarteel_student

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class CallActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        val callId = intent.getStringExtra("call_id")
        val callerName = intent.getStringExtra("caller_name") ?: "Teacher"

        // Close notification
        CallNotificationHelper.cancel(context, callId)
        context.stopService(Intent(context, IncomingCallService::class.java))

        val launch = Intent(context, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            putExtra("call_action", if (action == CallNotificationHelper.ACTION_ACCEPT) "accept" else "decline")
            putExtra("call_id", callId)
            putExtra("caller_name", callerName)

            // pass through data_ extras
            intent.extras?.keySet()?.forEach { key ->
                if (key.startsWith("data_")) {
                    val value = intent.extras?.getString(key)
                    if (value != null) {
                        putExtra(key, value)
                    }
                }
            }
        }
        context.startActivity(launch)
    }
}
