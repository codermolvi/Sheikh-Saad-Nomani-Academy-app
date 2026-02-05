import 'dart:io';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:window_manager/window_manager.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:screen_retriever/screen_retriever.dart';

/// Service to manage window state persistence and native Windows behavior
/// Makes the app feel like a native Windows application
class WindowStateService with WindowListener {
  static const String _keyWindowX = 'window_x';
  static const String _keyWindowY = 'window_y';
  static const String _keyWindowWidth = 'window_width';
  static const String _keyWindowHeight = 'window_height';
  static const String _keyWindowMaximized = 'window_maximized';
  static const String _keyWindowMinimized = 'window_minimized';

  SharedPreferences? _prefs;
  bool _isInitialized = false;

  /// Initialize the window state service
  Future<void> initialize() async {
    if (_isInitialized) return;

    try {
      _prefs = await SharedPreferences.getInstance();

      // Add this service as a window listener for native window events
      windowManager.addListener(this);

      _isInitialized = true;
      debugPrint('✅ WindowStateService initialized');
    } catch (e) {
      debugPrint('❌ Failed to initialize WindowStateService: $e');
    }
  }

  /// Restore the last saved window state
  Future<void> restoreWindowState() async {
    if (!_isInitialized || _prefs == null) {
      debugPrint('⚠️ WindowStateService not initialized, using defaults');
      return;
    }

    try {
      // Check if window was maximized
      final wasMaximized = _prefs!.getBool(_keyWindowMaximized) ?? false;

      if (wasMaximized) {
        await windowManager.maximize();
        debugPrint('✅ Restored maximized window state');
        return;
      }

      // Get saved position and size
      final x = _prefs!.getDouble(_keyWindowX);
      final y = _prefs!.getDouble(_keyWindowY);
      final width = _prefs!.getDouble(_keyWindowWidth);
      final height = _prefs!.getDouble(_keyWindowHeight);

      // Validate that saved state exists and is reasonable
      if (x != null && y != null && width != null && height != null) {
        // Verify the position is within screen bounds
        if (await _isPositionValid(x, y, width, height)) {
          await windowManager.setSize(Size(width, height));
          await windowManager.setPosition(Offset(x, y));
          debugPrint('✅ Restored window state: ${width}x${height} at ($x, $y)');
        } else {
          debugPrint('⚠️ Saved position is off-screen, centering window');
          await windowManager.center();
        }
      } else {
        debugPrint('ℹ️ No saved window state, using defaults');
      }
    } catch (e) {
      debugPrint('❌ Failed to restore window state: $e');
      // Fallback to centered window
      await windowManager.center();
    }
  }

  /// Check if a window position is valid (within screen bounds)
  Future<bool> _isPositionValid(double x, double y, double width, double height) async {
    try {
      final displays = await screenRetriever.getAllDisplays();

      // Check if the window is at least partially visible on any display
      for (final display in displays) {
        final screenX = display.visiblePosition?.dx ?? 0;
        final screenY = display.visiblePosition?.dy ?? 0;
        final screenWidth = display.size.width;
        final screenHeight = display.size.height;

        // Check if window overlaps with this display
        // Window is valid if at least 100px of it is visible
        if (x + width > screenX + 100 &&
            x < screenX + screenWidth - 100 &&
            y + height > screenY + 100 &&
            y < screenY + screenHeight - 100) {
          return true;
        }
      }

      return false;
    } catch (e) {
      debugPrint('❌ Error validating window position: $e');
      return false;
    }
  }

  /// Save the current window state
  Future<void> saveWindowState() async {
    if (!_isInitialized || _prefs == null) return;

    try {
      final isMaximized = await windowManager.isMaximized();

      await _prefs!.setBool(_keyWindowMaximized, isMaximized);

      // Only save position/size if not maximized
      if (!isMaximized) {
        final position = await windowManager.getPosition();
        final size = await windowManager.getSize();

        await _prefs!.setDouble(_keyWindowX, position.dx);
        await _prefs!.setDouble(_keyWindowY, position.dy);
        await _prefs!.setDouble(_keyWindowWidth, size.width);
        await _prefs!.setDouble(_keyWindowHeight, size.height);

        debugPrint('✅ Saved window state: ${size.width}x${size.height} at (${position.dx}, ${position.dy})');
      } else {
        debugPrint('✅ Saved maximized window state');
      }
    } catch (e) {
      debugPrint('❌ Failed to save window state: $e');
    }
  }

  /// Configure window for native Windows behavior
  Future<void> configureNativeWindowBehavior() async {
    try {
      // Enable native window features
      await windowManager.setPreventClose(false);
      await windowManager.setSkipTaskbar(false);

      // Set window to respect Windows theme (light/dark mode)
      await windowManager.setTitleBarStyle(TitleBarStyle.normal);

      // Enable smooth animations
      await windowManager.setHasShadow(true);

      debugPrint('✅ Native window behavior configured');
    } catch (e) {
      debugPrint('❌ Failed to configure native window behavior: $e');
    }
  }

  /// Reset window to default state (centered, standard size)
  Future<void> resetToDefaults() async {
    try {
      await windowManager.setSize(const Size(1280, 800));
      await windowManager.center();
      await windowManager.setResizable(true);
      await windowManager.setAlwaysOnTop(false);
      await windowManager.setMinimumSize(const Size(1024, 768));

      debugPrint('✅ Window reset to defaults');
    } catch (e) {
      debugPrint('❌ Failed to reset window: $e');
    }
  }

  // WindowListener overrides - automatically save state on window events

  @override
  void onWindowMove() {
    // Save state when user moves the window
    saveWindowState();
  }

  @override
  void onWindowResize() {
    // Save state when user resizes the window
    saveWindowState();
  }

  @override
  void onWindowMaximize() {
    // Save state when user maximizes
    saveWindowState();
  }

  @override
  void onWindowUnmaximize() {
    // Save state when user unmaximizes
    saveWindowState();
  }

  @override
  void onWindowClose() async {
    // Save state before closing
    await saveWindowState();

    // Perform cleanup
    await dispose();
  }

  @override
  void onWindowFocus() {
    // Window gained focus - could be used for auto-refresh
  }

  @override
  void onWindowBlur() {
    // Window lost focus
  }

  @override
  void onWindowMinimize() {
    // Window minimized
  }

  @override
  void onWindowRestore() {
    // Window restored from minimized state
  }

  @override
  void onWindowEnterFullScreen() {
    // Entered fullscreen
  }

  @override
  void onWindowLeaveFullScreen() {
    // Left fullscreen
  }

  /// Cleanup resources
  Future<void> dispose() async {
    try {
      windowManager.removeListener(this);
      debugPrint('✅ WindowStateService disposed');
    } catch (e) {
      debugPrint('❌ Failed to dispose WindowStateService: $e');
    }
  }
}
