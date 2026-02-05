import 'dart:io';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:window_manager/window_manager.dart';

import 'services/auth_service.dart';
import 'services/firestore_service.dart';
import 'services/webrtc_service.dart';
import 'services/app_config_service.dart';
import 'services/settings_service.dart';
import 'services/push_notification_service.dart';
import 'services/native_call_channel.dart';
import 'services/window_state_service.dart';
import 'screens/login_screen.dart';
import 'screens/dashboard_screen.dart';
import 'screens/device_setup_wizard.dart';
import 'firebase_options.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Helper class to handle navigation to call history from missed call notifications
class CallHistoryNavigationHelper {
  static bool navigateToCallHistory = false;
}

@pragma('vm:entry-point')
Future<void> _firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  if (Firebase.apps.isEmpty) {
    try {
      await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
    } on FirebaseException catch (e) {
      if (e.code != 'duplicate-app') rethrow;
    }
  }

  debugPrint('🔔 (background) message: ${message.messageId}');

  final type = message.data['type'];
  if (type == 'call_invite') {
    // Fallback: show a full-screen call notification from Dart
    // This ensures background/killed state still surfaces the call UI.
    try {
      final plugin = FlutterLocalNotificationsPlugin();
      const androidSettings = AndroidInitializationSettings('@mipmap/ic_launcher');
      const initSettings = InitializationSettings(android: androidSettings);
      await plugin.initialize(initSettings);

      const channel = AndroidNotificationChannel(
        'incoming-calls',
        'Incoming Calls',
        description: 'Notifications for incoming calls and screenshares',
        importance: Importance.max,
      );
      final androidPlugin = plugin.resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin>();
      await androidPlugin?.createNotificationChannel(channel);

      final callerName = message.data['callerName'] ?? 'Teacher';
      final title = '$callerName is calling';
      final body = message.data['body'] ?? 'Tap to answer the call';
      final callId = message.data['callId'] ?? message.messageId ?? 'call';
      final id = callId.hashCode;

      final androidDetails = AndroidNotificationDetails(
        channel.id,
        channel.name,
        channelDescription: channel.description,
        importance: Importance.max,
        priority: Priority.high,
        category: AndroidNotificationCategory.call,
        visibility: NotificationVisibility.public,
        fullScreenIntent: true,
        ongoing: true,
        autoCancel: false,
        icon: '@mipmap/ic_launcher',
      );

      await plugin.show(
        id,
        title,
        body,
        NotificationDetails(android: androidDetails),
        payload: jsonEncode(message.data),
      );
      debugPrint('📞 Call invite - showed full-screen notification from background handler');
    } catch (e) {
      debugPrint('⚠️ Call invite - failed to show background notification: $e');
    }
    return;
  }

  // Handle other message types here if needed
  debugPrint('📬 Non-call message: $type');
}

/// Check and log full screen intent permission status
Future<void> _checkFullScreenIntentPermission() async {
  try {
    final canUse = await NativeCallChannel.canUseFullScreenIntent();
    if (canUse) {
      debugPrint('✅ Full screen intent permission granted');
    } else {
      debugPrint('⚠️ Full screen intent permission NOT granted');
      debugPrint('ℹ️ User can enable it in Settings > Apps > Tarteel Student > Notifications');
    }
  } catch (e) {
    debugPrint('⚠️ Could not check full screen intent permission: $e');
  }
}

/// Check notification settings and log warnings for restrictive manufacturers
Future<void> _checkNotificationSettings() async {
  try {
    final isRestrictive = await NativeCallChannel.isRestrictiveManufacturer();
    if (isRestrictive) {
      final manufacturer = await NativeCallChannel.getManufacturerName();
      debugPrint('📱 Detected restrictive manufacturer: $manufacturer');

      final areNotificationsEnabled = await NativeCallChannel.areNotificationsFullyEnabled();
      if (!areNotificationsEnabled) {
        debugPrint('⚠️ Notifications may not be fully configured');
        debugPrint('ℹ️ User should check notification settings manually');

        // Get setup instructions
        final instructions = await NativeCallChannel.getNotificationSetupInstructions();
        debugPrint('📋 Setup instructions:\n$instructions');
      } else {
        debugPrint('✅ Notifications appear to be configured correctly');
      }
    } else {
      debugPrint('✅ Device manufacturer does not require special notification setup');
    }
  } catch (e) {
    debugPrint('⚠️ Could not check notification settings: $e');
  }
}

