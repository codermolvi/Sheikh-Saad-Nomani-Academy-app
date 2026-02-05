import 'dart:async';
import 'dart:convert';
import 'dart:io' show Platform, WebSocket;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:http/http.dart' as http;
import 'package:permission_handler/permission_handler.dart';
import 'package:socket_io_client/socket_io_client.dart' as IO;

import 'settings_service.dart';
import '../config.dart';

class WebRTCService with ChangeNotifier {
  SettingsService? _settingsService;
  Function(String userId, bool isOnline)? _onUserStatusChanged;

  /// Set settings service for video call preferences
  void setSettingsService(SettingsService settingsService) {
    _settingsService = settingsService;
    debugPrint('✅ Settings service linked to WebRTC service');
  }

  /// Set callback for user status changes
  void setUserStatusCallback(Function(String userId, bool isOnline) callback) {
    _onUserStatusChanged = callback;
    debugPrint('✅ User status callback linked to WebRTC service');
  }

  IO.Socket? socket;
  RTCPeerConnection? peerConnection;
  RTCPeerConnection?
      adminPeerConnection; // Separate connection for admin monitoring
  MediaStream? localStream;
  MediaStream? _screenShareStream;
  MediaStream? remoteStream;
  MediaStream?
      adminStream; // Admin's video/audio stream (for intervention mode)

  bool isInCall = false;
  String? currentCallId;
  String? remoteUserId;
  String? remoteUserName;
  Map<String, dynamic>? callerInfo;

  // Screen sharing state
  bool isTeacherSharingScreen = false;
  bool _isScreenSharingLocal = false;

  // Queue for ICE candidates received before peer connection is ready
  final List<RTCIceCandidate> _pendingIceCandidates = [];

  // Flag to prevent multiple cleanup calls
  bool _isCleaningUp = false;
  bool _isCaller = false;

  // Dynamic socket URL (will be set from Firestore config)
  String? _socketUrl;
  String? _userId; // Store user ID for call identification
  String? _username; // Store username for caller identification
  void Function(String message)? _accountDisabledHandler;
  DateTime? _callStartTime; // Track call start time for duration calculation
  // Auto reconnect helpers
  String? _lastDisconnectedRemoteId;
  String? _lastDisconnectedRemoteName;
  bool _autoReconnectPending = false;
  int _autoReconnectAttempts = 0;
  static const int _maxAutoReconnectAttempts = 3;
  Timer? _autoReconnectExpiryTimer;
  Timer? _incomingCallTimeout;
  final Map<String, Map<String, int>> _videoQualityProfiles = {
    'high': {'width': 1280, 'height': 720, 'frameRate': 30},
    'medium': {'width': 960, 'height': 540, 'frameRate': 24},
    'low': {'width': 640, 'height': 360, 'frameRate': 18},
    'ultralow': {'width': 320, 'height': 240, 'frameRate': 12},
  };
  String _currentVideoQuality = 'medium';
  int _connectionDropCount = 0;
  bool _awaitingIceRestart = false;
  Timer? _iceRestartTimeout;
  String _currentMediaMode = 'video';

  // ICE servers (STUN/TURN) - will be configured dynamically from Firestore
  Map<String, dynamic> _iceServers = {
    'iceServers': [],
    'iceCandidatePoolSize': 10,
  };
  bool _hasWeakNetwork = false;
  String? _networkStatusMessage;

  // Network disconnection auto-recovery
  Timer? _networkDisconnectTimer;
  bool _isNetworkDisconnected = false;
  DateTime? _networkDisconnectTime;

  // Quality monitoring (proactive network quality detection)
  Timer? _qualityMonitorTimer;
  Map<String, dynamic>? _lastQualityMetrics;
  DateTime? _lastQualityChangeAt;
  Timer? _iceStatsTimer;
  String? _relayQualityCap;
  DateTime? _lastRelayDecisionAt;

  bool get hasWeakNetwork => _hasWeakNetwork;
  String? get networkStatusMessage => _networkStatusMessage;
  bool get isConnected => socket?.connected ?? false;
  String? get userId => _userId;
  bool get isScreenSharing => _isScreenSharingLocal;
  MediaStream? get screenShareStream => _screenShareStream;

  static const MethodChannel _mediaProjectionChannel =
      MethodChannel('ssna/teacher/media_projection');

  Future<void> _startMediaProjectionService() async {
    if (kIsWeb || !Platform.isAndroid) return;
    try {
      await _mediaProjectionChannel.invokeMethod('start');
      debugPrint('✅ Media projection service started');
    } catch (e) {
      debugPrint('⚠️ Failed to start media projection service: $e');
    }
  }

  Future<void> _stopMediaProjectionService() async {
    if (kIsWeb || !Platform.isAndroid) return;
    try {
      await _mediaProjectionChannel.invokeMethod('stop');
      debugPrint('✅ Media projection service stopped');
    } catch (e) {
      debugPrint('⚠️ Failed to stop media projection service: $e');
    }
  }

  /// Configure TURN server (relay-only for global calls)
  void configureTurnServer(Map<String, dynamic>? turnConfig) {
    if (turnConfig == null) {
      debugPrint('⚠️ Student: No TURN config provided');
      return;
    }

    final urls = turnConfig['urls'] as List?;
    final username = turnConfig['username'] as String?;
    final credential = turnConfig['credential'] as String?;

    if (urls == null || urls.isEmpty) {
      debugPrint('⚠️ Student: TURN config missing URLs');
      return;
    }

    debugPrint('🔧 Teacher: TURN urls=${urls.join(', ')} user=${username ?? 'null'}');

    _iceServers = {
      'iceServers': [
        {
          'urls': urls,
          'username': username,
          'credential': credential,
        }
      ],
      'iceTransportPolicy': 'relay', // Force TURN relay (no P2P) - teacher/student never on same network
      'iceCandidatePoolSize': 10,
      'sdpSemantics': 'unified-plan', // Modern WebRTC standard
    };

    debugPrint('✅ Student: TURN relay server configured (relay-only mode - no P2P)');
  }

  /// Connect to signaling server
  void connect(String userId, String username,
      {String? socketUrl, String? socketRoomId}) {
    // Use provided socketUrl or fallback to stored one
    final url = socketUrl ?? _socketUrl ?? AppConfig.serverUrl;
    _socketUrl = url;
    _userId = userId; // Store for later use in startCall
    _username = username; // Store for caller name

    debugPrint('🔌 Connecting to signaling server: $url');

    _preflightSocketCheck(url);

    final options = <String, dynamic>{
      'transports': ['websocket'],
      'path': '/socket.io',
      'timeout': 20000,
      'forceNew': true,
      'reconnection': true,
      'autoConnect': true,
    };

    socket = IO.io(url, options);
    socket!.connect();

    socket!.onConnect((_) {
      debugPrint('✅ Connected to signaling server');
      socket!.emit('join-room', {
        'userId': socketRoomId ?? userId,
        'username': username,
        'role': 'teacher',
      });
      notifyListeners(); // Notify UI that socket is now connected
    });

    socket!.onConnectError((error) {
      debugPrint('❌ Socket connection error: $error');
      notifyListeners();
    });

    socket!.onError((error) {
      debugPrint('❌ Socket error: $error');
    });

    socket!.io.on('open', (_) {
      debugPrint('🔌 Manager open');
    });
    socket!.io.on('error', (error) {
      debugPrint('❌ Manager error: $error');
    });
    socket!.io.on('close', (reason) {
      debugPrint('🔌 Manager close: $reason');
    });
    socket!.io.on('reconnect_attempt', (attempt) {
      debugPrint('🔁 Manager reconnect attempt: $attempt');
    });
    socket!.io.on('reconnect_error', (error) {
      debugPrint('❌ Manager reconnect error: $error');
    });

    socket!.onDisconnect((_) {
      debugPrint('❌ Disconnected from signaling server');
      notifyListeners(); // Notify UI that socket is now disconnected
      // Auto-reconnect after a short delay if we have user info
      if (_userId != null && _username != null) {
        debugPrint('🔄 Attempting to reconnect in 3 seconds...');
        Future.delayed(const Duration(seconds: 3), () {
          if (socket == null || !socket!.connected) {
            debugPrint('🔄 Reconnecting to signaling server...');
            connect(_userId!, _username!, socketUrl: _socketUrl);
          }
        });
      }
    });

    _setupSignalingListeners();

    // Notify listeners about initial connection state
    Future.delayed(const Duration(milliseconds: 100), () {
      notifyListeners();
    });
  }

  Future<void> _preflightSocketCheck(String baseUrl) async {
    try {
      final healthUri = Uri.parse('$baseUrl/health');
      final healthResp = await http.get(healthUri).timeout(
            const Duration(seconds: 5),
          );
      debugPrint('🩺 Health check: ${healthResp.statusCode}');
    } catch (e) {
      debugPrint('❌ Health check failed: $e');
    }

    try {
      final socketUri =
          Uri.parse('$baseUrl/socket.io/?EIO=4&transport=polling');
      final socketResp = await http.get(socketUri).timeout(
            const Duration(seconds: 5),
          );
      final body = socketResp.body;
      final preview = body.length > 120 ? body.substring(0, 120) : body;
      debugPrint(
          '🧪 Socket polling check: ${socketResp.statusCode}, body=${preview}');

      final sidMatch = RegExp(r'"sid":"([^"]+)"').firstMatch(body);
      final sid = sidMatch?.group(1);
      if (sid != null) {
        final postUri =
            Uri.parse('$baseUrl/socket.io/?EIO=4&transport=polling&sid=$sid');
        final postResp = await http
            .post(
              postUri,
              headers: {'Content-Type': 'text/plain;charset=UTF-8'},
              body: '40',
            )
            .timeout(const Duration(seconds: 5));
        final postPreview =
            postResp.body.length > 120 ? postResp.body.substring(0, 120) : postResp.body;
        debugPrint(
            '🧪 Socket polling POST: ${postResp.statusCode}, body=${postPreview}');
      } else {
        debugPrint('⚠️ Socket polling check: sid not found');
      }
    } catch (e) {
      debugPrint('❌ Socket polling check failed: $e');
    }

    try {
      final wsUri =
          Uri.parse(baseUrl.replaceFirst('http', 'ws') + '/socket.io/?EIO=4&transport=websocket');
      final ws = await WebSocket.connect(wsUri.toString())
          .timeout(const Duration(seconds: 5));
      debugPrint('🧪 WebSocket check: connected');
      await ws.close();
    } catch (e) {
      debugPrint('❌ WebSocket check failed: $e');
    }
  }

