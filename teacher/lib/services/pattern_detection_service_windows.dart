import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:http/http.dart' as http;

import '../models/detection_alert.dart';

/// Windows-compatible Pattern Detection Service
/// Uses backend API for OCR processing instead of Google ML Kit
class PatternDetectionServiceWindows extends ChangeNotifier {
  bool _isInitialized = false;
  bool _isDetectionActive = false;

  // Backend API configuration
  String _backendUrl = 'http://localhost:3000'; // Default, will be configured

  // Detection state
  Timer? _detectionTimer;
  RTCVideoRenderer? _currentRenderer;
  String? _teacherId;
  String? _teacherName;
  String? _studentId;
  String? _studentName;

  // Cooldown to prevent spam alerts
  DateTime? _lastAlertTime;
  static const Duration _alertCooldown = Duration(seconds: 30);

  // Statistics
  int _totalDetections = 0;
  int _alertsSent = 0;

  bool get isInitialized => _isInitialized;
  bool get isDetectionActive => _isDetectionActive;
  int get totalDetections => _totalDetections;
  int get alertsSent => _alertsSent;

  /// Initialize the pattern detection service
  Future<void> initialize({String? backendUrl}) async {
    if (_isInitialized) return;

    try {
      if (backendUrl != null) {
        _backendUrl = backendUrl;
      }

      _isInitialized = true;
      debugPrint('✅ PatternDetectionService (Windows) initialized');
      debugPrint('   Backend URL: $_backendUrl');
    } catch (e) {
      debugPrint('❌ Failed to initialize PatternDetectionService: $e');
      rethrow;
    }
  }

  /// Configure detection for a specific call
  void configureForCall({
    required String teacherId,
    required String teacherName,
    String? studentId,
    String? studentName,
  }) {
    _teacherId = teacherId;
    _teacherName = teacherName;
    _studentId = studentId;
    _studentName = studentName;

    debugPrint('✅ Pattern detection configured for teacher: $teacherName');
  }

  /// Start detection on a video renderer (camera or screen share)
  Future<void> startDetection(
    RTCVideoRenderer renderer, {
    DetectionSource source = DetectionSource.camera,
    Duration interval = const Duration(seconds: 3),
  }) async {
    if (!_isInitialized) {
      debugPrint('⚠️ PatternDetectionService not initialized');
      return;
    }

    if (_isDetectionActive) {
      debugPrint('⚠️ Detection already active');
      return;
    }

    _currentRenderer = renderer;
    _isDetectionActive = true;

    debugPrint('🔍 Starting pattern detection (${source.toString().split('.').last})');

    // Start periodic frame analysis
    _detectionTimer = Timer.periodic(interval, (timer) async {
      if (!_isDetectionActive || _currentRenderer == null) {
        timer.cancel();
        return;
      }

      try {
        await _analyzeFrame(source);
      } catch (e) {
        debugPrint('❌ Error analyzing frame: $e');
      }
    });

    notifyListeners();
  }

  /// Stop detection
  void stopDetection() {
    if (!_isDetectionActive) return;

    _detectionTimer?.cancel();
    _detectionTimer = null;
    _currentRenderer = null;
    _isDetectionActive = false;

    debugPrint('🛑 Pattern detection stopped');
    notifyListeners();
  }

  /// Analyze a single frame from the video renderer
  Future<void> _analyzeFrame(DetectionSource source) async {
    if (_currentRenderer == null) return;

    try {
      // Capture frame as JPEG image
      final imageData = await _captureFrame(_currentRenderer!);
      if (imageData == null) {
        debugPrint('⚠️ Failed to capture frame');
        return;
      }

      // Send to backend for OCR processing
      await _processFrameOnBackend(imageData, source);

    } catch (e) {
      debugPrint('❌ Error in frame analysis: $e');
    }
  }

  /// Capture frame from RTCVideoRenderer
  Future<Uint8List?> _captureFrame(RTCVideoRenderer renderer) async {
    try {
      // Check if renderer is properly initialized
      if (renderer.textureId == null || renderer.srcObject == null) {
        debugPrint('⚠️ Renderer not ready for frame capture');
        return null;
      }

      // Get the video track from the renderer's stream
      final stream = renderer.srcObject;
      if (stream == null) {
        debugPrint('⚠️ No stream available in renderer');
        return null;
      }

      final videoTracks = stream.getVideoTracks();
      if (videoTracks.isEmpty) {
        debugPrint('⚠️ No video tracks available');
        return null;
      }

      final videoTrack = videoTracks.first;

      // Capture frame using flutter_webrtc's captureFrame method
      final frameData = await videoTrack.captureFrame();

      if (frameData == null) {
        debugPrint('⚠️ Failed to capture frame data');
        return null;
      }

      // Get frame dimensions
      final width = renderer.videoWidth ?? 640;
      final height = renderer.videoHeight ?? 480;

      debugPrint('📸 Captured frame: ${width}x$height, ${frameData.lengthInBytes} bytes');

      // Convert ByteBuffer to Uint8List
      // Note: captureFrame returns RGBA data, we need to convert to JPEG
      // For Windows, we'll send raw RGBA data to backend for processing
      return frameData.asUint8List();

    } catch (e) {
      debugPrint('❌ Error capturing frame: $e');
      return null;
    }
  }

  /// Send frame to backend API for OCR processing
  Future<void> _processFrameOnBackend(
    Uint8List frameData,
    DetectionSource source,
  ) async {
    if (_teacherId == null || _teacherName == null) {
      debugPrint('⚠️ Detection not configured properly');
      return;
    }

    try {
      // Convert frame to base64 for transmission
      final frameBase64 = base64Encode(frameData);

      // Prepare request payload
      final payload = {
        'teacherId': _teacherId!,
        'teacherName': _teacherName!,
        'studentId': _studentId,
        'studentName': _studentName,
        'source': source.toString().split('.').last,
        'frameData': frameBase64,
        'width': _currentRenderer?.videoWidth ?? 640,
        'height': _currentRenderer?.videoHeight ?? 480,
        'format': 'rgba', // Raw RGBA data
        'timestamp': DateTime.now().toIso8601String(),
      };

      // Send to backend API
      final response = await http.post(
        Uri.parse('$_backendUrl/api/pattern-detection/analyze-frame'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode(payload),
      ).timeout(const Duration(seconds: 10));

      if (response.statusCode == 200) {
        final result = jsonDecode(response.statusCode);

        if (result['patternDetected'] == true) {
          _totalDetections++;
          debugPrint('🚨 Pattern detected by backend!');
          debugPrint('   Matched keywords: ${result['matchedKeywords']}');

          // Backend has already saved to Firestore
          // Update local statistics
          _alertsSent++;
          _lastAlertTime = DateTime.now();
          notifyListeners();
        }
      } else {
        debugPrint('⚠️ Backend returned error: ${response.statusCode}');
      }

    } catch (e) {
      debugPrint('❌ Error communicating with backend: $e');
    }
  }

  /// Reset statistics
  void resetStats() {
    _totalDetections = 0;
    _alertsSent = 0;
    notifyListeners();
  }

  @override
  void dispose() {
    stopDetection();
    super.dispose();
  }
}
