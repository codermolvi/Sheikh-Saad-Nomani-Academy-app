import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:http/http.dart' as http;

import '../services/app_config_service.dart';
import 'auth_service.dart';

class PushNotificationService {
  PushNotificationService({
    required this.appConfigService,
    required this.authService,
  });

  final AppConfigService appConfigService;
  final AuthService authService;

  FirebaseMessaging? _messaging;
  final FlutterLocalNotificationsPlugin _localNotifications =
      FlutterLocalNotificationsPlugin();

  AndroidNotificationChannel? _callChannel;
  AndroidNotificationChannel? _defaultChannel;
  bool _initialized = false;
  String? _cachedToken;
  void Function(Map<String, dynamic> data)? _onCallNotificationTap;
  void Function(Map<String, dynamic> data)? _onMessageNotificationTap;
  Map<String, dynamic>? _pendingCallPayload;

  Future<void> initialize() async {
    if (_initialized) return;

    await _setupLocalNotifications();

    // Try to initialize Firebase Messaging if available
    // Firebase Messaging is not fully supported on macOS
    if (!Platform.isMacOS) {
      try {
        _messaging = FirebaseMessaging.instance;
        await _messaging!.setForegroundNotificationPresentationOptions(
          alert: true,
          badge: true,
          sound: true,
        );

        final settings = await _messaging!.requestPermission(
          alert: true,
        announcement: false,
        badge: true,
        carPlay: false,
        criticalAlert: false,
        provisional: false,
        sound: true,
      );

        debugPrint(
            '🔔 Push permission status (student): ${settings.authorizationStatus}');

        FirebaseMessaging.onMessage.listen(_handleForegroundMessage);
        FirebaseMessaging.onMessageOpenedApp.listen(_handleMessageOpenedApp);
        _messaging!.onTokenRefresh.listen((token) {
          _cachedToken = token;
          syncTokenWithServer();
        });

        final token = await _messaging!.getToken();
        if (token != null) {
          _cachedToken = token;
          await syncTokenWithServer();
        }
      } catch (e) {
        debugPrint('⚠️ Firebase Messaging initialization failed: $e');
        debugPrint('ℹ️ Continuing without Firebase Messaging');
      }
    } else {
      debugPrint('🖥️ macOS: Skipping Firebase Messaging (not fully supported)');
    }

    _initialized = true;
  }

  void setNotificationHandlers({
    void Function(Map<String, dynamic> data)? onCallNotificationTap,
    void Function(Map<String, dynamic> data)? onMessageNotificationTap,
  }) {
    _onCallNotificationTap = onCallNotificationTap;
    _onMessageNotificationTap = onMessageNotificationTap;
    if (_pendingCallPayload != null && _onCallNotificationTap != null) {
      _onCallNotificationTap!(_pendingCallPayload!);
      _pendingCallPayload = null;
    }
  }

  void clearNotificationHandlers() {
    _onCallNotificationTap = null;
    _onMessageNotificationTap = null;
  }

  void handleExternalNotification(Map<String, dynamic> data) {
    _handleNotificationPayload(data);
  }

  Future<void> handleInitialMessage() async {
    if (_messaging == null) {
      debugPrint('ℹ️ Firebase Messaging not available, skipping initial message check');
      return;
    }
    final initialMessage = await _messaging!.getInitialMessage();
    if (initialMessage != null) {
      _handleNotificationPayload(initialMessage.data);
    }
  }

  Future<void> syncTokenWithServer() async {
    if (_cachedToken == null) {
      debugPrint('🔔 No FCM token cached yet');
      return;
    }

    final user = authService.currentUser;
    if (user == null) {
      debugPrint('🔔 User not logged in, delaying push registration');
      return;
    }

    final apiBase = appConfigService.getApiBaseUrl();
    final uri = Uri.parse('$apiBase/push/register');

    try {
      final response = await http.post(
        uri,
        headers: const {'Content-Type': 'application/json'},
        body: jsonEncode({
          'userId': user.uid,
          'token': _cachedToken,
          'platform': _currentPlatformLabel(),
          'role': user.role,
          'app': 'student',
        }),
      );

      if (response.statusCode == 200) {
        debugPrint('✅ Registered student push token for ${user.uid}');
        debugPrint('🔐 Student FCM token: $_cachedToken');
      } else {
        debugPrint(
            '⚠️ Failed to register push token: ${response.statusCode} ${response.body}');
      }
    } catch (error) {
      debugPrint('❌ Error registering push token: $error');
    }
  }