  void setAccountDisabledHandler(void Function(String message) handler) {
    _accountDisabledHandler = handler;
  }

  void clearAccountDisabledHandler() {
    _accountDisabledHandler = null;
  }

  void _setupSignalingListeners() {
    // Incoming call
    socket!.on('webrtc-offer', (data) async {
      debugPrint('📞 Incoming call from ${data['callerName']}');
      callerInfo = data;
      _currentMediaMode = (data['mediaMode'] as String?) ?? 'video';

      // Start 60-second timeout for incoming call
      _startIncomingCallTimeout();

      // Notify listeners safely - if app is backgrounded and widgets deactivated, this may throw
      try {
        notifyListeners();
      } catch (e) {
        debugPrint('⚠️ notifyListeners failed (app likely backgrounded): $e');
        // This is OK - native notification will handle the call UI
      }

      if (_shouldAutoReconnectWith(data)) {
        debugPrint(
            '🔄 Auto-reconnect: attempting to answer ${data['callerName']} automatically');
        _autoAcceptIncomingCall();
      }
    });

    // Answer received
    socket!.on('webrtc-answer', (data) async {
      debugPrint('✅ Answer received');
      await peerConnection!.setRemoteDescription(
        RTCSessionDescription(data['answer']['sdp'], data['answer']['type']),
      );
    });

    // ICE candidate received
    socket!.on('webrtc-ice-candidate', (data) async {
      debugPrint('🧊 ICE candidate received');

      try {
        // Extract candidate data safely
        final candidateData = data['candidate'];
        final candidateStr = candidateData['candidate']?.toString();
        final sdpMid = candidateData['sdpMid']?.toString();
        final sdpMLineIndex = candidateData['sdpMLineIndex'] as int?;

        if (candidateStr == null) {
          debugPrint('⚠️ Invalid ICE candidate data: candidate string is null');
          return;
        }

        final candidate = RTCIceCandidate(
          candidateStr,
          sdpMid,
          sdpMLineIndex,
        );

        // If peer connection exists, add candidate immediately
        if (peerConnection != null) {
          try {
            await peerConnection!.addCandidate(candidate);
            debugPrint('✅ ICE candidate added');
          } catch (e) {
            debugPrint('⚠️ Error adding ICE candidate: $e');
          }
        } else {
          // Otherwise, queue it for later
          debugPrint('📦 Queuing ICE candidate (peer connection not ready)');
          _pendingIceCandidates.add(candidate);
        }
      } catch (e) {
        debugPrint('❌ Error processing ICE candidate: $e');
      }
    });

    // Call ended
    socket!.on('webrtc-call-end', (data) {
      debugPrint('📴 Call ended by remote');
      _cleanupCall();
    });

    // Call rejected
    socket!.on('webrtc-call-rejected', (data) {
      debugPrint('❌ Call rejected');
      endCall();
    });

    socket!.on('incoming-call-cancelled', (data) {
      debugPrint('ℹ️ Incoming call cancelled: ${data['reason']}');
      _cancelIncomingCallTimeout(); // Cancel timeout when caller cancels
      callerInfo = null;
      _resetAutoReconnectState();
      notifyListeners();
    });

    socket!.on('webrtc-ice-restart-request', (data) async {
      await _handleRemoteIceRestartRequest();
    });

    // Fresh offer request (when student comes online after delay)
    socket!.on('request-fresh-offer', (data) async {
      debugPrint('🔄 Server requesting fresh offer for student who came online late');
      await _handleFreshOfferRequest(data);
    });

    // Admin monitoring events
    socket!.on('admin-webrtc-offer', (data) async {
      await _handleAdminOffer(data);
    });

    socket!.on('admin-ice-candidate', (data) async {
      if (adminPeerConnection != null && data['candidate'] != null) {
        try {
          final candidateData = data['candidate'];
          final candidate = RTCIceCandidate(
            candidateData['candidate']?.toString(),
            candidateData['sdpMid']?.toString(),
            candidateData['sdpMLineIndex'] as int?,
          );
          await adminPeerConnection!.addCandidate(candidate);
          debugPrint('✅ Admin ICE candidate added');
        } catch (e) {
          debugPrint('❌ Failed to add admin ICE candidate: $e');
        }
      }
    });

    // Screen sharing event
    socket!.on('webrtc-screen-share', (data) {
      final isSharing = data['isSharing'] as bool? ?? false;
      debugPrint('🖥️ Screen share status updated: $isSharing');
      isTeacherSharingScreen = isSharing;
      notifyListeners();
    });

    socket!.on('video-upgrade-request', (data) async {
      final enable = data['enable'] == true;
      debugPrint('🎥 Video upgrade request: enable=$enable');
      if (enable) {
        await _enableLocalVideoTrack();
      } else {
        await _disableLocalVideoTrack();
      }
    });

    socket!.on('account-status-changed', (data) {
      try {
        final targetUserId = data is Map ? data['userId'] : null;
        final isActive = data is Map ? data['isActive'] != false : true;
        if (targetUserId == _userId && !isActive) {
          _accountDisabledHandler
              ?.call('Your account has been disabled by an administrator.');
        }
      } catch (e) {
        debugPrint('⚠️ Error handling account status change: $e');
      }
    });

    // Message events - for real-time messaging
    socket!.on('receive-message', (data) {
      debugPrint('📨 Student: Received message via WebSocket');
      // Trigger callback for message received
      if (_onMessageReceived != null) {
        _onMessageReceived!(data);
      }
    });

    // User online/offline status events
    socket!.on('user-status-changed', (data) {
      try {
        final userId = data is Map ? data['userId'] : null;
        final isOnline = data is Map ? data['isOnline'] == true : false;
        final role = data is Map ? data['role'] : null;

        if (userId != null && role == 'student') {
          debugPrint('👤 Teacher: User status changed: $userId -> ${isOnline ? "online" : "offline"}');
          if (_onUserStatusChanged != null) {
            _onUserStatusChanged!(userId, isOnline);
          }
        }
      } catch (e) {
        debugPrint('⚠️ Error handling user status change: $e');
      }
    });
  }

  // Callback for message received events
  Function(Map<String, dynamic>)? _onMessageReceived;

  /// Set callback for when a message is received
  void onMessageReceived(Function(Map<String, dynamic>) callback) {
    _onMessageReceived = callback;
  }

  /// Send a message via WebSocket
  void sendMessage(Map<String, dynamic> messageData) {
    if (socket != null && socket!.connected) {
      socket!.emit('send-message', messageData);
      debugPrint('📤 Student: Sent message via WebSocket');
    } else {
      debugPrint('⚠️ Student: Socket not connected, cannot send message');
    }
  }

  /// Request camera and microphone permissions
  Future<bool> _requestPermissions() async {
    try {
      debugPrint('🔐 Teacher: Requesting camera and microphone permissions...');
      debugPrint('🔐 Platform: ${Platform.operatingSystem} ${Platform.operatingSystemVersion}');

      // On desktop platforms (macOS, Windows, Linux), skip permission_handler
      // The OS will show permission dialogs automatically when accessing camera/mic
      if (Platform.isMacOS || Platform.isWindows || Platform.isLinux) {
        debugPrint('🖥️ Desktop platform: Skipping permission_handler (OS will handle permissions)');
        return true;
      }

      // Check current status first
      final cameraStatusBefore = await Permission.camera.status;
      final microphoneStatusBefore = await Permission.microphone.status;
      debugPrint('📷 Camera status BEFORE request: $cameraStatusBefore');
      debugPrint('🎤 Microphone status BEFORE request: $microphoneStatusBefore');

      // Request permissions
      debugPrint('📱 Calling Permission.camera.request()...');
      final cameraStatus = await Permission.camera.request();
      debugPrint('📱 Camera request returned: $cameraStatus');

      debugPrint('📱 Calling Permission.microphone.request()...');
      final microphoneStatus = await Permission.microphone.request();
      debugPrint('📱 Microphone request returned: $microphoneStatus');

      debugPrint('📷 Camera permission AFTER: $cameraStatus');
      debugPrint('🎤 Microphone permission AFTER: $microphoneStatus');

      if (cameraStatus.isGranted && microphoneStatus.isGranted) {
        debugPrint('✅ Teacher: All permissions granted');
        return true;
      } else {
        debugPrint('❌ Teacher: Permissions denied - Camera: $cameraStatus, Microphone: $microphoneStatus');

        // Check if permanently denied
        if (cameraStatus.isPermanentlyDenied || microphoneStatus.isPermanentlyDenied) {
          debugPrint('⚠️ WARNING: Permissions permanently denied. User must enable in Settings.');
        }

        return false;
      }
    } catch (e, stackTrace) {
      debugPrint('❌ Teacher: Error requesting permissions: $e');
      debugPrint('❌ Stack trace: $stackTrace');
      return false;
    }
  }

  Map<String, dynamic> _buildVideoConstraints({String? overrideLevel}) {
    final effectiveLevel = overrideLevel ??
        ((_settingsService?.hdVideo == false && _currentVideoQuality == 'high')
            ? 'medium'
            : _currentVideoQuality);
    final selectedProfileKey = effectiveLevel;
    final profile = _videoQualityProfiles[selectedProfileKey] ??
        _videoQualityProfiles['high']!;

    // Define bitrate targets based on quality level
    final maxBitrate = effectiveLevel == 'high'
        ? 2500000  // 2.5 Mbps for high quality
        : effectiveLevel == 'medium'
        ? 1800000  // 1.8 Mbps for medium quality
        : 1200000; // 1.2 Mbps for low quality

    return {
      'facingMode': 'user',
      'width': {'ideal': profile['width']},
      'height': {'ideal': profile['height']},
      'frameRate': {'ideal': profile['frameRate']},
      'advanced': [
        {'aspectRatio': 16 / 9}, // Maintain 16:9 aspect ratio
      ],
    };
  }

