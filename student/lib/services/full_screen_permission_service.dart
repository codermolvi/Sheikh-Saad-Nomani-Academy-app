import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'native_call_channel.dart';

class FullScreenPermissionService {
  static const String _permissionAskedKey = 'full_screen_permission_asked';

  /// Check if we should show the permission dialog
  static Future<bool> shouldShowPermissionDialog() async {
    // Only relevant for Android
    if (!Platform.isAndroid) return false;

    final prefs = await SharedPreferences.getInstance();
    final alreadyAsked = prefs.getBool(_permissionAskedKey) ?? false;

    if (alreadyAsked) return false;

    // Check if permission is already granted
    final hasPermission = await NativeCallChannel.canUseFullScreenIntent();
    if (hasPermission) {
      // Mark as asked so we don't show again
      await prefs.setBool(_permissionAskedKey, true);
      return false;
    }

    return true;
  }

  /// Mark that we've asked for permission
  static Future<void> markPermissionAsked() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_permissionAskedKey, true);
  }

  /// Show permission request dialog
  static Future<void> showPermissionDialog(BuildContext context) async {
    if (!Platform.isAndroid) return;

    final shouldShow = await shouldShowPermissionDialog();
    if (!shouldShow) return;

    if (!context.mounted) return;

    final result = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (context) => AlertDialog(
        title: Row(
          children: [
            Icon(
              Icons.phone_in_talk,
              color: Theme.of(context).primaryColor,
              size: 28,
            ),
            const SizedBox(width: 12),
            const Text('Enable Incoming Calls'),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'To receive video calls with full-screen alerts when your phone is locked or the app is in the background, please enable the notification permission.',
              style: TextStyle(fontSize: 15),
            ),
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.blue.shade50,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: Colors.blue.shade200),
              ),
              child: Row(
                children: [
                  Icon(Icons.info_outline, color: Colors.blue.shade700, size: 20),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'This allows full-screen call alerts, just like WhatsApp!',
                      style: TextStyle(
                        fontSize: 13,
                        color: Colors.blue.shade900,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.orange.shade50,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: Colors.orange.shade300),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Steps to enable:',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.bold,
                      color: Colors.orange.shade900,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    '1. Tap "Enable" below\n2. Look for "Appear on top" or "Full screen notifications"\n3. Turn it ON\n4. Press back to return',
                    style: TextStyle(fontSize: 13, color: Colors.orange.shade900),
                  ),
                ],
              ),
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
              backgroundColor: Colors.green,
              foregroundColor: Colors.white,
            ),
            child: const Text('Enable'),
          ),
        ],
      ),
    );

    await markPermissionAsked();

    if (result == true) {
      await NativeCallChannel.requestFullScreenIntentPermission();

      // Give user time to enable in settings, then check again
      await Future.delayed(const Duration(seconds: 2));

      if (context.mounted) {
        _showReturnedFromSettingsDialog(context);
      }
    }
  }

  /// Show confirmation after returning from settings
  static Future<void> _showReturnedFromSettingsDialog(BuildContext context) async {
    await Future.delayed(const Duration(milliseconds: 500));

    if (!context.mounted) return;

    final hasPermission = await NativeCallChannel.canUseFullScreenIntent();

    if (!context.mounted) return;

    if (hasPermission) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Row(
            children: [
              Icon(Icons.check_circle, color: Colors.white),
              SizedBox(width: 12),
              Expanded(
                child: Text('✅ Full-screen calls enabled! You\'re all set.'),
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
                child: Text('Permission not enabled. You can enable it later in Settings.'),
              ),
            ],
          ),
          backgroundColor: Colors.orange,
          duration: const Duration(seconds: 4),
          action: SnackBarAction(
            label: 'Try Again',
            textColor: Colors.white,
            onPressed: () async {
              await NativeCallChannel.requestFullScreenIntentPermission();
            },
          ),
        ),
      );
    }
  }
}