void main() async {
  // Wrap everything in try-catch to prevent silent crashes
  try {
    WidgetsFlutterBinding.ensureInitialized();

    // Initialize window manager for desktop platforms with native Windows behavior
    if (Platform.isWindows || Platform.isLinux || Platform.isMacOS) {
      await windowManager.ensureInitialized();

      // Enhanced window options for native Windows feel
      const windowOptions = WindowOptions(
        size: Size(1280, 800),
        minimumSize: Size(1024, 768),
        center: true,
        backgroundColor: Colors.white, // Native Windows background
        skipTaskbar: false,
        titleBarStyle: TitleBarStyle.normal, // Use Windows native title bar
        title: 'Sheikh Saad Nomani Academy',
        windowButtonVisibility: true, // Show native min/max/close buttons
      );

      await windowManager.waitUntilReadyToShow(windowOptions, () async {
        // Initialize window state service
        final windowStateService = WindowStateService();
        await windowStateService.initialize();
        await windowStateService.configureNativeWindowBehavior();

        // Restore previous window position and size for native experience
        await windowStateService.restoreWindowState();

        // Show and focus the window with smooth animation
        await windowManager.show();
        await windowManager.focus();

        debugPrint('✅ Window initialized with native Windows behavior');
      });
    }

    // Skip Firebase initialization on Windows/Desktop platforms
    // Firebase Cloud Messaging is not supported on Windows
    if (Platform.isAndroid || Platform.isIOS) {
      if (Firebase.apps.isEmpty) {
        try {
          await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
          debugPrint('✅ Firebase initialized successfully');
        } on FirebaseException catch (e) {
          if (e.code != 'duplicate-app') rethrow;
        } catch (e) {
          // Catch platform channel errors and continue
          // Firebase might be initialized from native side
          debugPrint('⚠️ Firebase initialization warning: $e');
          debugPrint('ℹ️ Continuing without Firebase initialization from Flutter');
        }
      }
    } else {
      debugPrint('ℹ️ Skipping Firebase initialization on desktop platform');
    }
  } catch (e, stackTrace) {
    debugPrint('❌ Critical error in main(): $e');
    debugPrint('Stack trace: $stackTrace');
    // Continue anyway to show error screen
  }

  // Register background handler for mobile platforms only
  // On Android, native CallFirebaseMessagingService handles call invites
  // This handler will run for other message types or as a backup
  if (Platform.isAndroid || Platform.isIOS) {
    try {
      FirebaseMessaging.onBackgroundMessage(_firebaseMessagingBackgroundHandler);
      debugPrint('✅ Firebase messaging background handler registered');
    } catch (e) {
      debugPrint('⚠️ Could not register Firebase messaging handler: $e');
    }
  }

  debugPrint('📱 Using REST API backend (no Firebase client)');

  // Initialize app config from server
  final appConfigService = AppConfigService();
  try {
    debugPrint('🔧 Initializing app config from server...');
    await appConfigService.initialize();
    debugPrint('✅ App config initialized');
  } catch (e) {
    debugPrint('⚠️ Failed to initialize app config, using defaults: $e');
  }

  // Initialize settings service
  final settingsService = SettingsService();
  debugPrint('⚙️ Initializing settings...');
  await settingsService.initialize();
  debugPrint('✅ Settings initialized');

  // Initialize auth service and check for existing session
  final authService = AuthService();
  debugPrint('🔐 Checking for existing session...');
  await authService.checkExistingSession();
  debugPrint('✅ Auth check complete');

  // Initialize push notifications only on mobile platforms
  PushNotificationService? pushService;
  if (Platform.isAndroid || Platform.isIOS) {
    try {
      pushService = PushNotificationService(
        appConfigService: appConfigService,
        authService: authService,
      );
      await pushService.initialize();
      await pushService.handleInitialMessage();

      // CRITICAL: Re-sync token immediately after initialization
      // This ensures token is registered even after server restarts
      await pushService.syncTokenWithServer();

      // Sync token after auth state changes
      authService.addListener(() {
        pushService?.syncTokenWithServer();
      });
      debugPrint('✅ Push notifications initialized');
    } catch (e) {
      debugPrint('⚠️ Could not initialize push notifications: $e');
    }
  } else {
    debugPrint('ℹ️ Push notifications not supported on desktop platform');
  }

  // Create WebRTC service early so we can handle native call actions
  final webrtcService = WebRTCService();
  final turnConfig = appConfigService.getTurnConfig();
  if (turnConfig != null) {
    webrtcService.configureTurnServer(turnConfig);
  }
  webrtcService.setSettingsService(settingsService);

  // Initialize native call channel only on mobile platforms
  if (Platform.isAndroid || Platform.isIOS) {
    try {
      NativeCallChannel.initialize(
        onCallInvite: (data) {
          pushService?.handleExternalNotification(Map<String, dynamic>.from(data));
          NativeCallChannel.clearIntent();
        },
        onCallAction: (data) {
          // Handle accept/decline from full screen activity or timeout
          final action = data['action'];
          debugPrint('📞 Call action from native: $action');

          if (action == 'decline' || action == 'timeout') {
            // User declined via CallKit or call timed out - reject the call
            // fromNative: true because CallKit already handled the native dismissal
            debugPrint('❌ Rejecting call via WebRTC (from native CallKit)');
            webrtcService.rejectCall(fromNative: true);
          } else if (action == 'accept') {
            // User accepted - trigger call invite handler
            debugPrint('✅ Accepting call via WebRTC');
            pushService?.handleExternalNotification(Map<String, dynamic>.from(data));
          }
        },
        onNavigateToCallHistory: (data) {
          // Handle missed call notification tap
          debugPrint('📞 User tapped missed call notification: ${data['callId']}');
          // Set a flag to navigate to call history when app opens
          CallHistoryNavigationHelper.navigateToCallHistory = true;
        },
      );

      // Check full screen intent permission (Android 12+)
      _checkFullScreenIntentPermission();

      // Check notification settings for restrictive manufacturers
      _checkNotificationSettings();

      debugPrint('✅ Native call channel initialized');
    } catch (e) {
      debugPrint('⚠️ Could not initialize native call channel: $e');
    }
  } else {
    debugPrint('ℹ️ Native call channel not supported on desktop platform');
  }

  runApp(TarteelStudentApp(
    appConfigService: appConfigService,
    settingsService: settingsService,
    authService: authService,
    pushNotificationService: pushService,
    webrtcService: webrtcService,
  ));
}

