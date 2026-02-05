import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

class BatteryOptimizationPrompt extends StatelessWidget {
  const BatteryOptimizationPrompt({super.key});

  static const _batteryChannel =
      MethodChannel('tarteel/student/battery_optimization');

  Future<void> _requestBatteryOptimization() async {
    try {
      await _batteryChannel.invokeMethod('requestIgnoreBatteryOptimizations');
    } catch (e) {
      debugPrint('Error requesting battery optimization: $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Dialog(
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
      ),
      child: Padding(
        padding: const EdgeInsets.all(24.0),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.battery_saver,
              size: 64,
              color: Colors.orange,
            ),
            const SizedBox(height: 16),
            const Text(
              'Enable Call Notifications',
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.bold,
              ),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 16),
            const Text(
              'To receive calls when the app is closed, you need to disable battery optimization for this app.\n\n'
              'This is required for all calling apps (WhatsApp, Telegram, etc.) to work reliably.',
              style: TextStyle(fontSize: 14),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 24),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceEvenly,
              children: [
                TextButton(
                  onPressed: () {
                    Navigator.of(context).pop(false);
                  },
                  child: const Text('Later'),
                ),
                ElevatedButton(
                  onPressed: () async {
                    await _requestBatteryOptimization();
                    if (context.mounted) {
                      Navigator.of(context).pop(true);
                    }
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.green,
                    foregroundColor: Colors.white,
                  ),
                  child: const Text('Enable Now'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