  void _setNetworkWarning(String message) {
    final normalized = message.trim();
    if (_hasWeakNetwork && _networkStatusMessage == normalized) {
      return;
    }
    _hasWeakNetwork = true;
    _networkStatusMessage = normalized;
    notifyListeners();
  }

  void _clearNetworkWarning() {
    if (!_hasWeakNetwork && _networkStatusMessage == null) {
      return;
    }
    _hasWeakNetwork = false;
    _networkStatusMessage = null;
    notifyListeners();
  }

  void _cancelNetworkDisconnectTimer() {
    _networkDisconnectTimer?.cancel();
    _networkDisconnectTimer = null;
    _networkDisconnectTime = null;
    debugPrint('⏱️ Teacher: Network disconnect timer cancelled');
  }

  /// Ensure local video track is properly attached after network reconnection
  Future<void> _ensureLocalVideoTrackAfterReconnection() async {
    if (peerConnection == null || localStream == null) {
      debugPrint('⚠️ Teacher: Cannot ensure video track - peer connection or local stream is null');
      return;
    }

    try {
      // Check if we have a local video track
      final videoTracks = localStream!.getVideoTracks();
      if (videoTracks.isEmpty) {
        debugPrint('ℹ️ Teacher: No local video track to re-attach (audio-only mode)');
        return;
      }

      final localVideoTrack = videoTracks.first;

      // Check if peer connection has a video sender
      final senders = await peerConnection!.getSenders();
      RTCRtpSender? videoSender;

      for (final sender in senders) {
        if (sender.track != null && sender.track!.kind == 'video') {
          videoSender = sender;
          break;
        }
      }

      if (videoSender == null) {
        // No video sender exists - add the video track
        debugPrint('🔧 Teacher: No video sender found, adding video track to peer connection');
        await peerConnection!.addTrack(localVideoTrack, localStream!);
        debugPrint('✅ Teacher: Video track added to peer connection after reconnection');
      } else if (videoSender.track == null || videoSender.track!.id != localVideoTrack.id) {
        // Video sender exists but track is missing or different - replace it
        debugPrint('🔧 Teacher: Replacing video track in sender after reconnection');
        await videoSender.replaceTrack(localVideoTrack);
        debugPrint('✅ Teacher: Video track replaced in sender after reconnection');
      } else {
        // Video sender has the correct track already
        debugPrint('✅ Teacher: Video track already properly attached');
      }

      // Ensure the video track is enabled
      if (!localVideoTrack.enabled) {
        debugPrint('🔧 Teacher: Enabling video track after reconnection');
        localVideoTrack.enabled = true;
      }

      debugPrint('✅ Teacher: Local video track verification complete');
    } catch (e) {
      debugPrint('❌ Teacher: Error ensuring local video track: $e');
    }
  }

  /// Manually set caller info (for when app starts from killed state)
  void setManualCallerInfo(Map<String, dynamic> info) {
    debugPrint('📞 Manually setting caller info: $info');
    callerInfo = info;
    _currentMediaMode = info['mediaMode'] ?? 'video';
    _startIncomingCallTimeout(); // Start timeout for manual calls too
    notifyListeners(); // This will trigger _handleWebRTCChanges in dashboard
  }

  /// Start timeout for incoming call (auto-reject after 60 seconds)
  void _startIncomingCallTimeout() {
    _cancelIncomingCallTimeout(); // Cancel any existing timeout
    _incomingCallTimeout = Timer(const Duration(seconds: 60), () {
      debugPrint('⏱️ Incoming call timed out (60 seconds) - auto-rejecting');
      if (callerInfo != null) {
        rejectCall(); // Auto-reject the call
      }
    });
    debugPrint('⏱️ Started 60-second timeout for incoming call');
  }

  /// Cancel incoming call timeout
  void _cancelIncomingCallTimeout() {
    _incomingCallTimeout?.cancel();
    _incomingCallTimeout = null;
  }

  /// Answer incoming call
  Future<void> answerCall() async {
    if (callerInfo == null) return;

    // Cancel the incoming call timeout
    _cancelIncomingCallTimeout();

    // Wait for socket to connect if not ready (app started from killed state)
    if (socket == null || !socket!.connected) {
      debugPrint('⏳ Socket not connected yet, waiting before answering...');
      int attempts = 0;
      while ((socket == null || !socket!.connected) && attempts < 10) {
        await Future.delayed(const Duration(milliseconds: 300));
        attempts++;
      }
      if (socket == null || !socket!.connected) {
        debugPrint('❌ Socket still not connected after waiting, cannot answer call');
        return;
      }
      debugPrint('✅ Socket connected, proceeding with answer');
    }

    try {
      // On iOS, skip permission_handler and let getUserMedia handle permissions
      // getUserMedia will automatically show iOS permission dialogs
      if (Platform.isIOS) {
        debugPrint('📱 iOS detected: Skipping permission_handler, getUserMedia will request permissions');
      } else {
        // On Android, use permission_handler first
        bool permissionsGranted = false;
        try {
          permissionsGranted = await _requestPermissions();
        } catch (permError) {
          debugPrint('❌ Permission request failed: $permError');
          permissionsGranted = false;
        }

        if (!permissionsGranted) {
          debugPrint('❌ Student: Cannot answer call - permissions denied or failed');
          await rejectCall();
          return;
        }
      }

      // Initialize peer connection
      await _initializePeerConnection();

      final includeVideo = _currentMediaMode != 'audio';
      final videoConstraints = includeVideo ? _buildVideoConstraints() : null;

      final mediaConstraints = {
        'audio': {
          'echoCancellation': true,
          'noiseSuppression': true,
          'autoGainControl': true,
          'sampleRate': 48000, // High quality audio sample rate
          'channelCount': 1, // Mono for better bandwidth
          // Advanced echo cancellation (optional, ignored if not supported)
          'googEchoCancellation': true,
          'googAutoGainControl': true,
          'googNoiseSuppression': true,
          'googHighpassFilter': true,
          'googAudioMirroring': false,
        },
        'video': videoConstraints,
      };
      if (!includeVideo) {
        mediaConstraints.remove('video');
      }

      // Get local media (camera + mic)
      localStream = await navigator.mediaDevices.getUserMedia(mediaConstraints);

      // Enable speakerphone on iOS/Android (not earpiece)
      // Skip on desktop platforms (Windows/macOS/Linux) as it's not supported
      if (Platform.isAndroid || Platform.isIOS) {
        await Helper.setSpeakerphoneOn(true);
        debugPrint('🔊 Speakerphone enabled');
      } else {
        debugPrint('🔊 Skipping speakerphone (desktop platform)');
      }

      // Apply default microphone and camera settings
      final micDefault = _settingsService?.microphoneDefault ?? true;
      final cameraDefault = _settingsService?.cameraDefault ?? true;

      debugPrint('🎤 Microphone default: $micDefault');
      debugPrint('📹 Camera default: $cameraDefault');

      // Set initial enabled states based on settings
      localStream!.getAudioTracks().forEach((track) {
        track.enabled = micDefault;
      });

      localStream!.getVideoTracks().forEach((track) {
        track.enabled = cameraDefault;
      });

      // Add local stream to peer connection
      localStream!.getTracks().forEach((track) {
        peerConnection!.addTrack(track, localStream!);
      });

      // Apply bitrate constraints for better quality
      await _preferVideoCodec('VP8');
      await _applyBitrateConstraints();

      if (!includeVideo) {
        debugPrint('🎧 Student: Joined call in audio-only mode');
      }

      remoteUserId = callerInfo!['callerId'];
      remoteUserName = callerInfo!['callerName'];
      _isCaller = false;

      // Set remote description (offer)
      await peerConnection!.setRemoteDescription(
        RTCSessionDescription(
          callerInfo!['offer']['sdp'],
          callerInfo!['offer']['type'],
        ),
      );

      // Create answer
      final answer = await peerConnection!.createAnswer();
      await peerConnection!.setLocalDescription(answer);

      // Send answer to caller
      socket!.emit('webrtc-answer', {
        'callId': callerInfo!['callId'],
        'answer': {
          'sdp': answer.sdp,
          'type': answer.type,
        },
        'recipientId': callerInfo!['callerId'],
        'mediaMode': includeVideo ? 'video' : 'audio',
      });

      // Process any pending ICE candidates that arrived before peer connection was ready
      if (_pendingIceCandidates.isNotEmpty) {
        debugPrint(
            '📤 Processing ${_pendingIceCandidates.length} pending ICE candidates');
        for (final candidate in _pendingIceCandidates) {
          try {
            await peerConnection!.addCandidate(candidate);
            debugPrint('✅ Pending ICE candidate added');
          } catch (e) {
            debugPrint('⚠️ Error adding pending ICE candidate: $e');
          }
        }
        _pendingIceCandidates.clear();
        debugPrint('🧹 Cleared pending ICE candidates queue');
      }

      isInCall = true;
      currentCallId = callerInfo!['callId'];
      _resetAutoReconnectState();
      _resetIceRestartState();

      // Track call start time and log incoming call
      _callStartTime = DateTime.now();
      _logCallStart(
        studentId: callerInfo!['callerId'],
        studentName: callerInfo!['callerName'] ?? 'Unknown',
      );

      // Dismiss native CallIncomingActivity if it's open
      // NativeCallChannel.dismissCallActivity(currentCallId); // Desktop doesn't need this

      notifyListeners();
    } catch (e) {
      debugPrint('❌ Error answering call: $e');
      endCall();
    }
  }

