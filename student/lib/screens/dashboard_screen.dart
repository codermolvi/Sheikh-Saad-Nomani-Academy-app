import 'dart:io' show Platform;

import 'package:flutter/material.dart';
import 'package:window_manager/window_manager.dart';
import 'package:provider/provider.dart';
import '../services/auth_service.dart';
import '../services/firestore_service.dart';
import '../services/webrtc_service.dart';
import '../services/app_config_service.dart';
import '../widgets/modern_stat_card.dart';
import '../widgets/modern_teacher_card.dart';
import 'messages_screen.dart';
import 'call_logs_screen.dart';
import 'support_screen.dart';
import '../widgets/incoming_call_dialog.dart';
import '../widgets/video_call_screen.dart';
import '../services/push_notification_service.dart';
import 'fullscreen_incoming_call.dart';
import '../main.dart'; // For CallHistoryNavigationHelper

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();

  /// Navigate to call history tab (index 2)
  static void navigateToCallHistory(BuildContext context) {
    final state = context.findAncestorStateOfType<_DashboardScreenState>();
    state?._navigateToTab(2);
  }
}

class _DashboardScreenState extends State<DashboardScreen>
    with WidgetsBindingObserver {
  int _selectedIndex = 0;

  late final List<Widget> _screens = [
    const TeachersListScreen(),
    const MessagesScreen(),
    const CallLogsScreen(),
  ];

  AuthService? _authService;
  FirestoreService? _firestoreService;
  WebRTCService? _webrtcService;
  AppConfigService? _appConfigService;
  PushNotificationService? _pushNotificationService;

  bool _webRtcInitialized = false;
  bool _isVideoCallScreenOpen = false;
  bool _isIncomingCallDialogVisible = false;
  bool _accountDisabledDialogVisible = false;
  bool _notificationHandlersBound = false;
  bool _fullScreenCallVisible = false;
  BuildContext? _incomingDialogContext;
  Map<String, dynamic>? _pendingCallData; // Store call data when WebRTC not ready

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _authService ??= Provider.of<AuthService>(context, listen: false);
    _firestoreService ??= Provider.of<FirestoreService>(context, listen: false);
    _webrtcService ??= Provider.of<WebRTCService>(context, listen: false);
    _appConfigService ??= Provider.of<AppConfigService>(context, listen: false);

    // PushNotificationService is only available on mobile platforms
    if (_pushNotificationService == null) {
      try {
        _pushNotificationService =
            Provider.of<PushNotificationService>(context, listen: false);
      } catch (e) {
        // Service not available (desktop platform or initialization failed)
        debugPrint('ℹ️ PushNotificationService not available: $e');
      }
    }

    if (!_webRtcInitialized) {
      _webRtcInitialized = true;
      _initializeWebRTC();
    }

    if (!_notificationHandlersBound && _pushNotificationService != null) {
      _bindNotificationHandlers();
    }

    // Check if we should navigate to call history from missed call notification
    _checkCallHistoryNavigation();
  }

  void _checkCallHistoryNavigation() {
    // Import the helper class from main.dart
    if (CallHistoryNavigationHelper.navigateToCallHistory) {
      CallHistoryNavigationHelper.navigateToCallHistory = false; // Reset flag
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          _navigateToTab(2); // Navigate to call history tab
        }
      });
    }
  }

  void _navigateToTab(int index) {
    if (mounted && index >= 0 && index < _screens.length) {
      setState(() {
        _selectedIndex = index;
      });
    }
  }

  void _bindNotificationHandlers() {
    final pushService = _pushNotificationService;
    if (pushService == null) return;
    pushService.setNotificationHandlers(
      onCallNotificationTap: (data) {
        if (!mounted) return;

        setState(() {
          _selectedIndex = 0;
        });

        // If WebRTC is connected, it will receive the offer via Socket.IO
        // If NOT connected (app just started from killed state), save the data
        final webrtc = _webrtcService;
        if (webrtc == null || !webrtc.isConnected) {
          debugPrint('📞 App opened from call notification (killed state) - saving call data');
          debugPrint('📞 Call data: $data');
          _pendingCallData = data;
        } else {
          debugPrint('📞 App opened from call notification (background) - WebRTC will handle');
        }
      },
      onMessageNotificationTap: (_) {
        if (!mounted) return;
        setState(() {
          _selectedIndex = 1; // Messages tab
        });
      },
    );
    _notificationHandlersBound = true;
  }

  Future<void> _handleSignOut() async {
    const brand = Color(0xFF73390A);

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
        ),
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: brand.withOpacity(0.1),
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Icon(
                Icons.logout,
                color: brand,
                size: 24,
              ),
            ),
            const SizedBox(width: 12),
            const Text(
              'Sign Out',
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
        content: const Text(
          'Are you sure you want to sign out?',
          style: TextStyle(fontSize: 16),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            style: TextButton.styleFrom(
              foregroundColor: Colors.grey[700],
            ),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            style: FilledButton.styleFrom(
              backgroundColor: brand,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(8),
              ),
            ),
            child: const Text('Sign Out'),
          ),
        ],
      ),
    );

    if (confirmed == true && mounted) {
      // Disconnect WebRTC before signing out
      final webrtc = _webrtcService;
      if (webrtc != null) {
        webrtc.disconnect();
      }

      // Sign out
      await _authService?.signOut();
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    super.didChangeAppLifecycleState(state);

    final authService = _authService;
    final firestoreService = _firestoreService;

    if (authService?.currentUser == null || firestoreService == null) {
      return;
    }

    final userId = authService!.currentUser!.uid;

    switch (state) {
      case AppLifecycleState.resumed:
        // App came to foreground - set online
        debugPrint('📱 App resumed - setting student online');
        firestoreService.setOnlineStatus(userId, true);
        break;
      case AppLifecycleState.paused:
        // App actually minimized or sent to background - set offline
        debugPrint('📱 App paused (minimized) - setting student offline');
        firestoreService.setOnlineStatus(userId, false);
        break;
      case AppLifecycleState.detached:
        // App is being closed/terminated - set offline
        debugPrint('📱 App detached (closing) - setting student offline');
        firestoreService.setOnlineStatus(userId, false);
        break;
      case AppLifecycleState.inactive:
      case AppLifecycleState.hidden:
        // Just lost focus (clicked outside window) - stay online
        debugPrint('📱 App inactive/hidden (lost focus) - staying online');
        break;
    }
  }

  void _initializeWebRTC() {
    final authService = _authService;
    final webrtcService = _webrtcService;
    final appConfigService = _appConfigService;
    final firestoreService = _firestoreService;

    if (authService == null ||
        webrtcService == null ||
        appConfigService == null) {
      return;
    }

    if (authService.currentUser != null) {
      final socketUrl = appConfigService.getSocketUrl();

      debugPrint('🔌 Connecting to socket: $socketUrl');

      webrtcService.connect(
        authService.currentUser!.uid,
        authService.userName,
        socketUrl: socketUrl,
      );

      webrtcService.setAccountDisabledHandler((message) {
        _handleAccountDisabled(message);
      });

      firestoreService?.setOnlineStatus(authService.currentUser!.uid, true);
    }

    webrtcService.addListener(_handleWebRTCChanges);

    // Check for pending call data after a short delay to ensure connection is established
    Future.delayed(const Duration(seconds: 2), () {
      _checkPendingCallData();
    });
  }

  void _checkPendingCallData() {
    if (_pendingCallData == null || !mounted) return;

    final webrtc = _webrtcService;
    if (webrtc == null || !webrtc.isConnected) {
      debugPrint('⏳ WebRTC not connected yet, will retry pending call check');
      // Retry after another second
      Future.delayed(const Duration(seconds: 1), _checkPendingCallData);
      return;
    }

    final callData = _pendingCallData!;
    debugPrint('✅ WebRTC connected - processing pending call: $callData');

    // Manually set the caller info to trigger the incoming call dialog
    final callId = callData['callId']?.toString();
    final callerName = callData['callerName']?.toString() ?? 'Teacher';
    final mode = callData['mode']?.toString() ?? 'video';

    if (callId != null) {
      debugPrint('📞 Manually triggering incoming call dialog for: $callId');

      // Manually set caller info in WebRTC service
      webrtc.setManualCallerInfo({
        'callId': callId,
        'callerName': callerName,
        'callerId': callData['callerId'] ?? '',
        'recipientId': webrtc.userId ?? '',
        'mediaMode': mode,
      });

      // Clear pending data
      _pendingCallData = null;
    }
  }

  void _handleWebRTCChanges() {
    final webrtcService = _webrtcService;
    if (webrtcService == null) {
      return;
    }

    final hasIncomingCall =
        webrtcService.callerInfo != null && !webrtcService.isInCall;

    if (hasIncomingCall && !_isIncomingCallDialogVisible && !_fullScreenCallVisible) {
      debugPrint('📞 Showing incoming call dialog');
      _showIncomingCallDialog();
    } else if (!hasIncomingCall && _isIncomingCallDialogVisible) {
      debugPrint('📞 Call ended - dismissing dialog (callerInfo: ${webrtcService.callerInfo}, isInCall: ${webrtcService.isInCall})');
      _dismissIncomingCallDialog();
    }

    if (webrtcService.isInCall && !_isVideoCallScreenOpen) {
      _isVideoCallScreenOpen = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        Navigator.of(context)
            .push(
          MaterialPageRoute(
            builder: (context) => const VideoCallScreen(),
            fullscreenDialog: true,
          ),
        )
            .whenComplete(() {
          _isVideoCallScreenOpen = false;
        });
      });
    } else if (!webrtcService.isInCall && _isVideoCallScreenOpen) {
      _isVideoCallScreenOpen = false;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        if (Navigator.of(context).canPop()) {
          Navigator.of(context).pop();
        }
      });
    }
  }

  void _showIncomingCallDialog() {
    if (_isIncomingCallDialogVisible) {
      return;
    }
    _bringWindowToFrontIfDesktop();
    _isIncomingCallDialogVisible = true;
    _incomingDialogContext = context; // Save context for dismissal
    showDialog(
      context: context,
      barrierDismissible: false,
      useRootNavigator: true,
      builder: (dialogContext) => const IncomingCallDialog(),
    ).whenComplete(() {
      _isIncomingCallDialogVisible = false;
      _incomingDialogContext = null;
    });
  }

  void _showFullScreenCallInvite(Map<String, dynamic> data) {
    if (_fullScreenCallVisible || !mounted) {
      return;
    }
    final callId = data['callId']?.toString();
    if (callId == null) {
      return;
    }
    final callerName = data['callerName']?.toString() ?? 'Teacher';
    final mediaMode = data['mode']?.toString() ?? 'video';

    _fullScreenCallVisible = true;
    Navigator.of(context, rootNavigator: true)
        .push(
          MaterialPageRoute(
            builder: (_) => FullScreenIncomingCall(
              callId: callId,
              callerName: callerName,
              mediaMode: mediaMode,
            ),
          ),
        )
        .whenComplete(() {
      if (mounted) {
        setState(() {
          _fullScreenCallVisible = false;
        });
        _clearAlwaysOnTopIfDesktop();
      }
    });
  }

  void _dismissIncomingCallDialog() {
    debugPrint('📞 Attempting to dismiss incoming call dialog...');
    if (!_isIncomingCallDialogVisible) {
      debugPrint('⚠️ Dialog not visible, skipping dismissal');
      return;
    }
    if (_incomingDialogContext == null) {
      debugPrint('⚠️ Dialog context is null, skipping dismissal');
      return;
    }
    if (mounted) {
      debugPrint('✅ Dismissing incoming call dialog');
      Navigator.of(_incomingDialogContext!, rootNavigator: true).pop();
      _isIncomingCallDialogVisible = false;
      _incomingDialogContext = null;
      _clearAlwaysOnTopIfDesktop();
    } else {
      debugPrint('⚠️ Widget not mounted, cannot dismiss dialog');
    }
  }

  bool _isDesktopPlatform() {
    return Platform.isWindows || Platform.isLinux || Platform.isMacOS;
  }

  Future<void> _bringWindowToFrontIfDesktop() async {
    if (!_isDesktopPlatform()) {
      return;
    }
    try {
      await windowManager.show();
      await windowManager.focus();
      await windowManager.setAlwaysOnTop(true);
    } catch (e) {
      debugPrint('⚠️ Failed to bring window to front: $e');
    }
  }

  Future<void> _clearAlwaysOnTopIfDesktop() async {
    if (!_isDesktopPlatform()) {
      return;
    }
    try {
      await windowManager.setAlwaysOnTop(false);
    } catch (e) {
      debugPrint('⚠️ Failed to clear always-on-top: $e');
    }
  }

  Future<void> _handleAccountDisabled(String message) async {
    if (_accountDisabledDialogVisible) {
      return;
    }

    _accountDisabledDialogVisible = true;

    _webrtcService?.disconnect();
    final authService =
        _authService ?? Provider.of<AuthService>(context, listen: false);
    await authService.handleForcedDisable(message);

    if (!mounted) {
      _accountDisabledDialogVisible = false;
      return;
    }

    if (_isIncomingCallDialogVisible) {
      Navigator.of(context, rootNavigator: true).maybePop();
      _isIncomingCallDialogVisible = false;
    }

    await showDialog(
      context: context,
      barrierDismissible: false,
      builder: (context) {
        return AlertDialog(
          title: const Text('Account Disabled'),
          content: Text(message),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(context).pop(),
              child: const Text('OK'),
            ),
          ],
        );
      },
    );

    _accountDisabledDialogVisible = false;
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _webrtcService?.removeListener(_handleWebRTCChanges);
    _webrtcService?.clearAccountDisabledHandler();
    _pushNotificationService?.clearNotificationHandlers();

    final authService = _authService;
    final firestoreService = _firestoreService;
    if (authService?.currentUser != null && firestoreService != null) {
      firestoreService.setOnlineStatus(authService!.currentUser!.uid, false);
    }

    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_selectedIndex > 2) {
      _selectedIndex = 0;
    }
    return LayoutBuilder(
      builder: (context, constraints) {
        final isDesktop = constraints.maxWidth > 800;

        if (isDesktop) {
          return _buildDesktopLayout();
        } else {
          return _buildMobileLayout();
        }
      },
    );
  }

  Widget _buildDesktopLayout() {
    final authService = Provider.of<AuthService>(context, listen: false);
    final userName = authService.userName;

    return Scaffold(
      body: Row(
        children: [
          // Side Navigation Rail
          NavigationRail(
            selectedIndex: _selectedIndex,
            onDestinationSelected: (index) {
              setState(() {
                _selectedIndex = index;
              });
            },
            extended: MediaQuery.of(context).size.width > 1200,
            minExtendedWidth: 220,
            backgroundColor: Colors.white,
            leading: Padding(
              padding: const EdgeInsets.symmetric(vertical: 16),
              child: Column(
                children: [
                  Image.asset(
                    'assets/images/logo.png',
                    height: 48,
                    width: 48,
                    errorBuilder: (_, __, ___) => const Icon(
                      Icons.school,
                      size: 48,
                      color: Color(0xFF73390A),
                    ),
                  ),
                  // Logo only - no text
                ],
              ),
            ),
            trailing: Expanded(
              child: Align(
                alignment: Alignment.bottomCenter,
                child: Padding(
                  padding: const EdgeInsets.only(bottom: 16),
                  child: IconButton(
                    icon: const Icon(Icons.logout),
                    tooltip: 'Sign Out',
                    onPressed: _handleSignOut,
                  ),
                ),
              ),
            ),
            destinations: const [
              NavigationRailDestination(
                icon: Icon(Icons.dashboard_outlined),
                selectedIcon: Icon(Icons.dashboard),
                label: Text('Dashboard'),
              ),
              NavigationRailDestination(
                icon: Icon(Icons.message_outlined),
                selectedIcon: Icon(Icons.message),
                label: Text('Messages'),
              ),
              NavigationRailDestination(
                icon: Icon(Icons.history_outlined),
                selectedIcon: Icon(Icons.history),
                label: Text('Calls'),
              ),
              NavigationRailDestination(
                icon: Icon(Icons.support_agent_outlined),
                selectedIcon: Icon(Icons.support_agent),
                label: Text('Support'),
              ),
            ],
          ),
          const VerticalDivider(thickness: 1, width: 1),
          // Main Content
          Expanded(
            child: Container(
              color: const Color(0xFFF8FAFF),
              child: Column(
                children: [
                  _buildDesktopAppBar(userName),
                  Expanded(child: _screens[_selectedIndex]),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildDesktopAppBar(String userName) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
      decoration: BoxDecoration(
        color: Colors.white,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.05),
            blurRadius: 10,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Row(
        children: [
          Text(
            _getPageTitle(),
            style: const TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: Color(0xFF1F2937),
            ),
          ),
          const Spacer(),
          Text(
            'Welcome, $userName',
            style: TextStyle(
              fontSize: 14,
              color: Colors.grey.shade600,
            ),
          ),
          const SizedBox(width: 16),
          CircleAvatar(
            backgroundColor: const Color(0xFF73390A),
            child: Text(
              userName.isNotEmpty ? userName[0].toUpperCase() : 'S',
              style: const TextStyle(
                  color: Colors.white, fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }

  String _getPageTitle() {
    switch (_selectedIndex) {
      case 0:
        return 'Dashboard';
      case 1:
        return 'Messages';
      case 2:
        return 'Call History';
      default:
        return 'Dashboard';
    }
  }

  Widget _buildMobileLayout() {
    return Scaffold(
      appBar: PreferredSize(
        preferredSize: const Size.fromHeight(80),
        child: Container(
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [
                Color(0xFF73390A),
                Color(0xFFDB9E30),
              ],
            ),
          ),
          child: SafeArea(
            child: Container(
              height: 80,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Stack(
                children: [
                  Center(
                    child: Image.asset(
                      'assets/images/logo.png',
                      height: 40,
                      width: 40,
                    ),
                  ),
                  Align(
                    alignment: Alignment.centerRight,
                    child: IconButton(
                      icon: const Icon(Icons.logout, color: Colors.white),
                      tooltip: 'Sign Out',
                      onPressed: _handleSignOut,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
      body: _screens[_selectedIndex],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _selectedIndex,
        onDestinationSelected: (index) {
          setState(() {
            _selectedIndex = index;
          });
        },
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.dashboard_outlined),
            selectedIcon: Icon(Icons.dashboard),
            label: 'Dashboard',
          ),
          NavigationDestination(
            icon: Icon(Icons.message_outlined),
            selectedIcon: Icon(Icons.message),
            label: 'Messages',
          ),
          NavigationDestination(
            icon: Icon(Icons.history),
            selectedIcon: Icon(Icons.history),
            label: 'Calls',
          ),
        ],
      ),
    );
  }
}

/// Home Dashboard Tab
class TeachersListScreen extends StatefulWidget {
  const TeachersListScreen({super.key});

  @override
  State<TeachersListScreen> createState() => _TeachersListScreenState();
}

class _TeachersListScreenState extends State<TeachersListScreen>
    with AutomaticKeepAliveClientMixin {
  String? _assignedTeacherId;
  int _totalClasses = 0;
  int _classesThisWeek = 0;
  int _classesThisMonth = 0;
  int _newMessages = 0;
  int _successRate = 0;
  bool _isLoading = true;
  bool _isCacheLoaded = false; // Cache flag

  // Cache streams to prevent re-subscription on every rebuild
  Stream<Map<String, dynamic>?>? _teacherStream;
  Stream<List<Map<String, dynamic>>>? _scheduleStream;

  @override
  bool get wantKeepAlive => true; // Keep state alive when switching tabs

  @override
  void initState() {
    super.initState();
    // Load data only if not cached
    if (!_isCacheLoaded) {
      debugPrint('📊 Dashboard: Loading data (not cached)');
      _loadDashboardData();
    } else {
      debugPrint('📦 Dashboard: Using cached data');
      _isLoading = false;
    }
  }

  Future<void> _loadDashboardData() async {
    // Skip loading if data is already cached
    if (_isCacheLoaded) {
      debugPrint('📦 Using cached dashboard data');
      setState(() => _isLoading = false);
      return;
    }

    debugPrint('🔄 Loading dashboard data...');
    if (mounted) {
      setState(() => _isLoading = true);
    }

    // Wait for auth to be ready
    final authService = Provider.of<AuthService>(context, listen: false);
    if (authService.currentUser == null) {
      debugPrint('⚠️ No authenticated user, skipping data load');
      if (mounted) {
        setState(() => _isLoading = false);
      }
      return;
    }

    debugPrint('👤 User authenticated: ${authService.currentUser!.uid}');

    await Future.wait([
      _loadTeacherInfo(),
      _loadCallStats(),
      _loadMessageCount(),
    ]);
    if (mounted) {
      setState(() {
        _isLoading = false;
        _isCacheLoaded = true; // Mark data as cached
      });
    }
    debugPrint('💾 Dashboard data cached successfully');
  }

  Future<void> _loadTeacherInfo() async {
    final authService = Provider.of<AuthService>(context, listen: false);
    final firestoreService =
        Provider.of<FirestoreService>(context, listen: false);

    if (authService.currentUser != null) {
      // Get student info to find their assigned teacher
      final studentDoc =
          await firestoreService.getStudentById(authService.currentUser!.uid);
      if (studentDoc != null && studentDoc['assignedTeacher'] != null) {
        final teacherId = studentDoc['assignedTeacher'] as String;
        if (mounted) {
          setState(() {
            _assignedTeacherId = teacherId;
            // Cache the teacher stream to prevent re-subscription
            _teacherStream = firestoreService
                .getTeacherStream(teacherId)
                .asBroadcastStream();
            debugPrint('📡 Cached teacher stream for: $teacherId');
          });
        }
      }

      // Also cache the schedule stream
      final now = DateTime.now();
      final startOfDay = DateTime(now.year, now.month, now.day);
      final endOfDay = startOfDay.add(const Duration(days: 1));
      _scheduleStream = firestoreService
          .getScheduledClasses(
              authService.currentUser!.uid, startOfDay, endOfDay)
          .asBroadcastStream();
      debugPrint('📡 Cached schedule stream');
    }
  }

  Future<void> _loadCallStats() async {
    final authService = Provider.of<AuthService>(context, listen: false);
    final firestoreService =
        Provider.of<FirestoreService>(context, listen: false);

    if (authService.currentUser != null) {
      final calls = await firestoreService
          .getCallLogsAsList(authService.currentUser!.uid);

      final now = DateTime.now();

      // Calculate start of week (Monday)
      final weekStart = DateTime(
        now.year,
        now.month,
        now.day - (now.weekday - 1), // Monday is day 1
        0, 0, 0,
      );

      // Calculate start of month
      final monthStart = DateTime(now.year, now.month, 1, 0, 0, 0);

      int totalCalls = calls.length;
      int weekCalls = 0;
      int monthCalls = 0;
      int completedCalls = 0;

      for (var call in calls) {
        final callDate = call['startTime'] as DateTime?;
        if (callDate != null) {
          if (callDate.isAfter(weekStart) ||
              callDate.isAtSameMomentAs(weekStart)) {
            weekCalls++;
          }
          if (callDate.isAfter(monthStart) ||
              callDate.isAtSameMomentAs(monthStart)) {
            monthCalls++;
          }
        }

        // Success rate: calls with status 'completed' or 'ended'
        final status = call['status'] as String?;
        if (status == 'completed' || status == 'ended') {
          completedCalls++;
        }
      }

      if (mounted) {
        setState(() {
          _totalClasses = totalCalls;
          _classesThisWeek = weekCalls;
          _classesThisMonth = monthCalls;
          _successRate = totalCalls > 0
              ? ((completedCalls / totalCalls * 100).round())
              : 0;
        });
      }
    }
  }

  Future<void> _loadMessageCount() async {
    final authService = Provider.of<AuthService>(context, listen: false);
    final firestoreService =
        Provider.of<FirestoreService>(context, listen: false);

    if (authService.currentUser != null) {
      final unreadCount = await firestoreService
          .getUnreadMessageCount(authService.currentUser!.uid);
      if (mounted) {
        setState(() => _newMessages = unreadCount);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context); // Required for AutomaticKeepAliveClientMixin

    final authService = Provider.of<AuthService>(context);
    final userName = authService.userName;
    final greeting = _getGreeting();

    return RefreshIndicator(
      onRefresh: () async {
        setState(() => _isCacheLoaded = false); // Clear cache flag
        await _loadDashboardData();
      },
      child: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : SingleChildScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Enhanced Greeting Header
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [
                          Theme.of(context).primaryColor.withOpacity(0.1),
                          Theme.of(context).primaryColor.withOpacity(0.05),
                        ],
                      ),
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(
                        color: Theme.of(context).primaryColor.withOpacity(0.2),
                      ),
                    ),
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              begin: Alignment.topLeft,
                              end: Alignment.bottomRight,
                              colors: [
                                Theme.of(context).primaryColor,
                                Theme.of(context).primaryColor.withOpacity(0.8),
                              ],
                            ),
                            borderRadius: BorderRadius.circular(12),
                            boxShadow: [
                              BoxShadow(
                                color: Theme.of(context)
                                    .primaryColor
                                    .withOpacity(0.3),
                                blurRadius: 8,
                                offset: const Offset(0, 4),
                              ),
                            ],
                          ),
                          child: Icon(
                            _getGreetingIcon(),
                            color: Colors.white,
                            size: 28,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '$greeting, $userName!',
                                style: Theme.of(context)
                                    .textTheme
                                    .titleLarge
                                    ?.copyWith(
                                      fontWeight: FontWeight.bold,
                                    ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                'Ready for today\'s learning session?',
                                style: Theme.of(context)
                                    .textTheme
                                    .bodySmall
                                    ?.copyWith(
                                      color: Colors.grey[600],
                                    ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),

                  // Statistics Cards
                  _buildStatisticsSection(),

                  const SizedBox(height: 16),

                  // Teacher Info Card
                  if (_assignedTeacherId != null) _buildTeacherCard(),

                  const SizedBox(height: 12),

                  _buildRecentNotesSection(),

                  const SizedBox(height: 12),

                  // Today's Schedule
                  _buildScheduleCard(),
                ],
              ),
            ),
    );
  }

  String _getGreeting() {
    return 'Assalam o Alaikum';
  }

  IconData _getGreetingIcon() {
    final hour = DateTime.now().hour;
    if (hour < 12) return Icons.wb_sunny; // Morning
    if (hour < 17) return Icons.light_mode; // Afternoon
    return Icons.nights_stay; // Evening
  }

  Widget _buildStatisticsSection() {
    final cards = [
      _StatCardData(
        title: 'Total Classes',
        value: _totalClasses.toString(),
        subtitle: '$_classesThisMonth this month',
        icon: Icons.video_library,
        color: const Color(0xFF6366F1),
      ),
      _StatCardData(
        title: 'This Week',
        value: _classesThisWeek.toString(),
        subtitle: 'Classes attended',
        icon: Icons.calendar_today,
        color: const Color(0xFF8B5CF6),
      ),
      _StatCardData(
        title: 'Unread Messages',
        value: _newMessages.toString(),
        subtitle: 'New replies',
        icon: Icons.mail_outline,
        color: const Color(0xFF10B981),
      ),
      _StatCardData(
        title: 'Success Rate',
        value: '$_successRate%',
        subtitle: 'Call completion',
        icon: Icons.trending_up,
        color: const Color(0xFFF59E0B),
      ),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Your Statistics',
          style: Theme.of(context).textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.bold,
              ),
        ),
        const SizedBox(height: 12),
        SizedBox(
          height: 150,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemBuilder: (context, index) {
              final item = cards[index];
              return SizedBox(
                width: 140,
                child: ModernStatCard(
                  title: item.title,
                  value: item.value,
                  icon: item.icon,
                  color: item.color,
                  subtitle: item.subtitle,
                ),
              );
            },
            separatorBuilder: (_, __) => const SizedBox(width: 12),
            itemCount: cards.length,
          ),
        ),
      ],
    );
  }

  Widget _buildTeacherCard() {
    // Use cached stream to prevent re-subscription
    if (_teacherStream == null) {
      return Container(
        padding: const EdgeInsets.all(40),
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              Theme.of(context).primaryColor.withOpacity(0.08),
              Theme.of(context).primaryColor.withOpacity(0.05),
            ],
          ),
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: Theme.of(context).primaryColor.withOpacity(0.12),
          ),
        ),
        child: const Center(
          child: CircularProgressIndicator(),
        ),
      );
    }

    return StreamBuilder<Map<String, dynamic>?>(
      stream: _teacherStream,
      builder: (context, snapshot) {
        if (!snapshot.hasData) {
          return Container(
            padding: const EdgeInsets.all(40),
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  Theme.of(context).primaryColor.withOpacity(0.08),
                  Theme.of(context).primaryColor.withOpacity(0.05),
                ],
              ),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(
                color: Theme.of(context).primaryColor.withOpacity(0.12),
              ),
            ),
            child: const Center(
              child: CircularProgressIndicator(),
            ),
          );
        }

        final teacherInfo = snapshot.data!;
        // Check both 'isOnline' and 'online' field names for compatibility
        final isOnline =
            teacherInfo['isOnline'] == true || teacherInfo['online'] == true;
        final teacherName = teacherInfo['username'] ?? 'Teacher';
        debugPrint(
            '👨‍🏫 Teacher status update: $teacherName - Online: $isOnline');

        // Get recent message preview (you can add this to the StreamBuilder if needed)
        // For now, we'll leave it null
        const String? recentMessage = null;

        return ModernTeacherCard(
          teacherName: teacherName,
          teacherId: _assignedTeacherId,
          isOnline: isOnline,
          unreadCount: _newMessages,
          recentMessage: recentMessage,
          onMessage: () {
            // Navigate to messages tab (index 1)
            final dashboardState =
                context.findAncestorStateOfType<_DashboardScreenState>();
            dashboardState?.setState(() {
              dashboardState._selectedIndex = 1;
            });
          },
          onCall: null, // Students cannot call teachers; chat only
        );
      },
    );
  }

  Widget _buildRecentNotesSection() {
    final notes = [
      'Remember to revise Surah Al-Mulk before Friday. – Ustadh Ahmad',
      'Great progress this week! Keep practicing Tajweed. – Ustadha Maryam',
      'Next week’s class will start 10 minutes earlier. – Admin Team',
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Recent Notes',
          style: Theme.of(context).textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.bold,
              ),
        ),
        const SizedBox(height: 12),
        Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: Colors.grey.shade200),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withOpacity(0.04),
                blurRadius: 8,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          child: ListView.separated(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: notes.length,
            separatorBuilder: (_, __) =>
                Divider(color: Colors.grey.shade200, height: 0),
            itemBuilder: (context, index) {
              return ListTile(
                leading: CircleAvatar(
                  backgroundColor:
                      Theme.of(context).primaryColor.withOpacity(0.1),
                  child: Icon(Icons.note_alt,
                      color: Theme.of(context).primaryColor),
                ),
                title: Text(
                  notes[index],
                  style: const TextStyle(fontSize: 14, height: 1.3),
                ),
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _buildScheduleCard() {
    return Container(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            Theme.of(context).primaryColor.withOpacity(0.08),
            Theme.of(context).primaryColor.withOpacity(0.05),
          ],
        ),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: Theme.of(context).primaryColor.withOpacity(0.12),
        ),
        boxShadow: [
          BoxShadow(
            color: Theme.of(context).primaryColor.withOpacity(0.1),
            blurRadius: 10,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  "Today's Schedule",
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.bold,
                      ),
                ),
                TextButton(
                  onPressed: () {
                    // View full schedule
                  },
                  child: const Text('View All'),
                ),
              ],
            ),
            const SizedBox(height: 12),
            StreamBuilder<List<Map<String, dynamic>>>(
              stream: _getTodaySchedule(),
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) {
                  return const Center(
                    child: Padding(
                      padding: EdgeInsets.all(16),
                      child: CircularProgressIndicator(),
                    ),
                  );
                }

                final classes = snapshot.data ?? [];

                if (classes.isEmpty) {
                  return Center(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        children: [
                          Icon(
                            Icons.event_available,
                            size: 48,
                            color: Colors.grey[400],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            'No classes scheduled for today',
                            style: TextStyle(
                              color: Colors.grey[600],
                              fontSize: 14,
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                }

                return Column(
                  children: classes.take(3).map((classItem) {
                    final time = _formatTime(classItem['scheduledTime']);
                    final subject = classItem['subject'] ?? 'Quran Class';

                    return Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.centerLeft,
                          end: Alignment.centerRight,
                          colors: [
                            Theme.of(context).primaryColor.withOpacity(0.1),
                            Theme.of(context).primaryColor.withOpacity(0.05),
                          ],
                        ),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(
                          color:
                              Theme.of(context).primaryColor.withOpacity(0.2),
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: Theme.of(context)
                                .primaryColor
                                .withOpacity(0.05),
                            blurRadius: 4,
                            offset: const Offset(0, 2),
                          ),
                        ],
                      ),
                      child: Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                begin: Alignment.topLeft,
                                end: Alignment.bottomRight,
                                colors: [
                                  Theme.of(context).primaryColor,
                                  Theme.of(context)
                                      .primaryColor
                                      .withOpacity(0.8),
                                ],
                              ),
                              borderRadius: BorderRadius.circular(10),
                              boxShadow: [
                                BoxShadow(
                                  color: Theme.of(context)
                                      .primaryColor
                                      .withOpacity(0.3),
                                  blurRadius: 4,
                                  offset: const Offset(0, 2),
                                ),
                              ],
                            ),
                            child: const Icon(
                              Icons.event,
                              color: Colors.white,
                              size: 18,
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  subject,
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w600,
                                    fontSize: 13,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  time,
                                  style: TextStyle(
                                    color: Colors.grey[600],
                                    fontSize: 11,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Icon(
                            Icons.arrow_forward_ios,
                            size: 16,
                            color: Colors.grey[400],
                          ),
                        ],
                      ),
                    );
                  }).toList(),
                );
              },
            ),
          ],
        ),
      ),
    );
  }

  Stream<List<Map<String, dynamic>>> _getTodaySchedule() {
    // Use cached stream to prevent re-subscription
    if (_scheduleStream != null) {
      return _scheduleStream!;
    }

    // Fallback: create new stream if not cached (shouldn't happen normally)
    final authService = Provider.of<AuthService>(context, listen: false);
    final firestoreService =
        Provider.of<FirestoreService>(context, listen: false);

    if (authService.currentUser != null) {
      final now = DateTime.now();
      final startOfDay = DateTime(now.year, now.month, now.day);
      final endOfDay = startOfDay.add(const Duration(days: 1));

      _scheduleStream = firestoreService
          .getScheduledClasses(
              authService.currentUser!.uid, startOfDay, endOfDay)
          .asBroadcastStream();
      debugPrint('📡 Created schedule stream (fallback)');
      return _scheduleStream!;
    }

    return Stream.value([]);
  }

  String _formatTime(dynamic timestamp) {
    if (timestamp == null) return 'Not scheduled';

    try {
      final dateTime = (timestamp as dynamic).toDate() as DateTime;
      final hour = dateTime.hour;
      final minute = dateTime.minute.toString().padLeft(2, '0');
      final period = hour >= 12 ? 'PM' : 'AM';
      final displayHour = hour > 12 ? hour - 12 : (hour == 0 ? 12 : hour);

      return '$displayHour:$minute $period';
    } catch (e) {
      return 'Invalid time';
    }
  }
}

class _StatCardData {
  final String title;
  final String value;
  final String subtitle;
  final IconData icon;
  final Color color;

  _StatCardData({
    required this.title,
    required this.value,
    required this.subtitle,
    required this.icon,
    required this.color,
  });
}
