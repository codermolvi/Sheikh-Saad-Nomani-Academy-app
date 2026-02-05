import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:window_manager/window_manager.dart';
import 'package:screen_retriever/screen_retriever.dart';
import 'package:wakelock_plus/wakelock_plus.dart';
import '../services/webrtc_service.dart';
import '../services/stt_service.dart';
import '../services/audio_capture_service.dart';
import '../services/auth_service.dart';
import '../services/app_config_service.dart';
import '../services/pattern_detection_service_client.dart';
import '../models/detection_alert.dart';

class VideoCallScreen extends StatefulWidget {
  final String studentId;
  final String studentName;

  const VideoCallScreen({
    super.key,
    required this.studentId,
    required this.studentName,
  });

  @override
  State<VideoCallScreen> createState() => _VideoCallScreenState();
}

class _VideoCallScreenState extends State<VideoCallScreen> {
  static const bool _enablePatternDetection = false;

  bool _isMicMuted = false;
  bool _isCameraOff = false;
  bool _isSharingScreen = false;
  bool _showControls = true;
  bool _sttStarted = false;
  bool _isClosing = false;
  bool _patternDetectionEnabled = false;

  RTCVideoRenderer? _localRenderer;
  RTCVideoRenderer? _remoteRenderer;
  RTCVideoRenderer? _screenRenderer;
  MediaStream? _previewStream;

  // Store service references to avoid context access in dispose
  late final WebRTCService _webrtcService;
  late final STTService _sttService;
  late final AudioCaptureService _audioCapture;
  late final PatternDetectionServiceClient _patternDetection;

