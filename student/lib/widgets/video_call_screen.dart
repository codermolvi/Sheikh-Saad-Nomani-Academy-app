import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:wakelock_plus/wakelock_plus.dart';
import '../services/webrtc_service.dart';
import 'dart:io' show Platform;

class VideoCallScreen extends StatefulWidget {
  const VideoCallScreen({super.key});

  @override
  State<VideoCallScreen> createState() => _VideoCallScreenState();
}

class _VideoCallScreenState extends State<VideoCallScreen> {
  final RTCVideoRenderer _localRenderer = RTCVideoRenderer();
  final RTCVideoRenderer _remoteRenderer = RTCVideoRenderer();

  bool _isMuted = false;
  bool _isVideoOff = false;
  bool _isSpeakerOn = true;

  // Track remote video aspect ratio (portrait vs landscape)
  bool _isRemotePortrait = false;
  double _remoteAspectRatio = 16 / 9; // Default to landscape

  // Store reference to avoid accessing context during dispose
  WebRTCService? _webrtcService;
  bool _hasClosedScreen = false; // Flag to prevent multiple pops

  // Zoom functionality for screen sharing
  final TransformationController _transformationController =
      TransformationController();
  double _currentZoom = 1.0;
  bool _isZoomEnabled = false;

  // Screen share notification
  bool _hasShownScreenShareNotification = false;
  bool _lastScreenShareState = false;

  @override
  void initState() {
    super.initState();
    _initRenderers();
    _enableWakelock();
  }

  Future<void> _enableWakelock() async {
    try {
      await WakelockPlus.enable();
      debugPrint(
          '🔆 Screen wakelock enabled - screen will stay awake during call');
    } catch (e) {
      debugPrint('⚠️ Failed to enable wakelock: $e');
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_webrtcService == null) {
      // Save reference to WebRTCService for safe disposal
      _webrtcService = Provider.of<WebRTCService>(context, listen: false);
      // Add listener to detect when call ends remotely
      _webrtcService!.addListener(_onCallStateChanged);
    }
  }

  void _onCallStateChanged() {
    // Close screen when call ends remotely (teacher hangs up)
    debugPrint('📞 Student: Call state changed - isInCall: ${_webrtcService?.isInCall}, hasClosedScreen: $_hasClosedScreen');

    if (!_hasClosedScreen &&
        _webrtcService != null &&
        !_webrtcService!.isInCall) {
      debugPrint('✅ Student: Closing video call screen (teacher ended call)');
      _hasClosedScreen = true;
      if (mounted) {
        Navigator.of(context).pop();
      }
    }
  }

  Future<void> _initRenderers() async {
    await _localRenderer.initialize();
    await _remoteRenderer.initialize();

    final webrtcService = Provider.of<WebRTCService>(context, listen: false);

    if (webrtcService.localStream != null) {
      _localRenderer.srcObject = webrtcService.localStream;

      // Sync initial UI state with actual track states
      final audioTracks = webrtcService.localStream!.getAudioTracks();
      final videoTracks = webrtcService.localStream!.getVideoTracks();

      if (audioTracks.isNotEmpty) {
        setState(() {
          _isMuted = !audioTracks.first.enabled;
        });
      }

      if (videoTracks.isNotEmpty) {
        setState(() {
          _isVideoOff = !videoTracks.first.enabled;
        });
      }
    }

    if (webrtcService.remoteStream != null) {
      _remoteRenderer.srcObject = webrtcService.remoteStream;
    }

    webrtcService.addListener(_updateStreams);
  }

  void _updateStreams() {
    if (!mounted) return;

    final webrtcService = Provider.of<WebRTCService>(context, listen: false);
    bool needsUpdate = false;

    if (webrtcService.isTeacherSharingScreen != _lastScreenShareState) {
      _lastScreenShareState = webrtcService.isTeacherSharingScreen;
      _transformationController.value = Matrix4.identity();
      _currentZoom = 1.0;
      _isZoomEnabled = false;
      needsUpdate = true;
    }

    if (webrtcService.localStream != null && _localRenderer.srcObject == null) {
      _localRenderer.srcObject = webrtcService.localStream;
      debugPrint('📹 Local stream attached to renderer');
      needsUpdate = true;
    }

    if (webrtcService.remoteStream != null &&
        _remoteRenderer.srcObject == null) {
      _remoteRenderer.srcObject = webrtcService.remoteStream;
      debugPrint('🎥 Remote stream attached to renderer');

      // Detect remote video aspect ratio
      _detectRemoteAspectRatio(webrtcService.remoteStream!);
      needsUpdate = true;
    }

    if (needsUpdate) {
      setState(() {});
    }
  }

