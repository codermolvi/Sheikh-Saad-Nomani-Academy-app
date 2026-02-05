import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import '../services/auth_service.dart';
import '../services/webrtc_service.dart';
import '../services/students_service.dart';
import '../services/app_config_service.dart';
import '../services/settings_service.dart';
import 'video_call_screen.dart';
import 'call_history_screen.dart';
import 'messages_screen.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  int _selectedIndex = 0;

  late final List<Widget> _screens = [
    const StudentsListView(),
    const MessagesScreen(),
    const CallHistoryScreen(),
  ];

  // Brown/Gold theme colors (matching Student app)
  static const Color primaryBrown = Color(0xFF73390A);
  static const Color secondaryGold = Color(0xFFDB9E30);
  static const Color surfaceCream = Color(0xFFFAF0E0);

  bool _webRtcInitialized = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _loadStudents();
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();

    if (!_webRtcInitialized) {
      _webRtcInitialized = true;
      _initializeWebRTC();
    }
  }

  void _initializeWebRTC() async {
    final authService = context.read<AuthService>();
    final webrtcService = context.read<WebRTCService>();

    if (authService.currentUser == null) return;

    debugPrint('🔌 Dashboard: Checking WebRTC connection status: ${webrtcService.isConnected}');

    // If already connected, we're done
    if (webrtcService.isConnected) {
      debugPrint('✅ Dashboard: WebRTC already connected');
      return;
    }

    // Not connected - initiate connection (avoid double-connecting)
    if (webrtcService.socket == null) {
      final appConfigService = context.read<AppConfigService>();
      final socketUrl = appConfigService.getSocketUrl();
      final settingsService = context.read<SettingsService>();

      // Link settings to WebRTC
      webrtcService.setSettingsService(settingsService);

      // Configure TURN server before connecting
      webrtcService.configureTurnServer(appConfigService.getTurnConfig());

      // Connect to socket
      debugPrint('🔌 Dashboard: Initiating WebRTC connection...');
      webrtcService.connect(
        authService.currentUser!.uid,
        authService.userName,
        socketUrl: socketUrl,
      );
    } else {
      debugPrint('ℹ️ Dashboard: Socket already created, waiting for connect');
    }

    // Wait for connection to establish (with timeout)
    int attempts = 0;
    while (!webrtcService.isConnected && attempts < 20) {
      await Future.delayed(const Duration(milliseconds: 500));
      attempts++;
      if (attempts % 4 == 0) {
        debugPrint('🔌 Dashboard: Waiting for WebRTC connection... (${attempts * 0.5}s)');
      }
    }

    if (webrtcService.isConnected) {
      debugPrint('✅ Dashboard: WebRTC connected successfully after ${attempts * 0.5}s');
    } else {
      debugPrint('⚠️ Dashboard: WebRTC connection timeout after ${attempts * 0.5}s');
    }
  }

  Future<void> _loadStudents() async {
    if (!mounted) return;
    final auth = context.read<AuthService>();
    final studentsService = context.read<StudentsService>();

    if (auth.currentUser != null) {
      await studentsService.fetchStudentsForTeacher(auth.currentUser!.uid);
    }
  }

  Future<void> _handleSignOut() async {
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
                color: primaryBrown.withOpacity(0.1),
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Icon(
                Icons.logout,
                color: primaryBrown,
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
              backgroundColor: primaryBrown,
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
      final webrtc = context.read<WebRTCService>();
      webrtc.disconnect();

      // Sign out
      await context.read<AuthService>().signOut();
    }
  }

  Future<void> _handleCallStudent(Student student) async {
    final webrtc = context.read<WebRTCService>();

    // Check if socket is connected
    if (!webrtc.isConnected) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Row(
              children: [
                const Icon(
                  Icons.signal_wifi_off,
                  color: Colors.white,
                  size: 20,
                ),
                const SizedBox(width: 12),
                const Expanded(
                  child: Text(
                    'Connection lost. Reconnecting to server...',
                    style: TextStyle(fontSize: 14),
                  ),
                ),
              ],
            ),
            backgroundColor: Colors.orange,
            behavior: SnackBarBehavior.floating,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(8),
            ),
            margin: const EdgeInsets.all(16),
            duration: const Duration(seconds: 3),
          ),
        );
      }
      return;
    }

    try {
      // Start the call
      await webrtc.startCall(
        student.uid,
        student.name,
      );

      if (mounted) {
        // Navigate to video call screen
        await Navigator.push(
          context,
          MaterialPageRoute(
            builder: (context) => VideoCallScreen(
              studentId: student.uid,
              studentName: student.name,
            ),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        final errorMessage = e.toString().contains('Socket is not connected')
            ? 'Connection to server lost. Please wait while we reconnect...'
            : 'Failed to start call: ${e.toString().replaceAll('Exception: ', '')}';

        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Row(
              children: [
                const Icon(
                  Icons.error_outline,
                  color: Colors.white,
                  size: 20,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    errorMessage,
                    style: const TextStyle(fontSize: 14),
                  ),
                ),
              ],
            ),
            backgroundColor: Colors.red,
            behavior: SnackBarBehavior.floating,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(8),
            ),
            margin: const EdgeInsets.all(16),
            duration: const Duration(seconds: 4),
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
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
    final auth = context.watch<AuthService>();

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
              child: Image.asset(
                'assets/images/logo.png',
                width: 72,
                height: 72,
                fit: BoxFit.contain,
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
                icon: Icon(Icons.people_outline),
                selectedIcon: Icon(Icons.people),
                label: Text('Students'),
              ),
              NavigationRailDestination(
                icon: Icon(Icons.chat_bubble_outline),
                selectedIcon: Icon(Icons.chat_bubble),
                label: Text('Messages'),
              ),
              NavigationRailDestination(
                icon: Icon(Icons.history_outlined),
                selectedIcon: Icon(Icons.history),
                label: Text('Call History'),
              ),
            ],
          ),
          const VerticalDivider(thickness: 1, width: 1),
          // Main Content
          Expanded(
            child: Container(
              color: surfaceCream,
              child: Column(
                children: [
                  _buildDesktopAppBar(auth.userName),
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
    final webrtc = context.watch<WebRTCService>();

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
            style: GoogleFonts.poppins(
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: const Color(0xFF1F2937),
              letterSpacing: -0.5,
            ),
          ),
          const Spacer(),
          // Connection status indicator
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            decoration: BoxDecoration(
              color: webrtc.isConnected
                  ? Colors.green.withOpacity(0.1)
                  : Colors.orange.withOpacity(0.1),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(
                color: webrtc.isConnected
                    ? Colors.green.withOpacity(0.3)
                    : Colors.orange.withOpacity(0.3),
              ),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.circle,
                  size: 10,
                  color: webrtc.isConnected ? Colors.green : Colors.orange,
                ),
                const SizedBox(width: 8),
                Text(
                  webrtc.isConnected ? 'Connected' : 'Disconnected',
                  style: GoogleFonts.poppins(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: webrtc.isConnected
                        ? Colors.green.shade700
                        : Colors.orange.shade700,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 16),
          Text(
            'Welcome, $userName',
            style: GoogleFonts.poppins(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: Colors.grey.shade600,
            ),
          ),
          const SizedBox(width: 16),
          Container(
            padding: const EdgeInsets.all(2),
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: const LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  primaryBrown,
                  secondaryGold,
                ],
              ),
              boxShadow: [
                BoxShadow(
                  color: primaryBrown.withOpacity(0.3),
                  blurRadius: 8,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: CircleAvatar(
              backgroundColor: Colors.white,
              radius: 18,
              child: Text(
                userName.isNotEmpty ? userName[0].toUpperCase() : 'T',
                style: GoogleFonts.poppins(
                  color: primaryBrown,
                  fontWeight: FontWeight.w700,
                  fontSize: 16,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  String _getPageTitle() {
    switch (_selectedIndex) {
      case 0:
        return 'Students';
      case 1:
        return 'Messages';
      case 2:
        return 'Call History';
      default:
        return 'Students';
    }
  }

  Widget _buildMobileLayout() {
    return Scaffold(
      appBar: PreferredSize(
        preferredSize: const Size.fromHeight(80),
        child: Container(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [
                primaryBrown,
                secondaryGold,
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
                      errorBuilder: (_, __, ___) => const Icon(
                        Icons.school,
                        size: 40,
                        color: Colors.white,
                      ),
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
            icon: Icon(Icons.people_outline),
            selectedIcon: Icon(Icons.people),
            label: 'Students',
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

/// Separate widget for the students list view (used in both desktop and mobile)
class StudentsListView extends StatefulWidget {
  const StudentsListView({super.key});

  @override
  State<StudentsListView> createState() => _StudentsListViewState();
}

class _StudentsListViewState extends State<StudentsListView> {
  // Brown/Gold theme colors (matching Student app)
  static const Color primaryBrown = Color(0xFF73390A);
  static const Color secondaryGold = Color(0xFFDB9E30);
  static const Color surfaceCream = Color(0xFFFAF0E0);
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _loadStudents();
    });
  }

  Future<void> _loadStudents() async {
    if (!mounted) return;
    final auth = context.read<AuthService>();
    final studentsService = context.read<StudentsService>();

    if (auth.currentUser != null) {
      await studentsService.fetchStudentsForTeacher(auth.currentUser!.uid);
    }
  }

  Future<void> _handleCallStudent(Student student) async {
    final webrtc = context.read<WebRTCService>();

    // Check if socket is connected
    if (!webrtc.isConnected) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Row(
              children: [
                const Icon(
                  Icons.signal_wifi_off,
                  color: Colors.white,
                  size: 20,
                ),
                const SizedBox(width: 12),
                const Expanded(
                  child: Text(
                    'Connection lost. Reconnecting to server...',
                    style: TextStyle(fontSize: 14),
                  ),
                ),
              ],
            ),
            backgroundColor: Colors.orange,
            behavior: SnackBarBehavior.floating,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(8),
            ),
            margin: const EdgeInsets.all(16),
            duration: const Duration(seconds: 3),
          ),
        );
      }
      return;
    }

    try {
      // Start the call
      await webrtc.startCall(
        student.uid,
        student.name,
      );

      if (mounted) {
        // Navigate to video call screen
        await Navigator.push(
          context,
          MaterialPageRoute(
            builder: (context) => VideoCallScreen(
              studentId: student.uid,
              studentName: student.name,
            ),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        final errorMessage = e.toString().contains('Socket is not connected')
            ? 'Connection to server lost. Please wait while we reconnect...'
            : 'Failed to start call: ${e.toString().replaceAll('Exception: ', '')}';

        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Row(
              children: [
                const Icon(
                  Icons.error_outline,
                  color: Colors.white,
                  size: 20,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    errorMessage,
                    style: const TextStyle(fontSize: 14),
                  ),
                ),
              ],
            ),
            backgroundColor: Colors.red,
            behavior: SnackBarBehavior.floating,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(8),
            ),
            margin: const EdgeInsets.all(16),
            duration: const Duration(seconds: 4),
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthService>();
    final studentsService = context.watch<StudentsService>();
    final size = MediaQuery.of(context).size;
    final isMobile = size.width < 600;

    return Container(
      color: surfaceCream,
      child: Column(
        children: [
          // User info card - Modern design
          Container(
            margin: EdgeInsets.all(isMobile ? 12 : 16),
            padding: EdgeInsets.all(isMobile ? 16 : 20),
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  primaryBrown.withOpacity(0.1),
                  secondaryGold.withOpacity(0.05),
                ],
              ),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(
                color: primaryBrown.withOpacity(0.2),
              ),
              boxShadow: [
                BoxShadow(
                  color: primaryBrown.withOpacity(0.1),
                  blurRadius: 10,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Row(
              children: [
                Container(
                  padding: EdgeInsets.all(isMobile ? 2 : 3),
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: const LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [
                        primaryBrown,
                        secondaryGold,
                      ],
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: primaryBrown.withOpacity(0.3),
                        blurRadius: 8,
                        offset: const Offset(0, 4),
                      ),
                    ],
                  ),
                  child: CircleAvatar(
                    radius: isMobile ? 28 : 32,
                    backgroundColor: Colors.white,
                    child: Text(
                      auth.userName.isNotEmpty
                          ? auth.userName[0].toUpperCase()
                          : 'T',
                      style: GoogleFonts.poppins(
                        fontSize: isMobile ? 22 : 26,
                        fontWeight: FontWeight.bold,
                        color: primaryBrown,
                      ),
                    ),
                  ),
                ),
                SizedBox(width: isMobile ? 12 : 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        auth.userName,
                        style: GoogleFonts.poppins(
                          fontSize: isMobile ? 16 : 18,
                          fontWeight: FontWeight.w700,
                          color: const Color(0xFF1F2937),
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        auth.userEmail,
                        style: GoogleFonts.poppins(
                          fontSize: isMobile ? 12 : 13,
                          color: Colors.grey[600],
                        ),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                  ),
                ),
                Container(
                  padding: EdgeInsets.symmetric(
                    horizontal: isMobile ? 10 : 12,
                    vertical: isMobile ? 6 : 8,
                  ),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [
                        primaryBrown,
                        secondaryGold,
                      ],
                    ),
                    borderRadius: BorderRadius.circular(20),
                    boxShadow: [
                      BoxShadow(
                        color: primaryBrown.withOpacity(0.3),
                        blurRadius: 4,
                        offset: const Offset(0, 2),
                      ),
                    ],
                  ),
                  child: Text(
                    'Teacher',
                    style: GoogleFonts.poppins(
                      fontSize: isMobile ? 11 : 12,
                      fontWeight: FontWeight.w600,
                      color: Colors.white,
                      letterSpacing: 0.5,
                    ),
                  ),
                ),
              ],
            ),
          ),

          // Students list
          Expanded(
            child: studentsService.isLoading
                ? const Center(
                    child: CircularProgressIndicator(
                      color: primaryBrown,
                    ),
                  )
                : studentsService.students.isEmpty
                    ? Center(
                        child: Padding(
                          padding: EdgeInsets.all(isMobile ? 24 : 32),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Container(
                                padding: EdgeInsets.all(isMobile ? 24 : 32),
                                decoration: BoxDecoration(
                                  color: primaryBrown.withOpacity(0.1),
                                  shape: BoxShape.circle,
                                ),
                                child: Icon(
                                  Icons.people_outline,
                                  size: isMobile ? 56 : 64,
                                  color: primaryBrown,
                                ),
                              ),
                              SizedBox(height: isMobile ? 16 : 24),
                              Text(
                                'No Students Yet',
                                style: GoogleFonts.poppins(
                                  fontSize: isMobile ? 18 : 20,
                                  fontWeight: FontWeight.w700,
                                  color: const Color(0xFF1F2937),
                                ),
                              ),
                              SizedBox(height: isMobile ? 8 : 12),
                              Text(
                                'Students will appear here once they are assigned to you',
                                style: GoogleFonts.poppins(
                                  fontSize: isMobile ? 13 : 14,
                                  color: Colors.grey[600],
                                ),
                                textAlign: TextAlign.center,
                              ),
                              SizedBox(height: isMobile ? 20 : 24),
                              FilledButton.icon(
                                onPressed: _loadStudents,
                                icon: const Icon(Icons.refresh, size: 20),
                                label: Text(
                                  'Refresh',
                                  style: GoogleFonts.poppins(
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                style: FilledButton.styleFrom(
                                  backgroundColor: primaryBrown,
                                  padding: EdgeInsets.symmetric(
                                    horizontal: isMobile ? 24 : 32,
                                    vertical: isMobile ? 12 : 16,
                                  ),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      )
                    : RefreshIndicator(
                        onRefresh: _loadStudents,
                        color: primaryBrown,
                        child: ListView.builder(
                          padding: EdgeInsets.fromLTRB(
                            isMobile ? 12 : 16,
                            0,
                            isMobile ? 12 : 16,
                            isMobile ? 12 : 16,
                          ),
                          itemCount: studentsService.students.length,
                          itemBuilder: (context, index) {
                            final student = studentsService.students[index];
                            return Container(
                              margin: EdgeInsets.only(bottom: isMobile ? 12 : 16),
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(
                                  color: student.isOnline
                                      ? primaryBrown.withOpacity(0.3)
                                      : Colors.grey.shade200,
                                  width: 1.5,
                                ),
                                boxShadow: [
                                  BoxShadow(
                                    color: student.isOnline
                                        ? primaryBrown.withOpacity(0.1)
                                        : Colors.black.withOpacity(0.04),
                                    blurRadius: student.isOnline ? 12 : 8,
                                    offset: const Offset(0, 4),
                                  ),
                                ],
                              ),
                              child: ListTile(
                                contentPadding: EdgeInsets.all(isMobile ? 14 : 16),
                                leading: Container(
                                  padding: EdgeInsets.all(isMobile ? 2 : 3),
                                  decoration: BoxDecoration(
                                    shape: BoxShape.circle,
                                    gradient: student.isOnline
                                        ? const LinearGradient(
                                            begin: Alignment.topLeft,
                                            end: Alignment.bottomRight,
                                            colors: [
                                              primaryBrown,
                                              secondaryGold,
                                            ],
                                          )
                                        : null,
                                    color: student.isOnline
                                        ? null
                                        : Colors.grey.shade300,
                                    boxShadow: student.isOnline
                                        ? [
                                            BoxShadow(
                                              color: primaryBrown
                                                  .withOpacity(0.3),
                                              blurRadius: 8,
                                              offset: const Offset(0, 4),
                                            ),
                                          ]
                                        : null,
                                  ),
                                  child: CircleAvatar(
                                    radius: isMobile ? 22 : 26,
                                    backgroundColor: Colors.white,
                                    child: Text(
                                      student.getInitials(),
                                      style: GoogleFonts.poppins(
                                        fontSize: isMobile ? 18 : 20,
                                        fontWeight: FontWeight.bold,
                                        color: student.isOnline
                                            ? primaryBrown
                                            : Colors.grey.shade600,
                                      ),
                                    ),
                                  ),
                                ),
                                title: Text(
                                  student.name,
                                  style: GoogleFonts.poppins(
                                    fontSize: isMobile ? 15 : 16,
                                    fontWeight: FontWeight.w600,
                                    color: const Color(0xFF1F2937),
                                  ),
                                ),
                                subtitle: Padding(
                                  padding: EdgeInsets.only(top: isMobile ? 4 : 6),
                                  child: Row(
                                    children: [
                                      Container(
                                        width: isMobile ? 8 : 10,
                                        height: isMobile ? 8 : 10,
                                        decoration: BoxDecoration(
                                          color: student.isOnline
                                              ? Colors.green
                                              : Colors.grey,
                                          shape: BoxShape.circle,
                                          boxShadow: student.isOnline
                                              ? [
                                                  BoxShadow(
                                                    color: Colors.green
                                                        .withOpacity(0.5),
                                                    blurRadius: 6,
                                                    spreadRadius: 1,
                                                  ),
                                                ]
                                              : null,
                                        ),
                                      ),
                                      SizedBox(width: isMobile ? 6 : 8),
                                      Text(
                                        student.isOnline ? 'Online' : 'Offline',
                                        style: GoogleFonts.poppins(
                                          fontSize: isMobile ? 12 : 13,
                                          fontWeight: FontWeight.w500,
                                          color: student.isOnline
                                              ? Colors.green.shade700
                                              : Colors.grey[600],
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                trailing: FilledButton.icon(
                                  onPressed: student.isOnline
                                      ? () => _handleCallStudent(student)
                                      : null,
                                  icon: Icon(
                                    Icons.videocam,
                                    size: isMobile ? 18 : 20,
                                  ),
                                  label: Text(
                                    'Call',
                                    style: GoogleFonts.poppins(
                                      fontSize: isMobile ? 13 : 14,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                  style: FilledButton.styleFrom(
                                    backgroundColor: student.isOnline
                                        ? primaryBrown
                                        : Colors.grey.shade400,
                                    padding: EdgeInsets.symmetric(
                                      horizontal: isMobile ? 12 : 16,
                                      vertical: isMobile ? 10 : 12,
                                    ),
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    elevation: student.isOnline ? 2 : 0,
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                      ),
          ),
        ],
      ),
    );
  }
}
