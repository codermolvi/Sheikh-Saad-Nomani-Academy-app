import 'package:flutter/services.dart';
import 'package:flutter/foundation.dart';

class NativeCallChannel {
  static const MethodChannel _channel = MethodChannel('tarteel/student/push_intents');

  static void initialize({
    required void Function(Map<String, dynamic>) onCallInvite,
    void Function(Map<String, dynamic>)? onCallAction,
    void Function(Map<String, dynamic>)? onNavigateToCallHistory,
  }) {
    _channel.setMethodCallHandler((call) async {
      if (call.method == 'call_invite') {
        final Map<dynamic, dynamic>? args = call.arguments;
        if (args != null) {
          onCallInvite(Map<String, dynamic>.from(args));
        }
      } else if (call.method == 'call_action') {
        final Map<dynamic, dynamic>? args = call.arguments;
        if (args != null && onCallAction != null) {
          onCallAction(Map<String, dynamic>.from(args));
        }
      } else if (call.method == 'navigate_to_call_history') {
        final Map<dynamic, dynamic>? args = call.arguments;
        if (args != null && onNavigateToCallHistory != null) {
          onNavigateToCallHistory(Map<String, dynamic>.from(args));
        }
      }
    });
  }

  static Future<void> clearIntent() async {
    try {
      await _channel.invokeMethod('clear_intent');
    } catch (_) {}
  }

  /// Check if the app has permission to use full screen intents (Android 12+)
  static Future<bool> canUseFullScreenIntent() async {
    try {
      final result = await _channel.invokeMethod<bool>('canUseFullScreenIntent');
      return result ?? true; // Assume granted if call fails or returns null
    } catch (e) {
      debugPrint('⚠️ Error checking full screen intent permission: $e');
      return true; // Assume granted on error
    }
  }

  /// Request full screen intent permission (Android 12+)
  /// Opens system settings where user can grant the permission
  static Future<void> requestFullScreenIntentPermission() async {
    try {
      await _channel.invokeMethod('requestFullScreenIntentPermission');
    } catch (e) {
      debugPrint('⚠️ Error requesting full screen intent permission: $e');
    }
  }

  /// Check if notifications are fully enabled (including sound, vibration)
  static Future<bool> areNotificationsFullyEnabled() async {
    try {
      final result = await _channel.invokeMethod<bool>('areNotificationsFullyEnabled');
      return result ?? true;
    } catch (e) {
      debugPrint('⚠️ Error checking notification settings: $e');
      return true;
    }
  }

  /// Check if this is a manufacturer that requires manual notification setup
  static Future<bool> isRestrictiveManufacturer() async {
    try {
      final result = await _channel.invokeMethod<bool>('isRestrictiveManufacturer');
      return result ?? false;
    } catch (e) {
      debugPrint('⚠️ Error checking manufacturer: $e');
      return false;
    }
  }

  /// Get user-friendly manufacturer name
  static Future<String> getManufacturerName() async {
    try {
      final result = await _channel.invokeMethod<String>('getManufacturerName');
      return result ?? 'Unknown';
    } catch (e) {
      debugPrint('⚠️ Error getting manufacturer name: $e');
      return 'Unknown';
    }
  }

  /// Get manufacturer-specific setup instructions
  static Future<String> getNotificationSetupInstructions() async {
    try {
      final result = await _channel.invokeMethod<String>('getNotificationSetupInstructions');
      return result ?? 'Please enable notifications in Settings.';
    } catch (e) {
      debugPrint('⚠️ Error getting setup instructions: $e');
      return 'Please enable notifications in Settings.';
    }
  }

  /// Open notification settings page
  static Future<void> openNotificationSettings() async {
    try {
      await _channel.invokeMethod('openNotificationSettings');
    } catch (e) {
      debugPrint('⚠️ Error opening notification settings: $e');
    }
  }

  /// Dismiss the native CallIncomingActivity when call is answered or rejected
  static Future<void> dismissCallActivity(String? callId, {String reason = 'accepted'}) async {
    try {
      await _channel.invokeMethod('dismissCallActivity', {
        'callId': callId,
        'reason': reason,
      });
      debugPrint('✅ Dismissed CallIncomingActivity for call: $callId (reason: $reason)');
    } catch (e) {
      debugPrint('⚠️ Error dismissing call activity: $e');
    }
  }

  /// Set user session for native backend API calls (iOS/macOS)
  static Future<void> setUserSession(String userId, String role) async {
    try {
      await _channel.invokeMethod('setUserSession', {
        'userId': userId,
        'role': role,
      });
      debugPrint('✅ User session set in native code: userId=$userId, role=$role');
    } catch (e) {
      debugPrint('⚠️ Error setting user session: $e');
    }
  }

  /// Clear user session on logout (iOS/macOS)
  static Future<void> clearUserSession() async {
    try {
      await _channel.invokeMethod('clearUserSession');
      debugPrint('✅ User session cleared in native code');
    } catch (e) {
      debugPrint('⚠️ Error clearing user session: $e');
    }
  }
}