  /// Start an outgoing call
  Future<void> startCall(String recipientId, String recipientName,
      {String? relationshipInfo}) async {
    try {
      debugPrint(
          '📞 Teacher: Starting call to $recipientName (ID: $recipientId)');

      // Verify socket is connected
      if (socket == null || !socket!.connected) {
        throw Exception('Socket is not connected. Cannot start call.');
      }
      debugPrint('✅ Socket connected: ${socket!.connected}');

      // On iOS, skip permission_handler and let getUserMedia handle permissions
      // On Android, check permissions first
      if (!Platform.isIOS) {
        final permissionsGranted = await _requestPermissions();
        if (!permissionsGranted) {
          debugPrint('❌ Teacher: Cannot start call - permissions denied');
          throw Exception(
              'Camera and microphone permissions are required for video calls');
        }
      } else {
        debugPrint('📱 iOS detected: getUserMedia will request permissions automatically');
      }

      _currentMediaMode = 'video';

      // Generate call ID
      currentCallId =
          'call_${DateTime.now().millisecondsSinceEpoch}_${DateTime.now().microsecond}';
      remoteUserId = recipientId;
      remoteUserName = recipientName;
      _isCaller = true;

      // Initialize peer connection
      await _initializePeerConnection();

      // Get video constraints based on adaptive profile
      final videoConstraints = _buildVideoConstraints();

      // Get local media (camera + mic)
      // On Windows, there's a known issue with flutter_webrtc where device names
      // with invalid UTF-8 characters cause crashes. This is a plugin-level issue.
      if (Platform.isWindows) {
        debugPrint('🖥️ Windows detected: Checking for UTF-8 device name issues...');
        debugPrint('');
        debugPrint('⚠️  IMPORTANT: If this call fails with FormatException:');
        debugPrint('    This is caused by camera/microphone device names containing');
        debugPrint('    invalid UTF-8 characters on Windows. Possible solutions:');
        debugPrint('    1. Update camera/microphone drivers');
        debugPrint('    2. Rename devices in Device Manager to use only ASCII');
        debugPrint('    3. Try unplugging/reconnecting external cameras');
        debugPrint('    4. Use built-in camera instead of external USB cameras');
        debugPrint('');

        // Try the call with a very long timeout to see if Windows permissions dialog appears
        try {
          debugPrint('🎥 Attempting getUserMedia (this may show Windows permission dialog)...');
          localStream = await navigator.mediaDevices.getUserMedia({
            'audio': true,
            'video': true,
          }).timeout(
            const Duration(seconds: 30),
            onTimeout: () {
              throw TimeoutException('getUserMedia timed out after 30 seconds');
            },
          );
          debugPrint('✅ Successfully got media stream on Windows!');
        } catch (e) {
          if (e.toString().contains('FormatException')) {
            debugPrint('');
            debugPrint('❌ FATAL: Cannot access camera/microphone due to device name UTF-8 error');
            debugPrint('   This is a known flutter_webrtc Windows plugin issue.');
            debugPrint('   Please try the solutions listed above.');
            debugPrint('');
          }
          rethrow;
        }
      } else {
        // Non-Windows platforms: use full constraints
        localStream = await navigator.mediaDevices.getUserMedia({
          'audio': {
            'echoCancellation': true,
            'noiseSuppression': true,
            'autoGainControl': true,
            'sampleRate': 48000,
            'channelCount': 1,
            'googEchoCancellation': true,
            'googAutoGainControl': true,
            'googNoiseSuppression': true,
            'googHighpassFilter': true,
            'googAudioMirroring': false,
          },
          'video': videoConstraints,
        });
      }

      // Enable speakerphone on iOS/Android
      if (Platform.isAndroid || Platform.isIOS) {
        await Helper.setSpeakerphoneOn(true);
        debugPrint('🔊 Speakerphone enabled');
      }

      // Apply default microphone and camera settings
      final micDefault = _settingsService?.microphoneDefault ?? true;
      final cameraDefault = _settingsService?.cameraDefault ?? true;

      localStream!.getAudioTracks().forEach((track) {
        track.enabled = micDefault;
      });

      localStream!.getVideoTracks().forEach((track) {
        track.enabled = cameraDefault;
      });

      // Add local stream to peer connection
      localStream!.getTracks().forEach((track) {
        peerConnection!.addTrack(track, localStream!);
      });

      // Apply bitrate constraints for better quality
      await _preferVideoCodec('VP8');
      await _applyBitrateConstraints();

      // Create offer
      final offer = await peerConnection!.createOffer();
      await peerConnection!.setLocalDescription(offer);

      // Send offer to recipient
      debugPrint('📤 Emitting webrtc-offer to $recipientName (ID: $recipientId)');
      debugPrint('   callId: $currentCallId');
      debugPrint('   callerId: $_userId');
      debugPrint('   callerName: ${_username ?? "Teacher"}');

      socket!.emit('webrtc-offer', {
        'callId': currentCallId,
        'recipientId': recipientId,
        'recipientName': recipientName,
        'callerId': _userId, // Use stored user ID instead of socket ID
        'callerName': _username ?? 'Teacher', // Use stored username
        'callerRole': 'teacher', // Teacher role (IMPORTANT: not 'student')
        'callerRelationship': null, // Teachers don't have relationship info
        'mediaMode': 'video',
        'offer': {
          'sdp': offer.sdp,
          'type': offer.type,
        },
      });

      isInCall = true;
      _resetAutoReconnectState();
      _resetIceRestartState();

      // Track call start time and log to server
      _callStartTime = DateTime.now();
      _logCallStart(studentId: recipientId, studentName: recipientName);

      notifyListeners();

      debugPrint('✅ Teacher: Call offer sent to $recipientName');
    } catch (e, stackTrace) {
      debugPrint('❌ Teacher: Error starting call: $e');
      debugPrint('Stack trace: $stackTrace');
      endCall();
      rethrow;
    }
  }

  /// Reject incoming call
  /// [fromNative] - true if this was triggered by native CallKit action (don't dismiss native UI again)
  Future<void> rejectCall({bool fromNative = false}) async {
    if (callerInfo == null) return;

    try {
      final callIdToReject = callerInfo!['callId'];

      // Log rejected call (create start and end log immediately)
      currentCallId = callIdToReject;
      _callStartTime = DateTime.now(); // Set briefly for rejection log
      _logCallStart(
        studentId: callerInfo!['callerId'],
        studentName: callerInfo!['callerName'] ?? 'Unknown',
      );
      // Wait a moment for the start log to complete
      await Future.delayed(const Duration(milliseconds: 100));
      _logCallEnd(endReason: 'user-rejected', status: 'rejected');
      currentCallId = null;
      _callStartTime = null;

      // Cancel the incoming call timeout
      _cancelIncomingCallTimeout();

      // Only dismiss native UI if this action was initiated from Flutter, not from native CallKit
      if (!fromNative) {
        // await NativeCallChannel.dismissCallActivity(callIdToReject, reason: 'rejected'); // Desktop doesn't need this
      }

      // Wait for socket to connect if not ready (app started from killed state)
      if (socket == null || !socket!.connected) {
        debugPrint('⏳ Socket not connected yet, waiting...');
        int attempts = 0;
        while ((socket == null || !socket!.connected) && attempts < 10) {
          await Future.delayed(const Duration(milliseconds: 300));
          attempts++;
        }
        if (socket == null || !socket!.connected) {
          debugPrint('❌ Socket still not connected after waiting, cannot reject call');
          callerInfo = null;
          remoteUserId = null;
          notifyListeners();
          return;
        }
      }

      socket!.emit('webrtc-call-rejected', {
        'callId': callIdToReject,
        'recipientId': callerInfo!['callerId'],
        'reason': 'user-rejected',
      });

      debugPrint('✅ Call rejected successfully');
    } catch (e) {
      debugPrint('❌ Error in rejectCall: $e');
    } finally {
      // Always clean up state even if there was an error
      callerInfo = null;
      remoteUserId = null;
      notifyListeners();
    }
  }

  /// Clean up call resources without emitting end event
  void _cleanupCall({bool triggeredByConnectionFailure = false}) {
    // Prevent multiple cleanup calls
    if (_isCleaningUp) {
      debugPrint('⚠️ Cleanup already in progress, skipping');
      return;
    }

    _isCleaningUp = true;
    debugPrint('🧹 Starting cleanup...');

    // Stop quality monitoring
    _stopQualityMonitoring();
    _stopIceStatsLogging();
    _relayQualityCap = null;
    _lastRelayDecisionAt = null;

    // Cancel incoming call timeout if active
    _cancelIncomingCallTimeout();

    // Cancel network disconnect timer if active
    _cancelNetworkDisconnectTimer();
    _isNetworkDisconnected = false;

    // Update state FIRST to immediately trigger UI close
    isInCall = false;
    String? tempCallId = currentCallId;
    final String? previousRemoteId = remoteUserId;
    final String? previousRemoteName = remoteUserName;
    final bool wasIncomingCall = !_isCaller && previousRemoteId != null;
    currentCallId = null;
    callerInfo = null;
    remoteUserId = null;
    remoteUserName = null;
    _isCaller = false;
    _callStartTime = null; // Reset call start time
    _resetIceRestartState();

    // Notify listeners immediately for fast UI response
    notifyListeners();

    // Then do cleanup operations asynchronously
    Future.microtask(() {
      _stopMediaProjectionService();

      // Close peer connection
      peerConnection?.close();
      peerConnection = null;

      // Close admin peer connection if exists
      if (adminPeerConnection != null) {
        adminPeerConnection!.close();
        adminPeerConnection = null;
        debugPrint('🧹 Admin peer connection closed');
      }

      // Stop admin stream if exists
      if (adminStream != null) {
        adminStream!.getTracks().forEach((track) => track.stop());
        _safeDisposeStream(adminStream, label: 'Admin');
        adminStream = null;
      }

      // Stop screen share stream if exists
      if (_screenShareStream != null) {
        _screenShareStream!.getTracks().forEach((track) => track.stop());
        _safeDisposeStream(_screenShareStream, label: 'Screen Share');
        _screenShareStream = null;
        debugPrint('🧹 Screen share stream cleaned up');
      }

      // Reset screen sharing state
      _isScreenSharingLocal = false;
      debugPrint('🧹 Screen sharing state reset');

      // Stop local stream
      if (localStream != null) {
        localStream!.getTracks().forEach((track) => track.stop());
        _safeDisposeStream(localStream, label: 'Local');
        localStream = null;
      }

      // Stop remote stream
      remoteStream?.getTracks().forEach((track) => track.stop());
      _safeDisposeStream(remoteStream, label: 'Remote');
      remoteStream = null;

      // Clear any pending ICE candidates
      if (_pendingIceCandidates.isNotEmpty) {
        debugPrint(
            '🧹 Clearing ${_pendingIceCandidates.length} pending ICE candidates on call end');
        _pendingIceCandidates.clear();
      }

      _clearNetworkWarning();
      _isCleaningUp = false;
      debugPrint('✅ Cleanup complete');

      if (triggeredByConnectionFailure && wasIncomingCall) {
        _enableAutoReconnect(previousRemoteId!, previousRemoteName);
      } else {
        _resetAutoReconnectState();
      }
    });
  }