  void _detectRemoteAspectRatio(MediaStream remoteStream) {
    final videoTracks = remoteStream.getVideoTracks();
    if (videoTracks.isEmpty) return;

    final track = videoTracks.first;

    // Listen for track dimension changes
    _remoteRenderer.onResize = () {
      if (!mounted) return;

      final width = _remoteRenderer.videoWidth;
      final height = _remoteRenderer.videoHeight;

      if (width > 0 && height > 0) {
        final isPortrait = height > width;
        final aspectRatio = width / height;

        debugPrint(
            '📐 Remote video: ${width}x$height (${isPortrait ? "Portrait" : "Landscape"})');

        if (_isRemotePortrait != isPortrait ||
            (_remoteAspectRatio - aspectRatio).abs() > 0.1) {
          setState(() {
            _isRemotePortrait = isPortrait;
            _remoteAspectRatio = aspectRatio;
          });
        }
      }
    };

    // Also check current dimensions
    Future.delayed(const Duration(milliseconds: 500), () {
      if (!mounted) return;
      final width = _remoteRenderer.videoWidth;
      final height = _remoteRenderer.videoHeight;

      if (width > 0 && height > 0) {
        setState(() {
          _isRemotePortrait = height > width;
          _remoteAspectRatio = width / height;
        });
        debugPrint(
            '📐 Initial remote video: ${width}x$height (${_isRemotePortrait ? "Portrait" : "Landscape"})');
      }
    });
  }

  @override
  void dispose() {
    _disableWakelock();
    // Use saved reference instead of accessing context
    _webrtcService?.removeListener(_updateStreams);
    _webrtcService?.removeListener(_onCallStateChanged);
    _localRenderer.dispose();
    _remoteRenderer.dispose();
    _transformationController.dispose();
    super.dispose();
  }

  Future<void> _disableWakelock() async {
    try {
      await WakelockPlus.disable();
      debugPrint(
          '🌙 Screen wakelock disabled - normal sleep behavior restored');
    } catch (e) {
      debugPrint('⚠️ Failed to disable wakelock: $e');
    }
  }

  void _zoomIn() {
    setState(() {
      _currentZoom = (_currentZoom + 0.5).clamp(1.0, 5.0);
      _transformationController.value = Matrix4.identity()..scale(_currentZoom);
      _isZoomEnabled = _currentZoom > 1.0;
    });
  }

  void _zoomOut() {
    setState(() {
      _currentZoom = (_currentZoom - 0.5).clamp(1.0, 5.0);
      _transformationController.value = Matrix4.identity()..scale(_currentZoom);
      _isZoomEnabled = _currentZoom > 1.0;
    });
  }

  void _resetZoom() {
    setState(() {
      _currentZoom = 1.0;
      _transformationController.value = Matrix4.identity();
      _isZoomEnabled = false;
    });
  }

  void _toggleMute() {
    final webrtcService = Provider.of<WebRTCService>(context, listen: false);
    if (webrtcService.localStream != null) {
      final audioTrack =
          webrtcService.localStream!.getAudioTracks().firstOrNull;
      if (audioTrack != null) {
        setState(() {
          _isMuted = !_isMuted;
          audioTrack.enabled = !_isMuted; // enabled when NOT muted
        });
        debugPrint('🎤 Microphone ${_isMuted ? 'muted' : 'unmuted'}');
      }
    }
  }

  void _toggleVideo() {
    final webrtcService = Provider.of<WebRTCService>(context, listen: false);
    if (webrtcService.localStream != null) {
      final videoTrack =
          webrtcService.localStream!.getVideoTracks().firstOrNull;
      if (videoTrack != null) {
        setState(() {
          _isVideoOff = !_isVideoOff;
          videoTrack.enabled = !_isVideoOff; // enabled when NOT off
        });
        debugPrint('📹 Camera ${_isVideoOff ? 'off' : 'on'}');
      }
    }
  }

