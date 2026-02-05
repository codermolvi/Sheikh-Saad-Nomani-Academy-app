package com.example.tarteel_student

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

object CallNotificationHelper {
    private const val CHANNEL_ID = "calls"
    private const val CHANNEL_NAME = "Incoming Calls"
    private const val NOTIFICATION_ID_BASE = 9000

    const val ACTION_ACCEPT = "tarteel.call.ACCEPT"
    const val ACTION_DECLINE = "tarteel.call.DECLINE"

    fun showIncomingCall(
        context: Context,
        callId: String,
        callerName: String,
        payload: Map<String, String>
    ) {
        val notification = buildIncomingCallNotification(context, callId, callerName, payload)
        NotificationManagerCompat.from(context).notify(notificationId(callId), notification)
    }

    fun cancel(context: Context, callId: String?) {
        if (callId == null) return
        NotificationManagerCompat.from(context).cancel(notificationId(callId))
    }

    fun notificationId(callId: String): Int {
        return NOTIFICATION_ID_BASE + (callId.hashCode() and 0x0FFF)
    }

    fun buildIncomingCallNotification(
        context: Context,
        callId: String,
        callerName: String,
        payload: Map<String, String>
    ): Notification {
        createChannel(context)

        val fullScreenIntent = Intent(context, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            putExtra("call_action", "invite")
            putExtra("call_id", callId)
            putExtra("caller_name", callerName)
            for ((k, v) in payload) {
                putExtra("data_$k", v)
            }
        }

        val fullScreenPendingIntent = PendingIntent.getActivity(
            context,
            callId.hashCode(),
            fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val acceptIntent = Intent(context, CallActionReceiver::class.java).apply {
            action = ACTION_ACCEPT
            putExtra("call_id", callId)
            putExtra("caller_name", callerName)
            for ((k, v) in payload) {
                putExtra("data_$k", v)
            }
        }
        val acceptPendingIntent = PendingIntent.getBroadcast(
            context,
            (callId + "_accept").hashCode(),
            acceptIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val declineIntent = Intent(context, CallActionReceiver::class.java).apply {
            action = ACTION_DECLINE
            putExtra("call_id", callId)
            putExtra("caller_name", callerName)
            for ((k, v) in payload) {
                putExtra("data_$k", v)
            }
        }
        val declinePendingIntent = PendingIntent.getBroadcast(
            context,
            (callId + "_decline").hashCode(),
            declineIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("$callerName is calling")
            .setContentText("Tap to answer the call")
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setFullScreenIntent(fullScreenPendingIntent, true)
            .addAction(
                NotificationCompat.Action(
                    android.R.drawable.ic_menu_call,
                    "Accept",
                    acceptPendingIntent
                )
            )
            .addAction(
                NotificationCompat.Action(
                    android.R.drawable.ic_menu_close_clear_cancel,
                    "Decline",
                    declinePendingIntent
                )
            )
            .build()
    }

    private fun createChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager =
                context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val channel = NotificationChannel(
                CHANNEL_ID,
                CHANNEL_NAME,
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Incoming call notifications"
                lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
            }
            manager.createNotificationChannel(channel)
        }
    }
}