  /// End active call
  void endCall() {
    // Log call end before cleanup (which clears currentCallId)
    _logCallEnd(endReason: 'user-ended');

    if (currentCallId != null) {
      try {
        // Check socket is not null and connected before emitting
        if (socket != null && socket!.connected) {
          final payload = {
            'callId': currentCallId,
          };
          if (remoteUserId != null) {
            payload['recipientId'] = remoteUserId;
          }
          socket!.emit('webrtc-call-end', payload);
          debugPrint('✅ Teacher: Sent call-end signal to student');
        } else {
          debugPrint('⚠️ Teacher: Socket not connected, cannot send call-end signal');
        }
      } catch (e) {
        debugPrint('❌ Teacher: Error sending call-end signal: $e');
      }
    }

    // Always cleanup local resources even if emit fails
    _cleanupCall();
  }

  /// Toggle audio (mute/unmute)
  Future<void> toggleAudio() async {
    if (localStream == null) return;

    final audioTracks = localStream!.getAudioTracks();
    if (audioTracks.isNotEmpty) {
      final enabled = audioTracks[0].enabled;
      audioTracks.forEach((track) {
        track.enabled = !enabled;
      });
      debugPrint('🎤 Audio ${!enabled ? "enabled" : "muted"}');
      notifyListeners();
    }
  }

  /// Toggle video (camera on/off)
  Future<void> toggleVideo() async {
    if (localStream == null) return;

    final videoTracks = localStream!.getVideoTracks();
    if (videoTracks.isNotEmpty) {
      final enabled = videoTracks[0].enabled;
      videoTracks.forEach((track) {
        track.enabled = !enabled;
      });
      debugPrint('📹 Video ${!enabled ? "enabled" : "disabled"}');
      notifyListeners();
    }
  }

  /// Start screen sharing
  Future<void> startScreenShare() async {
    try {
      await _startMediaProjectionService();
      final mediaStream = await _createScreenShareStream();

      if (peerConnection != null && mediaStream.getVideoTracks().isNotEmpty) {
        final videoTrack = mediaStream.getVideoTracks()[0];
        final senders = await peerConnection!.getSenders();
        final sender = senders.firstWhere(
          (sender) => sender.track?.kind == 'video',
        );
        await sender.replaceTrack(videoTrack);
        await _preferVideoCodec('VP8');
        _screenShareStream = mediaStream;
        _isScreenSharingLocal = true;
        videoTrack.onEnded = () {
          if (_isScreenSharingLocal) {
            stopScreenShare();
          }
        };
        await _applyBitrateConstraints();
        debugPrint('🖥️ Screen sharing started');
        notifyListeners();
      }
    } catch (e) {
      debugPrint('❌ Screen share error: $e');
      rethrow;
    }
  }

  /// Create the media stream for screen sharing.
  /// Desktop builds (Windows/macOS/Linux) must provide a concrete
  /// `deviceId` or `getDisplayMedia` throws "source not found".
  Future<MediaStream> _createScreenShareStream() async {
    // Keep screen share stable on weak networks by capping resolution/fps.
    final quality = _currentVideoQuality;
    final width = quality == 'high'
        ? 854
        : quality == 'medium'
        ? 640
        : quality == 'low'
        ? 480
        : 426;
    final height = quality == 'high'
        ? 480
        : quality == 'medium'
        ? 360
        : quality == 'low'
        ? 270
        : 240;
    final fps = quality == 'high'
        ? 15
        : quality == 'medium'
        ? 12
        : 10;

    final Map<String, dynamic> videoConstraints = {
      'frameRate': {
        'ideal': fps,
        'max': fps,
      },
      'width': {
        'ideal': width,
        'max': width,
      },
      'height': {
        'ideal': height,
        'max': height,
      },
    };

    if (!kIsWeb && (Platform.isWindows || Platform.isLinux || Platform.isMacOS)) {
      final sources = await desktopCapturer.getSources(
        types: [SourceType.Screen],
      );

      if (sources.isEmpty) {
        throw Exception('No desktop capture sources available');
      }

      videoConstraints['deviceId'] = {'exact': sources.first.id};
    }

    return navigator.mediaDevices.getDisplayMedia({
      'video': videoConstraints,
    });
  }

  /// Stop screen sharing
  Future<void> stopScreenShare() async {
    try {
      if (localStream != null && peerConnection != null) {
        if (_screenShareStream != null) {
          for (final track in _screenShareStream!.getTracks()) {
            track.stop();
          }
          _screenShareStream = null;
        }
        final videoTrack = localStream!.getVideoTracks()[0];
        final senders = await peerConnection!.getSenders();
        final sender = senders.firstWhere(
          (sender) => sender.track?.kind == 'video',
        );
        await sender.replaceTrack(videoTrack);
        _isScreenSharingLocal = false;
        await _stopMediaProjectionService();
        await _applyBitrateConstraints();
        debugPrint('🖥️ Screen sharing stopped');
        notifyListeners();
      }
    } catch (e) {
      debugPrint('❌ Stop screen share error: $e');
      rethrow;
    }
  }

  Future<void> _preferVideoCodec(String codecName) async {
    if (peerConnection == null) return;

    try {
      final transceivers = await peerConnection!.getTransceivers();
      RTCRtpTransceiver? videoTransceiver;
      for (final transceiver in transceivers) {
        if (transceiver.sender.track?.kind == 'video') {
          videoTransceiver = transceiver;
          break;
        }
      }
      if (videoTransceiver == null) return;

      final caps = await getRtpSenderCapabilities('video');
      final codecs = caps.codecs ?? [];
      if (codecs.isEmpty) return;

      final preferred = <RTCRtpCodecCapability>[];
      final needle = codecName.toLowerCase();
      for (final codec in codecs) {
        if (codec.mimeType.toLowerCase().contains(needle)) {
          preferred.add(codec);
        }
      }
      if (preferred.isEmpty) return;
      for (final codec in codecs) {
        if (!codec.mimeType.toLowerCase().contains(needle)) {
          preferred.add(codec);
        }
      }

      await videoTransceiver.setCodecPreferences(preferred);
      debugPrint('🎛️ Preferred $codecName for video');
    } catch (e) {
      debugPrint('⚠️ Failed to set codec preference ($codecName): $e');
    }
  }

  void _enableAutoReconnect(String remoteId, String? remoteName) {
    _lastDisconnectedRemoteId = remoteId;
    _lastDisconnectedRemoteName = remoteName;
    _autoReconnectPending = true;
    _autoReconnectAttempts = 0;
    _autoReconnectExpiryTimer?.cancel();
    _autoReconnectExpiryTimer = Timer(const Duration(seconds: 45), () {
      debugPrint('⌛ Auto-reconnect window expired');
      _resetAutoReconnectState();
    });
    debugPrint('🔄 Auto-reconnect enabled for $remoteName ($remoteId)');
  }

  void _resetAutoReconnectState() {
    _autoReconnectPending = false;
    _autoReconnectAttempts = 0;
    _lastDisconnectedRemoteId = null;
    _lastDisconnectedRemoteName = null;
    _autoReconnectExpiryTimer?.cancel();
    _autoReconnectExpiryTimer = null;
  }

  bool _shouldAutoReconnectWith(Map<String, dynamic>? data) {
    if (!_autoReconnectPending || data == null) {
      return false;
    }

    final callerId = data['callerId'];
    return callerId != null && callerId == _lastDisconnectedRemoteId;
  }

  void _autoAcceptIncomingCall() {
    if (!_shouldAutoReconnectWith(callerInfo)) {
      return;
    }

    if (_autoReconnectAttempts >= _maxAutoReconnectAttempts) {
      debugPrint('❌ Auto-reconnect attempts exhausted');
      _resetAutoReconnectState();
      return;
    }

    _autoReconnectAttempts += 1;
    final attemptNumber = _autoReconnectAttempts;
    debugPrint(
        '🔁 Auto-reconnect attempt $attemptNumber for $_lastDisconnectedRemoteName');

    Future.microtask(() async {
      try {
        await answerCall();
        debugPrint('✅ Auto-reconnect succeeded on attempt $attemptNumber');
        _resetAutoReconnectState();
      } catch (e) {
        debugPrint('⚠️ Auto-reconnect attempt $attemptNumber failed: $e');
        if (_autoReconnectAttempts < _maxAutoReconnectAttempts) {
          Future.delayed(const Duration(seconds: 2), _autoAcceptIncomingCall);
        } else {
          _resetAutoReconnectState();
        }
      }
    });
  }

  Future<void> _initializePeerConnection() async {
    debugPrint('🧊 Teacher: ICE config before peer connection: $_iceServers');
    peerConnection = await createPeerConnection(_iceServers);

    // Handle ICE candidates
    peerConnection!.onIceCandidate = (candidate) {
      // For outgoing calls, send to remoteUserId; for incoming calls, send to callerId
      final recipientId = remoteUserId ?? callerInfo!['callerId'];

      socket!.emit('webrtc-ice-candidate', {
        'candidate': {
          'candidate': candidate.candidate,
          'sdpMid': candidate.sdpMid,
          'sdpMLineIndex': candidate.sdpMLineIndex,
        },
        'recipientId': recipientId,
      });
    };

    // Handle remote stream
    peerConnection!.onTrack = (event) {
      debugPrint('🎥 Remote track received');
      if (event.streams.isNotEmpty) {
        remoteStream = event.streams[0];
        notifyListeners();
      }
    };

    // Handle connection state changes
    peerConnection!.onConnectionState = (state) {
      debugPrint('🔗 Connection state: $state');
      _handleConnectionStateChange(state);
    };
  }