  void _endCall() {
    // Set flag BEFORE ending call to prevent listener from also popping
    _hasClosedScreen = true;

    final webrtcService = Provider.of<WebRTCService>(context, listen: false);
    webrtcService.endCall();

    if (mounted) {
      Navigator.of(context).pop();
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

  void _showScreenShareNotification() {
    if (!mounted) return;

    showDialog(
      context: context,
      barrierDismissible: true,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        backgroundColor: Colors.grey[900],
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: Colors.green.withOpacity(0.2),
                borderRadius: BorderRadius.circular(8),
              ),
              child:
                  const Icon(Icons.screen_share, color: Colors.green, size: 28),
            ),
            const SizedBox(width: 12),
            const Expanded(
              child: Text(
                'Screen Sharing Started',
                style: TextStyle(
                    color: Colors.white,
                    fontSize: 18,
                    fontWeight: FontWeight.bold),
              ),
            ),
          ],
        ),
        content: const Text(
          'Teacher is now sharing their screen. You can pinch to zoom in and see details more clearly.',
          style: TextStyle(color: Colors.white70, fontSize: 15),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Got it',
                style: TextStyle(
                    color: Colors.green,
                    fontSize: 16,
                    fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );
  }

  Widget _buildNetworkWarningBanner(String message, {bool isDesktop = false}) {
    return Container(
      padding:
          EdgeInsets.symmetric(horizontal: isDesktop ? 20 : 16, vertical: 12),
      decoration: BoxDecoration(
        color: Colors.orangeAccent.withOpacity(0.9),
        borderRadius: BorderRadius.circular(14),
        boxShadow: const [
          BoxShadow(
            color: Colors.black26,
            blurRadius: 12,
            offset: Offset(0, 6),
          )
        ],
      ),
      child: Row(
        children: [
          const Icon(Icons.wifi_off, color: Colors.white, size: 20),
          const SizedBox(width: 12),
          Expanded(
            child: Text(
              message,
              style: const TextStyle(
                color: Colors.white,
                fontWeight: FontWeight.w600,
                fontSize: 14,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildRemoteVideoView({required bool preferCover}) {
    if (preferCover) {
      return RTCVideoView(
        _remoteRenderer,
        objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitCover,
      );
    }

    final width = _remoteRenderer.videoWidth;
    final height = _remoteRenderer.videoHeight;
    final hasDimensions = width > 0 && height > 0;

    // For screen share, prefer using actual frame size to avoid distortion.
    return Center(
      child: ClipRect(
        child: hasDimensions
            ? FittedBox(
                fit: BoxFit.contain,
                child: SizedBox(
                  width: width.toDouble(),
                  height: height.toDouble(),
                  child: RTCVideoView(
                    _remoteRenderer,
                    objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitContain,
                  ),
                ),
              )
            : RTCVideoView(
                _remoteRenderer,
                objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitContain,
              ),
      ),
    );
  }

  Widget _buildMobileLayout() {
    final webrtcService = Provider.of<WebRTCService>(context);
    final callerName = webrtcService.callerInfo?['callerName'] ?? 'Teacher';

    // Show screen share notification when teacher starts sharing
    if (webrtcService.isTeacherSharingScreen &&
        !_hasShownScreenShareNotification) {
      _hasShownScreenShareNotification = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _showScreenShareNotification();
      });
    } else if (!webrtcService.isTeacherSharingScreen) {
      _hasShownScreenShareNotification = false;
    }

    final size = MediaQuery.of(context).size;
    final shortestSide = size.shortestSide;
    final pipWidth = (shortestSide * 0.32).clamp(96.0, 160.0);
    final pipHeight = (pipWidth * 1.33).clamp(120.0, size.height * 0.35);
    final useCover = !webrtcService.isTeacherSharingScreen;

    return Scaffold(
      backgroundColor: Colors.black,
      body: SafeArea(
        child: Stack(
          children: [
            // Remote Video (Full Screen)
            // Always use Contain to show full video without cropping
            Positioned.fill(
              child: Container(
                color: Colors.black,
                child: _buildRemoteVideoView(preferCover: useCover),
              ),
            ),

            // Remote orientation indicator
            if (!_isRemotePortrait)
              Positioned(
                top: 60,
                left: 0,
                right: 0,
                child: Center(
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    decoration: BoxDecoration(
                      color: Colors.black.withOpacity(0.7),
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(Icons.screen_rotation,
                            color: Colors.white70, size: 16),
                        SizedBox(width: 6),
                        Text(
                          'Desktop View',
                          style: TextStyle(color: Colors.white70, fontSize: 12),
                        ),
                      ],
                    ),
                  ),
                ),
              ),

            if (webrtcService.hasWeakNetwork &&
                webrtcService.networkStatusMessage != null)
              Positioned(
                top: 16,
                left: 16,
                right: 16,
                child: _buildNetworkWarningBanner(
                  webrtcService.networkStatusMessage!,
                ),
              ),

            // Local Video (Picture-in-Picture)
            Positioned(
              top: 16,
              right: 16,
              width: pipWidth,
              height: pipHeight,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: Stack(
                  children: [
                    const Positioned.fill(
                      child: ColoredBox(color: Colors.black),
                    ),
                    RTCVideoView(
                      _localRenderer,
                      objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitCover,
                      mirror: true,
                    ),
                  ],
                ),
              ),
            ),

            // Top Bar (Caller Name)
            Positioned(
              top: 16,
              left: 16,
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 8,
                ),
                decoration: BoxDecoration(
                  color: Colors.black.withOpacity(0.5),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      Icons.videocam,
                      color: Colors.white,
                      size: 20,
                    ),
                    const SizedBox(width: 8),
                    Text(
                      callerName,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 16,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ],
                ),
              ),
            ),

            // Bottom Controls
            Positioned(
              bottom: 32,
              left: 0,
              right: 0,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                children: [
                  // Mute/Unmute
                  _buildControlButton(
                    icon: _isMuted ? Icons.mic_off : Icons.mic,
                    onPressed: _toggleMute,
                    backgroundColor:
                        _isMuted ? Colors.red : Colors.white.withOpacity(0.3),
                  ),

                  // Video On/Off
                  _buildControlButton(
                    icon: _isVideoOff ? Icons.videocam_off : Icons.videocam,
                    onPressed: _toggleVideo,
                    backgroundColor: _isVideoOff
                        ? Colors.red
                        : Colors.white.withOpacity(0.3),
                  ),

                  // End Call
                  _buildControlButton(
                    icon: Icons.call_end,
                    onPressed: _endCall,
                    backgroundColor: Colors.red,
                    size: 64,
                  ),

                  // Speaker On/Off (mobile only)
                  if (Platform.isAndroid || Platform.isIOS)
                    _buildControlButton(
                      icon: _isSpeakerOn ? Icons.volume_up : Icons.volume_off,
                      onPressed: () async {
                        await Helper.setSpeakerphoneOn(!_isSpeakerOn);
                        setState(() {
                          _isSpeakerOn = !_isSpeakerOn;
                        });
                      },
                      backgroundColor: Colors.white.withOpacity(0.3),
                    ),

                  // Switch Camera
                  _buildControlButton(
                    icon: Icons.cameraswitch,
                    onPressed: () async {
                      final webrtcService =
                          Provider.of<WebRTCService>(context, listen: false);
                      if (webrtcService.localStream != null) {
                        await Helper.switchCamera(
                            webrtcService.localStream!.getVideoTracks()[0]);
                      }
                    },
                    backgroundColor: Colors.white.withOpacity(0.3),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildDesktopLayout() {
    final webrtcService = Provider.of<WebRTCService>(context);
    final callerName = webrtcService.callerInfo?['callerName'] ?? 'Teacher';

    // Show screen share notification when teacher starts sharing
    if (webrtcService.isTeacherSharingScreen &&
        !_hasShownScreenShareNotification) {
      _hasShownScreenShareNotification = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _showScreenShareNotification();
      });
    } else if (!webrtcService.isTeacherSharingScreen) {
      _hasShownScreenShareNotification = false;
    }

    return Scaffold(
      backgroundColor: const Color(0xFF1A1A2E),
      body: Column(
        children: [
          // Top App Bar
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
            decoration: BoxDecoration(
              color: const Color(0xFF16213E),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withOpacity(0.3),
                  blurRadius: 10,
                  offset: const Offset(0, 2),
                ),
              ],
            ),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: Colors.green,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: const Icon(
                    Icons.videocam,
                    color: Colors.white,
                    size: 24,
                  ),
                ),
                const SizedBox(width: 16),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Video Call with $callerName',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 20,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    Row(
                      children: [
                        Container(
                          width: 8,
                          height: 8,
                          decoration: const BoxDecoration(
                            color: Colors.green,
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 6),
                        Text(
                          'Connected',
                          style: TextStyle(
                            color: Colors.grey.shade400,
                            fontSize: 14,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
                const Spacer(),
                // Call duration timer placeholder
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                  decoration: BoxDecoration(
                    color: Colors.white.withOpacity(0.1),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: const Row(
                    children: [
                      Icon(Icons.access_time, color: Colors.white70, size: 18),
                      SizedBox(width: 8),
                      Text(
                        'In Progress',
                        style: TextStyle(
                          color: Colors.white70,
                          fontSize: 14,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          if (webrtcService.hasWeakNetwork &&
              webrtcService.networkStatusMessage != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 12, 24, 0),
              child: _buildNetworkWarningBanner(
                webrtcService.networkStatusMessage!,
                isDesktop: true,
              ),
            ),

          // Main Video Area
          Expanded(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Row(
                children: [
                  // Remote Video (Large)
                  Expanded(
                    flex: _isRemotePortrait
                        ? 2
                        : 3, // Give more space when portrait
                    child: Container(
                      decoration: BoxDecoration(
                        color: Colors.black,
                        borderRadius: BorderRadius.circular(16),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withOpacity(0.5),
                            blurRadius: 20,
                            offset: const Offset(0, 10),
                          ),
                        ],
                      ),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(16),
                        child: Stack(
                          children: [
                            // Adaptive video display based on remote orientation
                            // Always use Contain to never crop the remote video
                            InteractiveViewer(
                              transformationController:
                                  _transformationController,
                              minScale: 1.0,
                              maxScale: 5.0,
                              onInteractionUpdate: (details) {
                                setState(() {
                                  _currentZoom = _transformationController.value
                                      .getMaxScaleOnAxis();
                                  _isZoomEnabled = _currentZoom > 1.0;
                                });
                              },
                              child: _buildRemoteVideoView(preferCover: false),
                            ),
                            // Zoom Controls (Top Right)
                            Positioned(
                              top: 16,
                              right: 16,
                              child: Container(
                                padding: const EdgeInsets.all(8),
                                decoration: BoxDecoration(
                                  color: Colors.black.withOpacity(0.7),
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: Column(
                                  children: [
                                    IconButton(
                                      icon: const Icon(Icons.zoom_in,
                                          color: Colors.white),
                                      iconSize: 24,
                                      onPressed: _zoomIn,
                                      padding: EdgeInsets.zero,
                                      constraints: const BoxConstraints(),
                                    ),
                                    const SizedBox(height: 8),
                                    Text(
                                      '${_currentZoom.toStringAsFixed(1)}x',
                                      style: const TextStyle(
                                        color: Colors.white,
                                        fontSize: 12,
                                        fontWeight: FontWeight.bold,
                                      ),
                                    ),
                                    const SizedBox(height: 8),
                                    IconButton(
                                      icon: const Icon(Icons.zoom_out,
                                          color: Colors.white),
                                      iconSize: 24,
                                      onPressed: _zoomOut,
                                      padding: EdgeInsets.zero,
                                      constraints: const BoxConstraints(),
                                    ),
                                    if (_isZoomEnabled) ...[
                                      const SizedBox(height: 8),
                                      IconButton(
                                        icon: const Icon(Icons.restart_alt,
                                            color: Colors.orange),
                                        iconSize: 20,
                                        onPressed: _resetZoom,
                                        padding: EdgeInsets.zero,
                                        constraints: const BoxConstraints(),
                                      ),
                                    ],
                                  ],
                                ),
                              ),
                            ),
                            // Remote user label
                            Positioned(
                              bottom: 16,
                              left: 16,
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 12, vertical: 6),
                                decoration: BoxDecoration(
                                  color: Colors.black.withOpacity(0.7),
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    const Icon(Icons.person,
                                        color: Colors.white, size: 16),
                                    const SizedBox(width: 6),
                                    Text(
                                      callerName,
                                      style: const TextStyle(
                                        color: Colors.white,
                                        fontSize: 14,
                                        fontWeight: FontWeight.w500,
                                      ),
                                    ),
                                    if (_isRemotePortrait) ...[
                                      const SizedBox(width: 8),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                            horizontal: 6, vertical: 2),
                                        decoration: BoxDecoration(
                                          color: Colors.orange.withOpacity(0.8),
                                          borderRadius:
                                              BorderRadius.circular(4),
                                        ),
                                        child: const Text(
                                          'Mobile',
                                          style: TextStyle(
                                            color: Colors.white,
                                            fontSize: 10,
                                            fontWeight: FontWeight.bold,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),

                  const SizedBox(width: 24),

                  // Local Video + Controls Panel
                  Expanded(
                    flex: _isRemotePortrait
                        ? 2
                        : 1, // Balance when remote is portrait
                    child: Column(
                      children: [
                        // Local Video
                        Expanded(
                          child: Container(
                            decoration: BoxDecoration(
                              color: Colors.black,
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(
                                color: const Color(0xFF76a6f6),
                                width: 3,
                              ),
                              boxShadow: [
                                BoxShadow(
                                  color:
                                      const Color(0xFF76a6f6).withOpacity(0.3),
                                  blurRadius: 20,
                                  offset: const Offset(0, 10),
                                ),
                              ],
                            ),
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(13),
                              child: Stack(
                                children: [
                                  RTCVideoView(
                                    _localRenderer,
                                    objectFit: RTCVideoViewObjectFit
                                        .RTCVideoViewObjectFitCover,
                                    mirror: true,
                                  ),
                                  // You label
                                  Positioned(
                                    bottom: 12,
                                    left: 12,
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(
                                          horizontal: 10, vertical: 4),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFF76a6f6),
                                        borderRadius: BorderRadius.circular(6),
                                      ),
                                      child: const Text(
                                        'You',
                                        style: TextStyle(
                                          color: Colors.white,
                                          fontSize: 12,
                                          fontWeight: FontWeight.bold,
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),

                        const SizedBox(height: 24),

                        // Controls Panel
                        Container(
                          padding: const EdgeInsets.all(20),
                          decoration: BoxDecoration(
                            color: const Color(0xFF16213E),
                            borderRadius: BorderRadius.circular(16),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withOpacity(0.3),
                                blurRadius: 10,
                                offset: const Offset(0, 4),
                              ),
                            ],
                          ),
                          child: Column(
                            children: [
                              const Text(
                                'Call Controls',
                                style: TextStyle(
                                  color: Colors.white70,
                                  fontSize: 14,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              const SizedBox(height: 16),
                              // Control buttons grid
                              Wrap(
                                spacing: 12,
                                runSpacing: 12,
                                alignment: WrapAlignment.center,
                                children: [
                                  _buildDesktopControlButton(
                                    icon: _isMuted ? Icons.mic_off : Icons.mic,
                                    label: _isMuted ? 'Unmute' : 'Mute',
                                    onPressed: _toggleMute,
                                    isActive: !_isMuted,
                                    activeColor: Colors.green,
                                  ),
                                  _buildDesktopControlButton(
                                    icon: _isVideoOff
                                        ? Icons.videocam_off
                                        : Icons.videocam,
                                    label: _isVideoOff
                                        ? 'Start Video'
                                        : 'Stop Video',
                                    onPressed: _toggleVideo,
                                    isActive: !_isVideoOff,
                                    activeColor: Colors.blue,
                                  ),
                                ],
                              ),
                              const SizedBox(height: 20),
                              // End Call Button
                              SizedBox(
                                width: double.infinity,
                                child: ElevatedButton.icon(
                                  onPressed: _endCall,
                                  icon: const Icon(Icons.call_end),
                                  label: const Text('End Call'),
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: Colors.red,
                                    foregroundColor: Colors.white,
                                    padding: const EdgeInsets.symmetric(
                                        vertical: 16),
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildDesktopControlButton({
    required IconData icon,
    required String label,
    required VoidCallback onPressed,
    required bool isActive,
    required Color activeColor,
  }) {
    return InkWell(
      onTap: onPressed,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        width: 80,
        padding: const EdgeInsets.symmetric(vertical: 12),
        decoration: BoxDecoration(
          color: isActive
              ? activeColor.withOpacity(0.2)
              : Colors.red.withOpacity(0.2),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: isActive ? activeColor : Colors.red,
            width: 2,
          ),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              icon,
              color: isActive ? activeColor : Colors.red,
              size: 28,
            ),
            const SizedBox(height: 6),
            Text(
              label,
              style: TextStyle(
                color: isActive ? activeColor : Colors.red,
                fontSize: 11,
                fontWeight: FontWeight.w600,
              ),
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildControlButton({
    required IconData icon,
    required VoidCallback onPressed,
    required Color backgroundColor,
    double size = 56,
  }) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: backgroundColor,
        shape: BoxShape.circle,
      ),
      child: IconButton(
        icon: Icon(icon, color: Colors.white),
        iconSize: size * 0.4,
        onPressed: onPressed,
      ),
    );
  }
}