class TarteelStudentApp extends StatelessWidget {
  final AppConfigService appConfigService;
  final SettingsService settingsService;
  final AuthService authService;
  final PushNotificationService? pushNotificationService;
  final WebRTCService webrtcService;

  // Cannot use const because services are runtime values
  TarteelStudentApp({
    super.key,
    required this.appConfigService,
    required this.settingsService,
    required this.authService,
    this.pushNotificationService,
    required this.webrtcService,
  });

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        // Window state service (desktop only)
        if (Platform.isWindows || Platform.isLinux || Platform.isMacOS)
          Provider<WindowStateService>(
            create: (_) => WindowStateService(),
          ),
        Provider<AppConfigService>.value(value: appConfigService),
        ChangeNotifierProvider<SettingsService>.value(value: settingsService),
        ChangeNotifierProvider<AuthService>.value(value: authService),
        ChangeNotifierProvider(create: (_) => FirestoreService()),
        if (pushNotificationService != null)
          Provider<PushNotificationService>.value(value: pushNotificationService!),
        ChangeNotifierProvider<WebRTCService>.value(value: webrtcService),
      ],
      child: MaterialApp(
            title: 'Sheikh Saad Nomani Academy',
        debugShowCheckedModeBanner: false,
        // Optimized for native Windows performance
        theme: ThemeData(
          useMaterial3: true,
          colorScheme: ColorScheme.fromSeed(
            seedColor: const Color(0xFF73390A),
            brightness: Brightness.light,
          ).copyWith(
            primary: const Color(0xFF73390A),
            secondary: const Color(0xFFDB9E30),
            surface: const Color(0xFFFAF0E0),
            background: const Color(0xFFFAF0E0),
          ),
          scaffoldBackgroundColor: const Color(0xFFFAF0E0),
          appBarTheme: const AppBarTheme(
            backgroundColor: Color(0xFF73390A),
            foregroundColor: Colors.white,
            elevation: 0,
            centerTitle: false,
          ),
          fontFamily: 'Inter',
          // Platform-specific optimizations
          visualDensity: VisualDensity.adaptivePlatformDensity,
          splashFactory: InkRipple.splashFactory, // Smooth ripple effect
          pageTransitionsTheme: const PageTransitionsTheme(
            builders: {
              // Smooth native-like transitions
              TargetPlatform.windows: FadeUpwardsPageTransitionsBuilder(),
              TargetPlatform.linux: FadeUpwardsPageTransitionsBuilder(),
              TargetPlatform.macOS: CupertinoPageTransitionsBuilder(),
            },
          ),
        ),
        // Smooth scrolling behavior like native Windows apps
        scrollBehavior: const MaterialScrollBehavior().copyWith(
          scrollbars: true, // Show scrollbars like Windows apps
          physics: const BouncingScrollPhysics(), // Smooth bounce effect
        ),
        home: const AuthWrapper(),
      ),
    );
  }
}