  void _handleConnectionStateChange(RTCPeerConnectionState state) {
    if (state == RTCPeerConnectionState.RTCPeerConnectionStateConnected) {
      _connectionDropCount = 0;
      _awaitingIceRestart = false;

      // Network reconnected - cancel disconnect timer
      if (_isNetworkDisconnected) {
        _cancelNetworkDisconnectTimer();
        _isNetworkDisconnected = false;
        _clearNetworkWarning();
        debugPrint('✅ Teacher: Network reconnected - call resumed');

        // Re-add local video track if it's missing after reconnection
        _ensureLocalVideoTrackAfterReconnection();

        notifyListeners();
      } else {
        _clearNetworkWarning();
      }

      // Start proactive quality monitoring
      _startQualityMonitoring();
      _startIceStatsLogging();
      debugPrint('✅ Teacher: WebRTC connection established - quality monitoring active');
      return;
    }

    if (state == RTCPeerConnectionState.RTCPeerConnectionStateDisconnected ||
        state == RTCPeerConnectionState.RTCPeerConnectionStateFailed) {

      // Start 30-second disconnect timer on first disconnection
      if (!_isNetworkDisconnected) {
        _isNetworkDisconnected = true;
        _networkDisconnectTime = DateTime.now();
        _setNetworkWarning('Network Lost - Reconnecting...');

        _networkDisconnectTimer = Timer(const Duration(seconds: 30), () {
          debugPrint('❌ Teacher: Network reconnection timeout - ending call');
          _setNetworkWarning('Network connection lost. Call ended.');
          Future.delayed(const Duration(milliseconds: 500), () {
            endCall();
          });
        });

        debugPrint('⏱️ Teacher: Started 30-second network reconnection timer');
      }

      // Try ICE restart recovery
      if (_tryIceRestartRecovery()) {
        return;
      }
    }
  }

  bool _tryIceRestartRecovery() {
    if (currentCallId == null || remoteUserId == null || socket == null) {
      return false;
    }

    _connectionDropCount += 1;

    if (_connectionDropCount == 1) {
      _downgradeVideoQuality();
    } else if (_connectionDropCount >= 2) {
      _downgradeVideoQuality(forceLow: true);
    }

    if (_connectionDropCount > 3) {
      return false;
    }

    _requestIceRestart();
    return true;
  }

  void _requestIceRestart() {
    if (_awaitingIceRestart ||
        socket == null ||
        remoteUserId == null ||
        currentCallId == null) {
      return;
    }

    debugPrint('♻️ Student: Requesting ICE restart from remote peer');
    _awaitingIceRestart = true;
    socket!.emit('webrtc-ice-restart-request', {
      'callId': currentCallId,
      'recipientId': remoteUserId,
    });

    _iceRestartTimeout?.cancel();
    _iceRestartTimeout = Timer(const Duration(seconds: 12), () {
      _awaitingIceRestart = false;
    });
  }

  Future<void> _handleRemoteIceRestartRequest() async {
    if (peerConnection == null || socket == null) {
      return;
    }

    debugPrint('♻️ Student: Handling incoming ICE restart request');

    if (!_isCaller) {
      // Forward request to caller so they can generate a fresh offer
      _requestIceRestart();
      return;
    }

    try {
      final offer = await peerConnection!.createOffer({'iceRestart': true});
      await peerConnection!.setLocalDescription(offer);

      socket!.emit('webrtc-offer', {
        'callId': currentCallId,
        'recipientId': remoteUserId,
        'recipientName': remoteUserName,
        'callerId': _userId,
        'callerName': _username ?? 'Student',
        'callerRole': 'student',
        'iceRestart': true,
        'offer': {
          'sdp': offer.sdp,
          'type': offer.type,
        },
      });
    } catch (e) {
      debugPrint('❌ Student: Failed to generate ICE restart offer: $e');
    }
  }

  /// Handle server request for fresh offer (when student comes online late)
  Future<void> _handleFreshOfferRequest(Map<String, dynamic> data) async {
    if (socket == null || peerConnection == null) {
      debugPrint('⚠️ Cannot generate fresh offer - no socket or peer connection');
      return;
    }

    final requestedCallId = data['callId'] as String?;
    final studentId = data['recipientId'] as String?;
    final studentName = data['recipientName'] as String?;

    if (requestedCallId == null || studentId == null) {
      debugPrint('❌ Fresh offer request missing required fields');
      return;
    }

    // Verify this is for our current call
    if (requestedCallId != currentCallId) {
      debugPrint('⚠️ Fresh offer request for different call ($requestedCallId vs $currentCallId), ignoring');
      return;
    }

    debugPrint('🔄 Teacher: Generating fresh offer for $studentName who came online late');

    try {
      // Create new offer (this will have fresh ICE candidates)
      final freshOffer = await peerConnection!.createOffer();
      await peerConnection!.setLocalDescription(freshOffer);

      // Send the fresh offer to the student
      socket!.emit('webrtc-offer', {
        'callId': currentCallId,
        'recipientId': studentId,
        'recipientName': studentName ?? 'Student',
        'callerId': _userId,
        'callerName': _username ?? 'Teacher',
        'callerRole': 'teacher',
        'mediaMode': _currentMediaMode,
        'offer': {
          'sdp': freshOffer.sdp,
          'type': freshOffer.type,
        },
      });

      debugPrint('✅ Teacher: Fresh offer sent to $studentName');
    } catch (e) {
      debugPrint('❌ Teacher: Failed to generate fresh offer: $e');
    }
  }

  Future<void> _applyVideoQualityLevel(String level) async {
    if (_currentVideoQuality == level || localStream == null) {
      return;
    }

    final profile = _videoQualityProfiles[level];
    if (profile == null) {
      return;
    }

    final currentVideoTracks = localStream!.getVideoTracks();
    if (currentVideoTracks.isEmpty) {
      _currentVideoQuality = level;
      return;
    }

    final oldTrack = currentVideoTracks.first;

    try {
      final replacementStream = await navigator.mediaDevices.getUserMedia({
        'video': _buildVideoConstraints(overrideLevel: level),
        'audio': false,
      });

      final newTrack = replacementStream.getVideoTracks().first;

      RTCRtpSender? videoSender;
      if (peerConnection != null) {
        final senders = await peerConnection!.getSenders();
        for (final sender in senders) {
          if (sender.track != null && sender.track!.kind == 'video') {
            videoSender = sender;
            break;
          }
        }
      }

      if (videoSender != null) {
        await videoSender.replaceTrack(newTrack);
      }

      localStream!.removeTrack(oldTrack);
      oldTrack.stop();
      localStream!.addTrack(newTrack);

      await replacementStream.dispose();

      _currentVideoQuality = level;
      notifyListeners();
    } catch (e) {
      debugPrint('⚠️ Student: Failed to apply video quality $level: $e');
    }
  }

  Future<void> _downgradeVideoQuality({bool forceLow = false}) async {
    final targetLevel =
        forceLow ? 'low' : (_currentVideoQuality == 'high' ? 'medium' : 'low');

    if (_currentVideoQuality == targetLevel) {
      return;
    }

    debugPrint('🔽 Student: Downgrading video quality to $targetLevel');
    await _applyVideoQualityLevel(targetLevel);
    _setNetworkWarning(
        'Video quality reduced to ${targetLevel.toUpperCase()} to keep the call connected.');
  }

  /// Start proactive quality monitoring (like Teacher app)
  void _startQualityMonitoring() {
    if (_qualityMonitorTimer != null || peerConnection == null) {
      _lastQualityMetrics = null;
      return;
    }

    debugPrint('📊 Student: Starting adaptive quality monitor');
    _lastQualityMetrics = null;
    _lastQualityChangeAt = null;

    // Monitor quality every 5 seconds
    _qualityMonitorTimer = Timer.periodic(const Duration(seconds: 5), (_) {
      _evaluateVideoQuality();
    });
  }

  void _startIceStatsLogging() {
    if (_iceStatsTimer != null || peerConnection == null) {
      return;
    }

    _iceStatsTimer = Timer.periodic(const Duration(seconds: 10), (_) {
      _logSelectedIcePair();
    });
  }

  void _stopIceStatsLogging() {
    if (_iceStatsTimer != null) {
      _iceStatsTimer!.cancel();
      _iceStatsTimer = null;
    }
  }

  Future<void> _logSelectedIcePair() async {
    if (peerConnection == null) {
      return;
    }

    try {
      final stats = await peerConnection!.getStats();
      dynamic selectedPair;

      for (final report in stats) {
        if (report.type == 'candidate-pair') {
          final values = report.values;
          final isSelected = values['selected'] == true;
          final isNominated = values['nominated'] == true;
          final state = values['state']?.toString();
          if (isSelected || (isNominated && state == 'succeeded')) {
            selectedPair = report;
            break;
          }
        }
      }

      if (selectedPair == null) {
        debugPrint('🧊 Teacher: No selected ICE pair yet');
        return;
      }

      final values = selectedPair.values;
      final localId = values['localCandidateId'];
      final remoteId = values['remoteCandidateId'];
      String? localType;
      String? remoteType;
      String? localProtocol;
      String? remoteProtocol;
      String? localAddress;
      String? remoteAddress;
      int? localPort;
      int? remotePort;

      final currentRtt = values['currentRoundTripTime'];
      final availableOutgoingBitrate = values['availableOutgoingBitrate'];
      final bytesSent = values['bytesSent'];
      final bytesReceived = values['bytesReceived'];
      final totalRoundTripTime = values['totalRoundTripTime'];

      for (final report in stats) {
        if (report.type == 'local-candidate' && report.id == localId) {
          localType = report.values['candidateType']?.toString();
          localProtocol = report.values['protocol']?.toString();
          localAddress = report.values['address']?.toString() ?? report.values['ip']?.toString();
          localPort = report.values['port'] as int?;
        }
        if (report.type == 'remote-candidate' && report.id == remoteId) {
          remoteType = report.values['candidateType']?.toString();
          remoteProtocol = report.values['protocol']?.toString();
          remoteAddress = report.values['address']?.toString() ?? report.values['ip']?.toString();
          remotePort = report.values['port'] as int?;
        }
      }

      final isRelay =
          (localType?.toLowerCase() == 'relay') || (remoteType?.toLowerCase() == 'relay');
      _applyRelayQualityCap(isRelay: isRelay, currentRtt: currentRtt);

      debugPrint(
          '🧊 Teacher: ICE selected local=$localType/$localProtocol $localAddress:$localPort '
          'remote=$remoteType/$remoteProtocol $remoteAddress:$remotePort '
          'rtt=$currentRtt totalRtt=$totalRoundTripTime outBitrate=$availableOutgoingBitrate '
          'bytesSent=$bytesSent bytesRecv=$bytesReceived');
    } catch (e) {
      debugPrint('⚠️ Teacher: Failed to read ICE stats: $e');
    }
  }