  @override
  void initState() {
    super.initState();
    _enableWakelock();
    // Store service references
    _webrtcService = context.read<WebRTCService>();
    _sttService = context.read<STTService>();
    _audioCapture = context.read<AudioCaptureService>();
    _patternDetection = context.read<PatternDetectionServiceClient>();

    _initRenderers();

    // Start STT and pattern detection after build completes
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _startSTT();
      if (_enablePatternDetection) {
        _initializePatternDetection();
        // Auto-start pattern detection (always on, hidden from teacher)
        _autoStartPatternDetection();
      }
    });

    // Auto-hide controls after 3 seconds
    _startControlsTimer();

    _webrtcService.addListener(_handleCallStateChange);
    if (_enablePatternDetection) {
      _patternDetection.addListener(_handlePatternDetectionUpdate);
    }
  }

  /// Initialize pattern detection service
  Future<void> _initializePatternDetection() async {
    if (!_enablePatternDetection) {
      return;
    }
    try {
      await _patternDetection.initialize();

      final authService = context.read<AuthService>();
      final teacher = authService.currentUser;

      // Configure for this call
      _patternDetection.configureForCall(
        teacherId: teacher?.uid ?? '',
        teacherName: teacher?.username ?? '',
        studentId: widget.studentId,
        studentName: widget.studentName,
      );

      debugPrint('✅ Pattern detection initialized for call');
    } catch (e) {
      debugPrint('❌ Failed to initialize pattern detection: $e');
    }
  }

  /// Auto-start pattern detection (always on, hidden from teacher)
  Future<void> _autoStartPatternDetection() async {
    if (!_enablePatternDetection) {
      return;
    }
    // Wait a bit for renderers to be ready
    await Future.delayed(const Duration(seconds: 1));

    if (_localRenderer != null && mounted) {
      await _patternDetection.startDetection(
        _localRenderer!,
        source: DetectionSource.camera,
        interval: const Duration(seconds: 3),
      );
      setState(() {
        _patternDetectionEnabled = true;
      });
      debugPrint('🔍 Pattern detection auto-started (hidden from teacher)');
    }
  }

  /// Handle pattern detection updates
  void _handlePatternDetectionUpdate() {
    if (!mounted) return;
    setState(() {
      // Refresh UI to show detection stats
    });
  }

  /// Toggle pattern detection on/off
  /// Double-tap to send test alert
  Future<void> _togglePatternDetection() async {
    if (!_enablePatternDetection) {
      return;
    }
    if (_patternDetectionEnabled) {
      _patternDetection.stopDetection();
      setState(() {
        _patternDetectionEnabled = false;
      });
      debugPrint('🛑 Pattern detection stopped');
    } else {
      if (_localRenderer != null) {
        // Start monitoring camera feed
        await _patternDetection.startDetection(
          _localRenderer!,
          source: DetectionSource.camera,
          interval: const Duration(seconds: 3),
        );
        setState(() {
          _patternDetectionEnabled = true;
        });
        debugPrint('🔍 Pattern detection started on camera');
      }
    }
  }

  /// Send manual test alert (for testing when OCR is not working)
  Future<void> _sendTestAlert() async {
    if (!_enablePatternDetection) {
      return;
    }
    debugPrint('🧪 Sending manual test alert...');
    await _patternDetection.sendTestAlert(testText: '03001234567 - Test Alert');

    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('📤 Test alert sent to admin!'),
          backgroundColor: Colors.green,
          behavior: SnackBarBehavior.floating,
          duration: Duration(seconds: 2),
        ),
      );
    }
  }

  void _startSTT() async {
    if (_sttStarted) {
      debugPrint('ℹ️ STT already started, skipping');
      return;
    }

    final appConfig = context.read<AppConfigService>();
    if (!appConfig.isSttEnabled()) {
      debugPrint('ℹ️ STT disabled by config, skipping live transcription');
      return;
    }

    final authService = context.read<AuthService>();

    _sttService.start();

    // Get teacher info from auth service
    final teacher = authService.currentUser;

    // Start audio capture in 5-second chunks
    try {
      await _audioCapture.startCapture(
        callId: widget.studentId,
        participantType: 'teacher',
        languageCode: 'en-US',
        teacherId: teacher?.uid,
        teacherName: teacher?.username,
        teacherEmail: teacher?.email,
        studentId: widget.studentId,
      );
      _sttStarted = true;
      debugPrint('✅ STT and audio capture started for call ${widget.studentId}');
    } catch (e) {
      debugPrint('❌ Failed to start audio capture: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Microphone error: $e'),
            backgroundColor: Colors.orange,
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    }
  }

  void _handleCallStateChange() {
    if (!mounted || _isClosing) {
      return;
    }
    if (!_webrtcService.isInCall) {
      _isClosing = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) {
          return;
        }
        _stopSTT();
        if (Navigator.canPop(context)) {
          Navigator.pop(context);
        }
      });
    }
  }

  void _stopSTT() async {
    if (!_sttStarted) {
      return;
    }

    _sttService.stop();
    await _audioCapture.stopCapture();
    _sttStarted = false;
    debugPrint('🛑 STT and audio capture stopped for call ${widget.studentId}');
  }

  Future<void> _initRenderers() async {
    _localRenderer = RTCVideoRenderer();
    _remoteRenderer = RTCVideoRenderer();
    _screenRenderer = RTCVideoRenderer();

    await _localRenderer!.initialize();
    await _remoteRenderer!.initialize();
    await _screenRenderer!.initialize();

    setState(() {});
  }

  void _updateRenderers() {
    final webrtc = context.read<WebRTCService>();

    // Update local renderer - only if initialized (textureId != null)
    if (_localRenderer != null &&
        _localRenderer!.textureId != null &&
        (webrtc.localStream != null || _previewStream != null)) {
      try {
        final preferredStream =
            (webrtc.isScreenSharing && _previewStream != null)
                ? _previewStream
                : webrtc.localStream;
        if (preferredStream != null &&
            _localRenderer!.srcObject != preferredStream) {
          _localRenderer!.srcObject = preferredStream;
          debugPrint('📹 Local preview attached to renderer');
        }
      } catch (e) {
        debugPrint('⚠️ Error attaching local stream: $e');
      }
    }

    // Update remote renderer - only if initialized (textureId != null)
    if (_remoteRenderer != null &&
        _remoteRenderer!.textureId != null &&
        webrtc.remoteStream != null) {
      try {
        if (_remoteRenderer!.srcObject != webrtc.remoteStream) {
          _remoteRenderer!.srcObject = webrtc.remoteStream;
          debugPrint('📹 Remote stream attached to renderer');
        }
      } catch (e) {
        debugPrint('⚠️ Error attaching remote stream: $e');
      }
    }

    // Update screen share renderer (local screen capture)
    if (_screenRenderer != null &&
        _screenRenderer!.textureId != null &&
        webrtc.screenShareStream != null) {
      try {
        if (_screenRenderer!.srcObject != webrtc.screenShareStream) {
          _screenRenderer!.srcObject = webrtc.screenShareStream;
          debugPrint('🖥️ Screen share stream attached to renderer');
        }
      } catch (e) {
        debugPrint('⚠️ Error attaching screen share stream: $e');
      }
    }
  }

  void _startControlsTimer() {
    Future.delayed(const Duration(seconds: 3), () {
      if (mounted) {
        setState(() {
          _showControls = false;
        });
      }
    });
  }

  Future<void> _toggleMicrophone() async {
    final webrtc = context.read<WebRTCService>();
    await webrtc.toggleAudio();
    setState(() {
      _isMicMuted = !_isMicMuted;
    });

    // Pause/resume audio capture based on mic state
    if (_isMicMuted) {
      _audioCapture.pauseCapture();
      debugPrint('🔇 Microphone muted - audio capture paused');
    } else {
      _audioCapture.resumeCapture();
      debugPrint('🎤 Microphone unmuted - audio capture resumed');
    }
  }

  Future<void> _toggleCamera() async {
    final webrtc = context.read<WebRTCService>();
    await webrtc.toggleVideo();
    setState(() {
      _isCameraOff = !_isCameraOff;
    });
  }

  Future<void> _toggleScreenShare() async {
    final webrtc = context.read<WebRTCService>();

    try {
      if (_isSharingScreen) {
        // Stop screen sharing
        await webrtc.stopScreenShare();
        setState(() {
          _isSharingScreen = false;
        });
        await _disposePreviewStream();

        // If pattern detection was active, switch back to camera monitoring
        if (_enablePatternDetection &&
            _patternDetectionEnabled &&
            _localRenderer != null) {
          _patternDetection.stopDetection();
          await _patternDetection.startDetection(
            _localRenderer!,
            source: DetectionSource.camera,
            interval: const Duration(seconds: 3),
          );
          debugPrint('🔄 Pattern detection switched to camera');
        }

        // Restore window to normal size
        await _restoreWindowSize();
      } else {
        // Start screen sharing
        await webrtc.startScreenShare();
        setState(() {
          _isSharingScreen = true;
        });
        await _ensurePreviewStream();

        // If pattern detection is active, switch to screen share monitoring
        if (_enablePatternDetection &&
            _patternDetectionEnabled &&
            _localRenderer != null) {
          _patternDetection.stopDetection();
          await _patternDetection.startDetection(
            _localRenderer!,
            source: DetectionSource.screenShare,
            interval: const Duration(seconds: 3),
          );
          debugPrint('🔄 Pattern detection switched to screen share');
        }

        // Minimize window to top-right corner
        await _minimizeWindowToCorner();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Screen share error: $e'),
            backgroundColor: Colors.red,
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    }
  }

  /// Minimize window to top-right corner when screen sharing
  Future<void> _minimizeWindowToCorner() async {
    try {
      // Remove minimum size constraint temporarily to allow smaller window
      await windowManager.setMinimumSize(const Size(300, 200));

      // Set window to small size (400x300)
      const miniWidth = 400.0;
      const miniHeight = 300.0;
      await windowManager.setSize(const Size(miniWidth, miniHeight));

      // Prevent resizing while in mini mode
      await windowManager.setResizable(false);

      // Make window always on top
      await windowManager.setAlwaysOnTop(true);

      // Get primary display (screen) size
      final primaryDisplay = await screenRetriever.getPrimaryDisplay();
      final screenWidth = primaryDisplay.size.width;
      final screenHeight = primaryDisplay.size.height;

      // Position at top-right corner (with some padding)
      const padding = 20.0;
      final xPosition = screenWidth - miniWidth - padding;
      const yPosition = padding;

      await windowManager.setPosition(Offset(xPosition, yPosition));

      debugPrint('✅ Window minimized to top-right corner');
      debugPrint('   Screen: ${screenWidth}x${screenHeight}');
      debugPrint('   Window: ${miniWidth}x${miniHeight} at ($xPosition, $yPosition)');
    } catch (e) {
      debugPrint('❌ Failed to minimize window: $e');
    }
  }

  /// Restore window to normal size when stopping screen share
  Future<void> _restoreWindowSize() async {
    try {
      // Remove always on top
      await windowManager.setAlwaysOnTop(false);

      // Re-enable resizing
      await windowManager.setResizable(true);

      // Restore minimum size constraint
      await windowManager.setMinimumSize(const Size(1024, 768));

      // Restore to normal size (1280x800)
      await windowManager.setSize(const Size(1280, 800));

      // Center the window
      await windowManager.center();

      debugPrint('✅ Window restored to normal size');
    } catch (e) {
      debugPrint('❌ Failed to restore window: $e');
    }
  }

  Future<void> _handleEndCall() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('End Call'),
        content: const Text('Are you sure you want to end this call?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            style: FilledButton.styleFrom(
              backgroundColor: Colors.red,
            ),
            child: const Text('End Call'),
          ),
        ],
      ),
    );

    if (confirmed == true && mounted) {
      _stopSTT();
      final webrtc = context.read<WebRTCService>();
      webrtc.endCall();
      if (mounted) {
        Navigator.pop(context);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final webrtc = context.watch<WebRTCService>();
    final screenSize = MediaQuery.of(context).size;
    final isSmallScreen = screenSize.width < 600;
    final isMediumScreen = screenSize.width >= 600 && screenSize.width < 1024;
    final shortestSide = screenSize.shortestSide;
    final pipWidth = (shortestSide * 0.32).clamp(96.0, 160.0);
    final pipHeight = (pipWidth * 1.33).clamp(120.0, screenSize.height * 0.35);

    // Update renderers when streams change
    _updateRenderers();

    return Scaffold(
      backgroundColor: Colors.black,
      body: GestureDetector(
        onTap: () {
          setState(() {
            _showControls = !_showControls;
          });
          if (_showControls) {
            _startControlsTimer();
          }
        },
        child: Stack(
          children: [
            // Main content area - Student video (always show student in main view)
            Positioned.fill(
              child: Container(
                decoration: BoxDecoration(
                  border: webrtc.isScreenSharing
                      ? Border.all(color: Colors.red, width: isSmallScreen ? 3 : 6)
                      : null,
                ),
                child: (webrtc.isScreenSharing &&
                        _screenRenderer != null &&
                        webrtc.screenShareStream != null)
                    ? RTCVideoView(
                        _screenRenderer!,
                        objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitContain,
                        mirror: false,
                      )
                    : (_remoteRenderer != null && webrtc.remoteStream != null
                        ? RTCVideoView(
                            _remoteRenderer!,
                            objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitCover,
                            mirror: false,
                          )
                        : Container(
                            color: Colors.grey[900],
                            child: Center(
                              child: Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  const CircularProgressIndicator(color: Colors.white),
                                  const SizedBox(height: 16),
                                  Padding(
                                    padding: const EdgeInsets.symmetric(horizontal: 24),
                                    child: Text(
                                      webrtc.isInCall
                                          ? 'Connecting to ${widget.studentName}...'
                                          : 'Waiting for ${widget.studentName}...',
                                      style: TextStyle(
                                        color: Colors.white,
                                        fontSize: isSmallScreen ? 14 : 16,
                                      ),
                                      textAlign: TextAlign.center,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          )),
              ),
            ),

            // Picture-in-picture - Always shows teacher's camera
            Positioned(
              top: isSmallScreen ? 8 : 16,
              right: isSmallScreen ? 8 : 16,
              child: Container(
                width: pipWidth,
                height: pipHeight,
                decoration: BoxDecoration(
                  color: Colors.black,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: Colors.white, width: isSmallScreen ? 1.5 : 2),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withOpacity(0.5),
                      blurRadius: isSmallScreen ? 5 : 10,
                      offset: Offset(0, isSmallScreen ? 2 : 4),
                    ),
                  ],
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: _localRenderer != null && webrtc.localStream != null
                      ? RTCVideoView(
                          _localRenderer!,
                          objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitCover,
                          mirror: true,
                        )
                      : Container(
                          color: Colors.grey[800],
                          child: Center(
                            child: Icon(
                              Icons.person,
                              size: isSmallScreen ? 32 : 64,
                              color: Colors.white54,
                            ),
                          ),
                        ),
                ),
              ),
            ),

            // Top status bar
            AnimatedPositioned(
              duration: const Duration(milliseconds: 300),
              top: _showControls ? 0 : -100,
              left: 0,
              right: 0,
              child: Container(
                padding: EdgeInsets.symmetric(
                  horizontal: isSmallScreen ? 12 : 16,
                  vertical: isSmallScreen ? 8 : 12,
                ),
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      Colors.black.withOpacity(0.7),
                      Colors.transparent,
                    ],
                  ),
                ),
                child: SafeArea(
                  bottom: false,
                  child: Row(
                    children: [
                      // Student name
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              widget.studentName,
                              style: TextStyle(
                                color: Colors.white,
                                fontSize: isSmallScreen ? 14 : 18,
                                fontWeight: FontWeight.bold,
                              ),
                              overflow: TextOverflow.ellipsis,
                            ),
                            SizedBox(height: isSmallScreen ? 2 : 4),
                            Row(
                              children: [
                                Icon(
                                  Icons.circle,
                                  size: isSmallScreen ? 6 : 8,
                                  color: webrtc.isInCall
                                      ? Colors.green
                                      : Colors.orange,
                                ),
                                const SizedBox(width: 6),
                                Text(
                                  webrtc.isInCall
                                      ? 'Connected'
                                      : 'Connecting...',
                                  style: TextStyle(
                                    color: Colors.white70,
                                    fontSize: isSmallScreen ? 11 : 13,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),

                      // Pattern detection indicator removed - monitoring is always on but hidden

                      // Screen sharing indicator
                      if (webrtc.isScreenSharing)
                        Container(
                          padding: EdgeInsets.symmetric(
                            horizontal: isSmallScreen ? 8 : 12,
                            vertical: isSmallScreen ? 4 : 6,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.red,
                            borderRadius: BorderRadius.circular(20),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                Icons.screen_share,
                                size: isSmallScreen ? 12 : 16,
                                color: Colors.white,
                              ),
                              SizedBox(width: isSmallScreen ? 4 : 6),
                              if (!isSmallScreen)
                                const Text(
                                  'Sharing Screen',
                                  style: TextStyle(
                                    color: Colors.white,
                                    fontSize: 12,
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),

            // Bottom controls
            AnimatedPositioned(
              duration: const Duration(milliseconds: 300),
              bottom: _showControls ? 0 : -200,
              left: 0,
              right: 0,
              child: Container(
                padding: EdgeInsets.symmetric(
                  horizontal: isSmallScreen ? 12 : 24,
                  vertical: isSmallScreen ? 12 : 20,
                ),
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.bottomCenter,
                    end: Alignment.topCenter,
                    colors: [
                      Colors.black.withOpacity(0.8),
                      Colors.transparent,
                    ],
                  ),
                ),
                child: SafeArea(
                  top: false,
                  child: isSmallScreen
                      ? _buildCompactControls()
                      : _buildFullControls(),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  // Build compact controls for small screens (icon buttons only)
  Widget _buildCompactControls() {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
      children: [
        _buildIconButton(
          icon: _isMicMuted ? Icons.mic_off : Icons.mic,
          onPressed: _toggleMicrophone,
          backgroundColor: _isMicMuted ? Colors.red : Colors.white24,
          size: 40,
        ),
        _buildIconButton(
          icon: _isCameraOff ? Icons.videocam_off : Icons.videocam,
          onPressed: _toggleCamera,
          backgroundColor: _isCameraOff ? Colors.red : Colors.white24,
          size: 40,
        ),
        _buildIconButton(
          icon: _isSharingScreen ? Icons.stop_screen_share : Icons.screen_share,
          onPressed: _toggleScreenShare,
          backgroundColor: _isSharingScreen ? Colors.blue : Colors.white24,
          size: 40,
        ),
        _buildIconButton(
          icon: Icons.call_end,
          onPressed: _handleEndCall,
          backgroundColor: Colors.red,
          size: 40,
        ),
      ],
    );
  }

  // Build full controls for larger screens (with labels)
  Widget _buildFullControls() {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
      children: [
        _buildControlButton(
          icon: _isMicMuted ? Icons.mic_off : Icons.mic,
          label: _isMicMuted ? 'Unmute' : 'Mute',
          onPressed: _toggleMicrophone,
          backgroundColor: _isMicMuted ? Colors.red : Colors.white24,
          iconColor: Colors.white,
        ),
        _buildControlButton(
          icon: _isCameraOff ? Icons.videocam_off : Icons.videocam,
          label: _isCameraOff ? 'Camera Off' : 'Camera On',
          onPressed: _toggleCamera,
          backgroundColor: _isCameraOff ? Colors.red : Colors.white24,
          iconColor: Colors.white,
        ),
        _buildControlButton(
          icon: _isSharingScreen ? Icons.stop_screen_share : Icons.screen_share,
          label: _isSharingScreen ? 'Stop Share' : 'Share Screen',
          onPressed: _toggleScreenShare,
          backgroundColor: _isSharingScreen ? Colors.blue : Colors.white24,
          iconColor: Colors.white,
        ),
        // Monitor button removed - monitoring is always on but hidden from teacher
        _buildControlButton(
          icon: Icons.call_end,
          label: 'End Call',
          onPressed: _handleEndCall,
          backgroundColor: Colors.red,
          iconColor: Colors.white,
        ),
      ],
    );
  }

  // Simple icon button without label (for compact layouts)
  Widget _buildIconButton({
    required IconData icon,
    required VoidCallback onPressed,
    required Color backgroundColor,
    required double size,
  }) {
    return Material(
      color: backgroundColor,
      borderRadius: BorderRadius.circular(50),
      child: InkWell(
        onTap: onPressed,
        borderRadius: BorderRadius.circular(50),
        child: Container(
          width: size,
          height: size,
          padding: EdgeInsets.all(size * 0.25),
          child: Icon(
            icon,
            color: Colors.white,
            size: size * 0.5,
          ),
        ),
      ),
    );
  }

  // Full control button with label (for larger screens)
  Widget _buildControlButton({
    required IconData icon,
    required String label,
    required VoidCallback onPressed,
    VoidCallback? onLongPress, // Optional long press handler
    required Color backgroundColor,
    required Color iconColor,
  }) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Material(
          color: backgroundColor,
          borderRadius: BorderRadius.circular(50),
          child: InkWell(
            onTap: onPressed,
            onLongPress: onLongPress,
            borderRadius: BorderRadius.circular(50),
            child: Container(
              width: 56,
              height: 56,
              padding: const EdgeInsets.all(16),
              child: Icon(
                icon,
                color: iconColor,
                size: 24,
              ),
            ),
          ),
        ),
        const SizedBox(height: 8),
        Text(
          label,
          style: const TextStyle(
            color: Colors.white,
            fontSize: 12,
          ),
          textAlign: TextAlign.center,
        ),
      ],
    );
  }

  @override
  void dispose() {
    _disableWakelock();
    _webrtcService.removeListener(_handleCallStateChange);
    if (_enablePatternDetection) {
      _patternDetection.removeListener(_handlePatternDetectionUpdate);
      _patternDetection.stopDetection();
    }
    _stopSTT();

    // Stop camera and cleanup WebRTC resources
    _stopCameraAndCleanup();

    _localRenderer?.dispose();
    _remoteRenderer?.dispose();
    _screenRenderer?.dispose();
    _disposePreviewStream();

    // Restore window to normal size if it was minimized during screen sharing
    // This prevents the window from being stuck at the right side after call ends
    _restoreWindowSize().catchError((e) {
      debugPrint('⚠️ Failed to restore window in dispose: $e');
    });

    super.dispose();
  }

  Future<void> _ensurePreviewStream() async {
    if (_previewStream != null) return;
    try {
      final webrtc = context.read<WebRTCService>();
      final local = webrtc.localStream;
      final hasCameraTrack =
          local != null && local.getVideoTracks().isNotEmpty;

      if (hasCameraTrack) {
        _previewStream = local;
      } else {
        _previewStream = await navigator.mediaDevices.getUserMedia({
          'video': true,
          'audio': false,
        });
      }
      if (mounted && _localRenderer != null) {
        _localRenderer!.srcObject = _previewStream;
        if (_isCameraOff) {
          setState(() {
            _isCameraOff = false;
          });
        }
      }
      debugPrint('✅ Camera preview ready for PiP');
    } catch (e) {
      debugPrint('⚠️ Failed to init camera preview: $e');
    }
  }

  Future<void> _disposePreviewStream() async {
    if (_previewStream == null) return;
    try {
      // Only stop tracks if this is not the main local stream
      final webrtc = context.read<WebRTCService>();
      if (_previewStream != webrtc.localStream) {
        for (final track in _previewStream!.getTracks()) {
          track.stop();
        }
      }
      _previewStream = null;
      if (mounted && _localRenderer != null) {
        _localRenderer!.srcObject = webrtc.localStream;
      }
      debugPrint('✅ Camera preview disposed');
    } catch (e) {
      debugPrint('⚠️ Failed to dispose camera preview: $e');
    }
  }

  Future<void> _enableWakelock() async {
    try {
      await WakelockPlus.enable();
      debugPrint('🔆 Screen wakelock enabled - screen will stay awake during call');
    } catch (e) {
      debugPrint('⚠️ Failed to enable wakelock: $e');
    }
  }

  Future<void> _disableWakelock() async {
    try {
      await WakelockPlus.disable();
      debugPrint('🌙 Screen wakelock disabled - normal sleep behavior restored');
    } catch (e) {
      debugPrint('⚠️ Failed to disable wakelock: $e');
    }
  }

  /// Stop camera and cleanup WebRTC resources when screen is disposed
  void _stopCameraAndCleanup() {
    try {
      // Stop all tracks in local stream (camera and microphone)
      if (_webrtcService.localStream != null) {
        final tracks = _webrtcService.localStream!.getTracks();
        for (final track in tracks) {
          track.stop();
          debugPrint('🛑 Stopped ${track.kind} track: ${track.id}');
        }
      }

      debugPrint('✅ Camera and microphone stopped on call end');
    } catch (e) {
      debugPrint('⚠️ Error stopping camera: $e');
    }
  }
}