/// Determines which screen to show based on auth state
class AuthWrapper extends StatefulWidget {
  const AuthWrapper({super.key});

  @override
  State<AuthWrapper> createState() => _AuthWrapperState();
}

class _AuthWrapperState extends State<AuthWrapper> {
  static const String _setupWizardCompletedKey = 'setup_wizard_completed';
  bool _setupWizardCompleted = false;
  bool _isCheckingWizardStatus = true;

  @override
  void initState() {
    super.initState();
    _checkSetupWizardStatus();
  }

  Future<void> _checkSetupWizardStatus() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final completed = prefs.getBool(_setupWizardCompletedKey) ?? false;
      setState(() {
        _setupWizardCompleted = completed;
        _isCheckingWizardStatus = false;
      });
    } catch (e) {
      debugPrint('⚠️ Failed to check setup wizard status: $e');
      setState(() {
        _setupWizardCompleted = true; // Skip wizard on error
        _isCheckingWizardStatus = false;
      });
    }
  }

  Future<void> _markSetupWizardComplete() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(_setupWizardCompletedKey, true);
      setState(() {
        _setupWizardCompleted = true;
      });
    } catch (e) {
      debugPrint('⚠️ Failed to mark setup wizard as complete: $e');
      setState(() {
        _setupWizardCompleted = true;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final authService = Provider.of<AuthService>(context);

    if (authService.isLoading || _isCheckingWizardStatus) {
      debugPrint('🎨 Showing: SplashScreen');
      return const SplashScreen();
    }

    if (authService.currentUser != null) {
      // Show setup wizard on first launch for restrictive manufacturers
      if (!_setupWizardCompleted) {
        debugPrint('🎨 Showing: DeviceSetupWizard');
        return DeviceSetupWizard(
          onComplete: _markSetupWizardComplete,
        );
      }
      debugPrint('🎨 Showing: DashboardScreen');
      return const DashboardScreen();
    }

    debugPrint('🎨 Showing: LoginScreen');
    return const LoginScreen();
  }
}

/// Splash screen shown while initializing auth and loading data
class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.of(context).size;
    final isSmall = size.width < 360;
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              Color(0xFF73390A),
              Color(0xFF8B4A0F),
            ],
          ),
        ),
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  // Logo
                  Container(
                    padding: const EdgeInsets.all(24),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(24),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withOpacity(0.1),
                          blurRadius: 20,
                          offset: const Offset(0, 10),
                        ),
                      ],
                    ),
                    child: Image.asset(
                      'assets/images/logo.png',
                      height: 80,
                      width: 80,
                      errorBuilder: (_, __, ___) => const Icon(
                        Icons.school,
                        size: 80,
                        color: Color(0xFF73390A),
                      ),
                    ),
                  ),
                  const SizedBox(height: 32),
                  // App Name
                  Text(
                    'Sheikh Saad Nomani Academy',
                    style: TextStyle(
                      fontSize: isSmall ? 24 : 32,
                      fontWeight: FontWeight.bold,
                      color: Colors.white,
                      letterSpacing: 1.2,
                    ),
                    textAlign: TextAlign.center,
                    maxLines: 2,
                    softWrap: true,
                    overflow: TextOverflow.fade,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Student Portal',
                    style: TextStyle(
                      fontSize: isSmall ? 16 : 18,
                      color: Colors.white.withOpacity(0.9),
                      letterSpacing: 0.5,
                    ),
                    textAlign: TextAlign.center,
                    maxLines: 1,
                    overflow: TextOverflow.fade,
                  ),
                  const SizedBox(height: 48),
                  // Loading indicator
                  const SizedBox(
                    width: 48,
                    height: 48,
                    child: CircularProgressIndicator(
                      color: Colors.white,
                      strokeWidth: 3,
                    ),
                  ),
                  const SizedBox(height: 24),
                  Text(
                    'Initializing...',
                    style: TextStyle(
                      fontSize: 14,
                      color: Colors.white.withOpacity(0.8),
                    ),
                    textAlign: TextAlign.center,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