  int _qualityRank(String level) {
    const order = ['ultralow', 'low', 'medium', 'high'];
    return order.indexOf(level);
  }

  void _applyRelayQualityCap({required bool isRelay, required dynamic currentRtt}) {
    if (!isInCall) {
      return;
    }

    final rttSeconds = currentRtt is num ? currentRtt.toDouble() : null;
    String? targetCap;

    if (isRelay && rttSeconds != null) {
      if (rttSeconds >= 0.9) {
        targetCap = 'low';
      } else if (rttSeconds >= 0.6) {
        targetCap = 'medium';
      }
    }

    if (_relayQualityCap == targetCap) {
      return;
    }

    final now = DateTime.now();
    if (_lastRelayDecisionAt != null &&
        now.difference(_lastRelayDecisionAt!).inSeconds < 10) {
      return;
    }

    _lastRelayDecisionAt = now;
    _relayQualityCap = targetCap;

    if (targetCap != null &&
        _qualityRank(_currentVideoQuality) > _qualityRank(targetCap)) {
      debugPrint('📉 Teacher: Relay RTT high, capping bitrate for $targetCap');
      _currentVideoQuality = targetCap;
      _applyBitrateConstraints();
    } else if (targetCap == null) {
      debugPrint('✅ Teacher: Relay RTT stable, removing quality cap');
    }
  }

  /// Stop quality monitoring when call ends
  void _stopQualityMonitoring() {
    if (_qualityMonitorTimer != null) {
      _qualityMonitorTimer!.cancel();
      _qualityMonitorTimer = null;
      debugPrint('🛑 Student: Stopped quality monitoring');
    }
    _lastQualityMetrics = null;
    _lastQualityChangeAt = null;
  }

  /// Evaluate video quality using WebRTC stats (proactive detection)
  Future<void> _evaluateVideoQuality() async {
    if (peerConnection == null) {
      return;
    }

    try {
      // Get WebRTC statistics
      final stats = await peerConnection!.getStats();

      // Find outbound and remote inbound video stats
      dynamic outboundVideo;
      dynamic remoteInboundVideo;
      for (final report in stats) {
        if (report.type == 'outbound-rtp' && report.values['kind'] == 'video') {
          outboundVideo = report;
          continue;
        }
        if (report.type == 'remote-inbound-rtp' &&
            report.values['kind'] == 'video') {
          remoteInboundVideo = report;
        }
      }

      if (outboundVideo == null) {
        return;
      }

      final values = outboundVideo.values;
      final timestamp = values['timestamp'] as num? ?? 0;
      final bytesSent = values['bytesSent'] as num? ?? 0;
      final packetsSent = values['packetsSent'] as num? ?? 0;
      final packetsLost = values['packetsLost'] as num? ?? 0;

      final remoteLoss = remoteInboundVideo?.values['packetsLost'] as num? ?? 0;
      final remoteReceived =
          remoteInboundVideo?.values['packetsReceived'] as num? ?? 0;
      final remoteJitterSeconds =
          remoteInboundVideo?.values['jitter'] as num? ?? 0;
      final jitterMs = remoteJitterSeconds * 1000;

      // Need previous metrics to calculate deltas
      if (_lastQualityMetrics != null) {
        final timeDelta = timestamp - (_lastQualityMetrics!['timestamp'] as num);
        final bytesDelta = bytesSent - (_lastQualityMetrics!['bytesSent'] as num);
        final sentDelta = packetsSent - (_lastQualityMetrics!['packetsSent'] as num);
        final lostDelta = packetsLost - (_lastQualityMetrics!['packetsLost'] as num);
        final remoteLostDelta =
            remoteLoss - (_lastQualityMetrics!['remotePacketsLost'] as num? ?? 0);
        final remoteRecvDelta =
            remoteReceived - (_lastQualityMetrics!['remotePacketsReceived'] as num? ?? 0);

        if (timeDelta > 0 && bytesDelta >= 0 && sentDelta >= 0) {
          // Calculate current bitrate (bits per second)
          final bitrate = (bytesDelta * 8 * 1000) / timeDelta;

          // Calculate packet loss ratio
          final remoteTotalDelta = remoteLostDelta + remoteRecvDelta;
          final lossRatio = remoteTotalDelta > 0
              ? remoteLostDelta / remoteTotalDelta
              : (sentDelta > 0 ? lostDelta / sentDelta : 0.0);

          debugPrint(
              '📊 Student: Quality stats - Bitrate: ${(bitrate / 1000).toStringAsFixed(0)} Kbps, '
              'Loss: ${(lossRatio * 100).toStringAsFixed(1)}%, '
              'Jitter: ${jitterMs.toStringAsFixed(0)} ms');

          // Degrade quality if high packet loss or low bitrate
          if (lossRatio >= 0.04 || jitterMs >= 45 || bitrate < 600000) {
            debugPrint('📉 Student: High packet loss or low bitrate detected');
            await _degradeVideoQuality();
          }
          // Upgrade quality if good conditions
          else if (lossRatio <= 0.01 && jitterMs <= 25 && bitrate > 1200000) {
            await _upgradeVideoQuality();
          }
        }
      }

      // Store current metrics for next comparison
      _lastQualityMetrics = {
        'timestamp': timestamp,
        'bytesSent': bytesSent,
        'packetsSent': packetsSent,
        'packetsLost': packetsLost,
        'remotePacketsLost': remoteLoss,
        'remotePacketsReceived': remoteReceived,
      };
    } catch (error) {
      debugPrint('⚠️ Student: Failed to read WebRTC stats: $error');
    }
  }

  /// Degrade video quality due to poor network conditions
  Future<void> _degradeVideoQuality() async {
    if (_lastQualityChangeAt != null) {
      final timeSinceLastChange = DateTime.now().difference(_lastQualityChangeAt!);
      if (timeSinceLastChange.inSeconds < 8) {
        return;
      }
    }

    final qualityLadder = {'high': 'medium', 'medium': 'low', 'low': 'ultralow', 'ultralow': 'ultralow'};
    final nextLevel = qualityLadder[_currentVideoQuality] ?? 'ultralow';

    if (nextLevel == _currentVideoQuality) {
      return;
    }

    debugPrint('🔽 Student: Degrading video quality to $nextLevel');
    _lastQualityChangeAt = DateTime.now();
    await _applyAdaptiveVideoQuality(nextLevel);
    _setNetworkWarning(
        'Weak internet detected. Video quality reduced to ${nextLevel.toUpperCase()} for stability.');
  }

  /// Upgrade video quality when network conditions improve
  Future<void> _upgradeVideoQuality() async {
    // Avoid rapid quality toggles - wait 15 seconds between upgrades
    if (_lastQualityChangeAt != null) {
      final timeSinceLastChange = DateTime.now().difference(_lastQualityChangeAt!);
      if (timeSinceLastChange.inSeconds < 15) {
        return;
      }
    }

    final qualityLadder = {'ultralow': 'low', 'low': 'medium', 'medium': 'high', 'high': 'high'};
    final nextLevel = qualityLadder[_currentVideoQuality] ?? 'high';

    if (nextLevel == _currentVideoQuality) {
      return;
    }

    if (_relayQualityCap != null &&
        _qualityRank(nextLevel) > _qualityRank(_relayQualityCap!)) {
      return;
    }

    debugPrint('🔼 Student: Upgrading video quality to $nextLevel');
    _lastQualityChangeAt = DateTime.now();
    await _applyAdaptiveVideoQuality(nextLevel);
    _clearNetworkWarning();
    debugPrint('✅ Student: Connection stable, quality upgraded to ${nextLevel.toUpperCase()}');
  }

  Future<void> _applyAdaptiveVideoQuality(String level) async {
    if (_currentVideoQuality == level) {
      return;
    }
    if (_relayQualityCap != null &&
        _qualityRank(level) > _qualityRank(_relayQualityCap!)) {
      return;
    }

    _currentVideoQuality = level;
    await _applyBitrateConstraints();
    notifyListeners();
  }

