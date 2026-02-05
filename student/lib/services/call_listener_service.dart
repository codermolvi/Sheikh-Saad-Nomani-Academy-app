import 'package:flutter/services.dart';
import 'package:flutter/foundation.dart';

/// Service that manages the persistent foreground service that keeps
/// the app alive to receive incoming calls even when the app is "closed".
///
/// This solves the Android "force-stop" problem where FCM messages
/// cannot wake up a killed app.
class CallListenerService {
  static const _channel = MethodChannel('tarteel/student/push_intents');

  /// Start the persistent call listener service.
  /// This should be called when the user logs in.
  static Future<void> start() async {
    try {
      await _channel.invokeMethod('startCallListener');
      debugPrint('📞 Call listener service started');
    } catch (e) {
      debugPrint('❌ Failed to start call listener service: $e');
    }
  }

  /// Stop the persistent call listener service.
  /// This should be called when the user logs out.
  static Future<void> stop() async {
    try {
      await _channel.invokeMethod('stopCallListener');
      debugPrint('📞 Call listener service stopped');
    } catch (e) {
      debugPrint('❌ Failed to stop call listener service: $e');
    }
  }
}
