import 'dart:io';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:window_manager/window_manager.dart';
import 'package:google_fonts/google_fonts.dart';

import 'services/auth_service.dart';
import 'services/webrtc_service.dart';
import 'services/app_config_service.dart';
import 'services/settings_service.dart';
import 'services/students_service.dart';
import 'services/call_history_service.dart';
import 'services/stt_service.dart';
import 'services/audio_capture_service.dart';
import 'services/messages_service.dart';
import 'services/window_state_service.dart';
import 'services/pattern_detection_service_client.dart';
import 'screens/login_screen.dart';
import 'screens/dashboard_screen.dart';

void main() async {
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

  runApp(const TarteelTeacherApp());
}

class TarteelTeacherApp extends StatelessWidget {
  const TarteelTeacherApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        // Window state service (desktop only)
        if (Platform.isWindows || Platform.isLinux || Platform.isMacOS)
          Provider<WindowStateService>(
            create: (_) => WindowStateService(),
          ),

        // Configuration service
        Provider<AppConfigService>(
          create: (_) => AppConfigService(),
        ),

        // Settings service
        ChangeNotifierProvider<SettingsService>(
          create: (_) => SettingsService(),
        ),

        // Authentication service
        ChangeNotifierProvider<AuthService>(
          create: (_) => AuthService(),
        ),

        // Students service
        ChangeNotifierProvider<StudentsService>(
          create: (_) => StudentsService(),
        ),

        // Call history service
        ChangeNotifierProvider<CallHistoryService>(
          create: (_) => CallHistoryService(),
        ),

        // Messages service
        ChangeNotifierProvider<MessagesService>(
          create: (_) => MessagesService(),
        ),

        // WebRTC service
        ChangeNotifierProvider<WebRTCService>(
          create: (_) => WebRTCService(),
        ),

        // Speech-to-Text service
        ChangeNotifierProvider<STTService>(
          create: (_) => STTService(),
        ),

        // Audio Capture service (depends on STTService)
        ChangeNotifierProxyProvider<STTService, AudioCaptureService>(
          create: (context) => AudioCaptureService(
            sttService: context.read<STTService>(),
          ),
          update: (context, sttService, previous) =>
              previous ?? AudioCaptureService(sttService: sttService),
        ),

        // Pattern Detection service - Client-side for Windows (Tesseract OCR + server.js API)
        ChangeNotifierProvider<PatternDetectionServiceClient>(
          create: (_) => PatternDetectionServiceClient(),
        ),
      ],
      child: Consumer<AuthService>(
        builder: (context, auth, _) {
          return MaterialApp(
            title: 'Sheikh Saad Nomani Academy',
            debugShowCheckedModeBanner: false,
            // Optimized for native Windows performance
            theme: ThemeData(
              useMaterial3: true,
              colorScheme: ColorScheme.fromSeed(
                seedColor: const Color(0xFF73390A), // Saad Nomani Academy brown
                brightness: Brightness.light,
              ).copyWith(
                primary: const Color(0xFF73390A),
                secondary: const Color(0xFFDB9E30),
                surface: const Color(0xFFFAF0E0),
                background: const Color(0xFFFAF0E0),
              ),
              scaffoldBackgroundColor: const Color(0xFFFAF0E0),
              textTheme: GoogleFonts.interTextTheme(),
              appBarTheme: AppBarTheme(
                elevation: 0,
                centerTitle: true,
                backgroundColor: const Color(0xFF73390A),
                foregroundColor: Colors.white,
                titleTextStyle: GoogleFonts.inter(
                  fontSize: 20,
                  fontWeight: FontWeight.w600,
                  color: Colors.white,
                ),
              ),
              cardTheme: CardThemeData(
                elevation: 2,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
              elevatedButtonTheme: ElevatedButtonThemeData(
                style: ElevatedButton.styleFrom(
                  elevation: 2,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 24,
                    vertical: 12,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(8),
                  ),
                ),
              ),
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
            home: const AppInitializer(),
          );
        },
      ),
    );
  }
}

/// Widget that handles app initialization and routing
class AppInitializer extends StatefulWidget {
  const AppInitializer({super.key});

  @override
  State<AppInitializer> createState() => _AppInitializerState();
}

class _AppInitializerState extends State<AppInitializer> {
  bool _isInitializing = true;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _initialize();
  }

  Future<void> _initialize() async {
    try {
      // Initialize app config
      final configService = context.read<AppConfigService>();
      await configService.initialize();
      debugPrint('✅ App config initialized');
      await configService.verifySocketHealth();
      debugPrint('✅ Signaling server health check passed');

      // Initialize settings
      final settingsService = context.read<SettingsService>();
      await settingsService.initialize();
      debugPrint('✅ Settings initialized');

      // Check for existing session
      final authService = context.read<AuthService>();
      await authService.checkExistingSession();
      debugPrint('✅ Session check completed');

      // Initialize call history
      final callHistoryService = context.read<CallHistoryService>();
      await callHistoryService.initialize();
      debugPrint('✅ Call history initialized');

      // Link SettingsService to WebRTCService
      final webrtcService = context.read<WebRTCService>();
      webrtcService.setSettingsService(settingsService);
      debugPrint('✅ Settings linked to WebRTC');

      // Configure TURN server for cross-network calls
      webrtcService.configureTurnServer(configService.getTurnConfig());

      // Connect WebRTC if user is logged in
      if (authService.currentUser != null) {
        final configService = context.read<AppConfigService>();
        final socketUrl = configService.getSocketUrl();

        webrtcService.connect(
          authService.currentUser!.uid,
          authService.currentUser!.username,
          socketUrl: socketUrl,
        );
        debugPrint('✅ WebRTC connected for ${authService.currentUser!.username}');
      }

      setState(() {
        _isInitializing = false;
      });
    } catch (e) {
      debugPrint('❌ Initialization error: $e');
      setState(() {
        _isInitializing = false;
        _errorMessage = 'Failed to initialize app: $e';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_isInitializing) {
      return const Scaffold(
        body: Center(
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: 24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                CircularProgressIndicator(),
                SizedBox(height: 16),
                Text(
                  'Initializing Sheikh Saad Nomani Academy...',
                  textAlign: TextAlign.center,
                  maxLines: 2,
                  overflow: TextOverflow.fade,
                ),
              ],
            ),
          ),
        ),
      );
    }

    if (_errorMessage != null) {
      return Scaffold(
        body: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.error_outline, size: 64, color: Colors.red),
              const SizedBox(height: 16),
              Text(
                _errorMessage!,
                textAlign: TextAlign.center,
                style: const TextStyle(color: Colors.red),
              ),
              const SizedBox(height: 24),
              ElevatedButton(
                onPressed: () {
                  setState(() {
                    _isInitializing = true;
                    _errorMessage = null;
                  });
                  _initialize();
                },
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
      );
    }

    // Route based on authentication state
    return Consumer<AuthService>(
      builder: (context, auth, _) {
        if (auth.currentUser != null) {
          return const DashboardScreen();
        } else {
          return const LoginScreen();
        }
      },
    );
  }
}