  /// Apply bitrate constraints to improve call quality
  Future<void> _applyBitrateConstraints() async {
    if (peerConnection == null) return;

    try {
      final senders = await peerConnection!.getSenders();

      for (final sender in senders) {
        if (sender.track == null) continue;

        final parameters = sender.parameters;
        if (parameters == null) continue;

        // Apply constraints based on track type
        if (sender.track!.kind == 'video') {
          final isScreenShare = _isScreenSharingLocal;
          // Video bitrate based on current quality level
          final maxBitrate = isScreenShare
              ? (_currentVideoQuality == 'high'
                  ? 900000
                  : _currentVideoQuality == 'medium'
                  ? 650000
                  : _currentVideoQuality == 'low'
                  ? 400000
                  : 250000)
              : _currentVideoQuality == 'high'
              ? 1000000  // 1.0 Mbps cap for high quality
              : _currentVideoQuality == 'medium'
              ? 700000  // 700 Kbps for medium quality
              : _currentVideoQuality == 'low'
              ? 500000  // 500 Kbps for low quality
              : 300000;  // 300 Kbps for ultra low quality

          final scaleDownBy = isScreenShare
              ? (_currentVideoQuality == 'high'
                  ? 1.0
                  : _currentVideoQuality == 'medium'
                  ? 1.3
                  : _currentVideoQuality == 'low'
                  ? 1.8
                  : 2.2)
              : _currentVideoQuality == 'high'
              ? 1.0
              : _currentVideoQuality == 'medium'
              ? 1.2
              : _currentVideoQuality == 'low'
              ? 1.6
              : 2.2;

          parameters.degradationPreference = isScreenShare
              ? RTCDegradationPreference.MAINTAIN_FRAMERATE
              : RTCDegradationPreference.BALANCED;

          parameters.encodings = [
            RTCRtpEncoding(
              maxBitrate: maxBitrate,
              minBitrate: isScreenShare
                  ? (maxBitrate * 0.4).toInt()
                  : (maxBitrate * 0.25).toInt(),
              maxFramerate: isScreenShare
                  ? (_currentVideoQuality == 'high'
                      ? 15
                      : _currentVideoQuality == 'medium'
                      ? 12
                      : 10)
                  : _videoQualityProfiles[_currentVideoQuality]?['frameRate'] ??
                      30,
              scaleResolutionDownBy: scaleDownBy,
              scalabilityMode: isScreenShare ? 'L1T1' : null,
            ),
          ];

          await sender.setParameters(parameters);
          debugPrint('📊 Video bitrate set: max=${(maxBitrate / 1000000).toStringAsFixed(1)} Mbps');
        } else if (sender.track!.kind == 'audio') {
          // Audio bitrate - optimize for voice
          parameters.encodings = [
            RTCRtpEncoding(
              maxBitrate: 64000,  // 64 Kbps - good quality for voice
              minBitrate: 32000,  // 32 Kbps minimum
            ),
          ];

          await sender.setParameters(parameters);
          debugPrint('📊 Audio bitrate set: 64 Kbps');
        }
      }
    } catch (e) {
      debugPrint('⚠️ Failed to apply bitrate constraints: $e');
    }
  }

  void _resetIceRestartState() {
    _connectionDropCount = 0;
    _awaitingIceRestart = false;
    _iceRestartTimeout?.cancel();
    _iceRestartTimeout = null;
    _currentVideoQuality = 'high';
  }

  Future<void> _safeDisposeStream(MediaStream? stream, {required String label}) async {
    if (stream == null) return;
    try {
      // Check if stream still has active tracks before disposing
      final tracks = stream.getTracks();
      if (tracks.isEmpty) {
        debugPrint('ℹ️ $label stream has no tracks, skipping dispose');
        return;
      }

      await stream.dispose();
      debugPrint('🧹 $label stream disposed');
    } catch (e) {
      // Silently ignore "stream not found" errors as stream may already be disposed
      if (e.toString().contains('not found') || e.toString().contains('MediaStreamDisposeFailed')) {
        debugPrint('ℹ️ $label stream already disposed');
      } else {
        debugPrint('⚠️ Failed to dispose $label stream: $e');
      }
    }
  }

  /// Handle admin WebRTC offer for monitoring
  Future<void> _handleAdminOffer(Map<String, dynamic> data) async {
    try {
      debugPrint('👮 Student: Received admin WebRTC offer');

      // Ensure we have local stream (reuse existing if in call)
      if (localStream == null) {
        await navigator.mediaDevices.getUserMedia({
          'audio': {
            'echoCancellation': true,
            'noiseSuppression': true,
            'autoGainControl': true,
            'sampleRate': 48000,
            'channelCount': 1,
            // Advanced echo cancellation (optional, ignored if not supported)
            'googEchoCancellation': true,
            'googAutoGainControl': true,
            'googNoiseSuppression': true,
            'googHighpassFilter': true,
            'googAudioMirroring': false,
          },
          'video': {
            'facingMode': 'user',
            'width': {'ideal': 1280},
            'height': {'ideal': 720},
          },
        }).then((stream) {
          localStream = stream;
        });
      }

      // Create separate peer connection for admin
      adminPeerConnection = await createPeerConnection(_iceServers);

      // Add local stream to admin peer connection
      if (localStream != null) {
        localStream!.getTracks().forEach((track) {
          adminPeerConnection!.addTrack(track, localStream!);
        });
      }

      // Handle admin's stream (for intervention mode)
      adminPeerConnection!.onTrack = (event) {
        debugPrint('👮 Student: Received admin stream for intervention');
        if (event.streams.isNotEmpty) {
          adminStream = event.streams[0];
          debugPrint('✅ Admin stream stored, ready for UI display');
          // Notify listeners so UI can update to show admin's video/audio
          notifyListeners();
        }
      };

      // Handle ICE candidates for admin
      adminPeerConnection!.onIceCandidate = (candidate) {
        if (candidate.candidate != null) {
          final userId = data['adminId'] ?? data['targetId'];
          socket!.emit('admin-ice-candidate', {
            'targetId': userId,
            'adminId': userId,
            'sourceId': socket!.id,
            'callId': data['callId'],
            'candidate': {
              'candidate': candidate.candidate,
              'sdpMid': candidate.sdpMid,
              'sdpMLineIndex': candidate.sdpMLineIndex,
            },
          });
        }
      };

      // Set remote description (admin's offer)
      await adminPeerConnection!.setRemoteDescription(
        RTCSessionDescription(
          data['offer']['sdp'],
          data['offer']['type'],
        ),
      );

      // Create answer
      final answer = await adminPeerConnection!.createAnswer();
      await adminPeerConnection!.setLocalDescription(answer);

      // Send answer back to admin
      final userId = data['adminId'] ?? data['targetId'];
      socket!.emit('admin-webrtc-answer', {
        'targetId': userId,
        'adminId': userId,
        'sourceId': socket!.id,
        'callId': data['callId'],
        'answer': {
          'sdp': answer.sdp,
          'type': answer.type,
        },
      });

      debugPrint('✅ Student: Admin monitoring connection established');
    } catch (e) {
      debugPrint('❌ Student: Failed to handle admin offer: $e');
    }
  }

  /// Disconnect from signaling server
  void disconnect() {
    endCall();
    socket?.disconnect();
    socket = null;
    _resetAutoReconnectState();
    _resetIceRestartState();
  }

  Future<void> _enableLocalVideoTrack() async {
    try {
      debugPrint('🎥 Student: Enabling camera on teacher request');
      _currentMediaMode = 'video';
      final stream = await navigator.mediaDevices.getUserMedia({
        'video': _buildVideoConstraints(),
        'audio': false,
      });

      final track = stream.getVideoTracks().first;
      if (localStream == null) {
        localStream = stream;
      } else {
        localStream!.addTrack(track);
      }

      if (peerConnection != null) {
        final senders = await peerConnection!.getSenders();
        RTCRtpSender? videoSender;
        for (final sender in senders) {
          if (sender.track != null && sender.track!.kind == 'video') {
            videoSender = sender;
            break;
          }
        }
        if (videoSender != null) {
          await videoSender.replaceTrack(track);
        } else {
          await peerConnection!.addTrack(track, localStream!);
        }
      }
      notifyListeners();
    } catch (e) {
      debugPrint('❌ Student: Failed to enable camera: $e');
    }
  }

  Future<void> _disableLocalVideoTrack() async {
    try {
      debugPrint('🎥 Student: Disabling camera on teacher request');
      _currentMediaMode = 'audio';
      final tracks = localStream?.getVideoTracks();
      if (tracks != null) {
        for (final track in tracks) {
          track.enabled = false;
          await track.stop();
          localStream?.removeTrack(track);
        }
      }

      if (peerConnection != null) {
        final senders = await peerConnection!.getSenders();
        for (final sender in senders) {
          if (sender.track != null && sender.track!.kind == 'video') {
            await sender.replaceTrack(null);
          }
        }
      }
      notifyListeners();
    } catch (e) {
      debugPrint('❌ Student: Failed to disable camera: $e');
    }
  }

  /// Log call start to server
  Future<void> _logCallStart({
    required String studentId,
    required String studentName,
  }) async {
    if (currentCallId == null || _userId == null) return;

    try {
      final url = Uri.parse('${AppConfig.baseUrl}/api/call-logs/start');
      final response = await http.post(
        url,
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'callId': currentCallId,
          'teacherId': _userId,
          'teacherName': _username ?? 'Teacher',
          'teacherEmail': '', // Email not available in teacher app
          'studentId': studentId,
          'studentName': studentName,
          'studentEmail': '', // Email not available in teacher app
          'direction': 'outgoing',
          'startTime': DateTime.now().toIso8601String(),
        }),
      );

      if (response.statusCode == 200) {
        debugPrint('✅ Teacher: Call log created successfully');
      } else {
        debugPrint('⚠️ Teacher: Failed to create call log: ${response.statusCode} ${response.body}');
      }
    } catch (e) {
      debugPrint('❌ Teacher: Error logging call start: $e');
    }
  }

  /// Log call end to server
  Future<void> _logCallEnd({String? endReason, String? status}) async {
    if (currentCallId == null || _callStartTime == null) return;

    try {
      final endTime = DateTime.now();
      final duration = endTime.difference(_callStartTime!).inSeconds;

      final url = Uri.parse('${AppConfig.baseUrl}/api/call-logs/end');
      final response = await http.post(
        url,
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'callId': currentCallId,
          'endTime': endTime.toIso8601String(),
          'duration': duration,
          'status': status ?? 'completed',
          'endReason': endReason,
        }),
      );

      if (response.statusCode == 200) {
        debugPrint('✅ Teacher: Call log updated successfully (duration: ${duration}s, status: ${status ?? "completed"})');
      } else if (response.statusCode == 404) {
        // Call log not found - this can happen if call ended before start log was created
        debugPrint('ℹ️ Teacher: Call log not found (call may have ended before start log was created)');
      } else {
        debugPrint('⚠️ Teacher: Failed to update call log: ${response.statusCode} ${response.body}');
      }
    } catch (e) {
      debugPrint('❌ Teacher: Error logging call end: $e');
    }
  }

  @override
  void dispose() {
    disconnect();
    super.dispose();
  }
}