  Future<void> _setupLocalNotifications() async {
    const androidSettings =
        AndroidInitializationSettings('@mipmap/ic_launcher');
    final initSettings = InitializationSettings(
      android: androidSettings,
      iOS: const DarwinInitializationSettings(),
      macOS: const DarwinInitializationSettings(),
    );

    await _localNotifications.initialize(
      initSettings,
      onDidReceiveNotificationResponse: (response) {
        if (response.payload == null) return;
        try {
          final data = jsonDecode(response.payload!) as Map<String, dynamic>;
          _handleNotificationPayload(data);
        } catch (e) {
          debugPrint('⚠️ Student: Failed to parse notification payload: $e');
        }
      },
    );

    _callChannel = const AndroidNotificationChannel(
      'incoming-calls',
      'Incoming Calls',
      description: 'Notifications for incoming calls and screenshares',
      importance: Importance.max,
    );

    _defaultChannel = const AndroidNotificationChannel(
      'general-alerts',
      'General Alerts',
      description: 'General messages and announcements',
      importance: Importance.high,
    );

    final androidPlugin =
        _localNotifications.resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin>();
    if (androidPlugin != null) {
      await androidPlugin.createNotificationChannel(_callChannel!);
      await androidPlugin.createNotificationChannel(_defaultChannel!);
    }
  }

  void _handleForegroundMessage(RemoteMessage message) async {
    final data = message.data;
    final isCall = data['type'] == 'call_invite';

    // For call invites, trigger the payload handler for WebRTC signaling
    // but DON'T show any notification - native service will handle it
    if (isCall) {
      debugPrint('📞 Call invite received, triggering WebRTC handler (native shows notification)');
      _handleNotificationPayload(data);
      return; // Native FCM service will show the notification
    }

    // For non-call notifications (messages, etc.), show Flutter notification
    final notification = message.notification;
    final title = notification?.title ?? data['title'] ?? 'Notification';
    final body = notification?.body ?? data['body'] ?? data['content'] ?? '';

    final androidDetails = AndroidNotificationDetails(
      _defaultChannel?.id ?? 'general-alerts',
      _defaultChannel?.name ?? 'General Alerts',
      channelDescription: _defaultChannel?.description,
      importance: Importance.high,
      priority: Priority.high,
      icon: '@mipmap/ic_launcher',
      autoCancel: true,
    );

    const iosDetails = DarwinNotificationDetails();

    await _localNotifications.show(
      message.hashCode,
      title,
      body,
      NotificationDetails(android: androidDetails, iOS: iosDetails),
      payload: jsonEncode(data),
    );
  }

  void _handleMessageOpenedApp(RemoteMessage message) {
    debugPrint('🔔 Notification tapped (student app): ${message.data}');
    _handleNotificationPayload(message.data);
  }

  void _handleNotificationPayload(Map<String, dynamic>? data) {
    if (data == null || data.isEmpty) return;
    final type = data['type'];
    if (type == 'call_invite') {
      if (_onCallNotificationTap != null) {
        _onCallNotificationTap!(data);
      } else {
        _pendingCallPayload = data;
      }
    } else if (type == 'chat_message' || type == 'message') {
      _onMessageNotificationTap?.call(data);
    }
  }

  String _currentPlatformLabel() {
    if (kIsWeb) return 'web';
    if (Platform.isAndroid) return 'android';
    if (Platform.isIOS) return 'ios';
    if (Platform.isMacOS) return 'macos';
    if (Platform.isWindows) return 'windows';
    if (Platform.isLinux) return 'linux';
    return 'unknown';
  }
}
