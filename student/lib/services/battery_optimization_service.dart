import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

class BatteryOptimizationService {
  static const MethodChannel _channel = MethodChannel('tarteel/student/battery_optimization');
  static const String _batteryOptAskedKey = 'battery_optimization_asked';

  /// Check if battery optimization is disabled for this app
  static Future<bool> isIgnoringBatteryOptimizations() async {
    if (!Platform.isAndroid) return true;

    try {
      final result = await _channel.invokeMethod<bool>('isIgnoringBatteryOptimizations');
      return result ?? false;
    } catch (e) {
      debugPrint('⚠️ Error checking battery optimization: $e');
      return false;
    }
  }

  /// Request to disable battery optimization
  static Future<void> requestIgnoreBatteryOptimizations() async {
    if (!Platform.isAndroid) return;

    try {
      await _channel.invokeMethod('requestIgnoreBatteryOptimizations');
    } catch (e) {
      debugPrint('⚠️ Error requesting battery optimization exemption: $e');
    }
  }

  /// Check if we should show the battery optimization dialog
  static Future<bool> shouldShowBatteryOptDialog() async {
    if (!Platform.isAndroid) return false;

    final prefs = await SharedPreferences.getInstance();
    final alreadyAsked = prefs.getBool(_batteryOptAskedKey) ?? false;

    if (alreadyAsked) return false;

    final isIgnoring = await isIgnoringBatteryOptimizations();
    if (isIgnoring) {
      await prefs.setBool(_batteryOptAskedKey, true);
      return false;
    }

    return true;
  }

  /// Mark that we've asked for battery optimization permission
  static Future<void> markBatteryOptAsked() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_batteryOptAskedKey, true);
  }

  /// Show battery optimization permission dialog
  static Future<void> showBatteryOptimizationDialog(BuildContext context) async {
    if (!Platform.isAndroid) return;

    final shouldShow = await shouldShowBatteryOptDialog();
    if (!shouldShow) return;

    if (!context.mounted) return;

    final result = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (context) => AlertDialog(
        title: Row(
          children: [
            Icon(
              Icons.battery_charging_full,
              color: Colors.orange,
              size: 28,
            ),
            const SizedBox(width: 12),
            const Text('Receive Calls Anytime'),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'To ensure you never miss incoming calls, even when your phone is asleep, please disable battery optimization for this app.',
              style: TextStyle(fontSize: 15),
            ),
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.orange.shade50,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: Colors.orange.shade200),
              ),
              child: Row(
                children: [
                  Icon(Icons.info_outline, color: Colors.orange.shade700, size: 20),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'This prevents Android from killing the app in the background.',
                      style: TextStyle(
                        fontSize: 13,
                        color: Colors.orange.shade900,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            const Text(
              'Steps:\n1. Tap "Allow" below\n2. Select "All apps" or find "Tarteel Student"\n3. Tap "Don\'t optimize" or "Allow"',
              style: TextStyle(fontSize: 13, color: Colors.black87),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () {
              Navigator.of(context).pop(false);
            },
            child: const Text('Skip for now'),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.of(context).pop(true);
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: Colors.orange,
              foregroundColor: Colors.white,
            ),
            child: const Text('Allow'),
          ),
        ],
      ),
    );

    await markBatteryOptAsked();

    if (result == true) {
      await requestIgnoreBatteryOptimizations();

      // Give user time to allow, then check again
      await Future.delayed(const Duration(seconds: 2));

      if (context.mounted) {
        _showCompletionFeedback(context);
      }
    }
  }

  /// Show feedback after user returns from settings
  static Future<void> _showCompletionFeedback(BuildContext context) async {
    await Future.delayed(const Duration(milliseconds: 500));

    if (!context.mounted) return;

    final isIgnoring = await isIgnoringBatteryOptimizations();

    if (!context.mounted) return;

    if (isIgnoring) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Row(
            children: [
              Icon(Icons.check_circle, color: Colors.white),
              SizedBox(width: 12),
              Expanded(
                child: Text('✅ Battery optimization disabled! You\'ll receive all calls.'),
              ),
            ],
          ),
          backgroundColor: Colors.green,
          duration: Duration(seconds: 3),
        ),
      );
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: const Row(
            children: [
              Icon(Icons.warning, color: Colors.white),
              SizedBox(width: 12),
              Expanded(
                child: Text('Not allowed. You may miss calls when the app is in background.'),
              ),
            ],
          ),
          backgroundColor: Colors.orange,
          duration: const Duration(seconds: 4),
          action: SnackBarAction(
            label: 'Try Again',
            textColor: Colors.white,
            onPressed: () async {
              await requestIgnoreBatteryOptimizations();
            },
          ),
        ),
      );
    }
  }
}
