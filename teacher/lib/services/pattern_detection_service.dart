import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';
import 'package:image/image.dart' as img;
import 'dart:io';
import 'package:path_provider/path_provider.dart';
import 'package:cloud_firestore/cloud_firestore.dart';

import '../models/detection_alert.dart';

/// Service for real-time pattern detection in video streams
/// Monitors teacher's camera and screen share for suspicious patterns
class PatternDetectionService extends ChangeNotifier {
  // Text recognition
  late TextRecognizer _textRecognizer;
  bool _isInitialized = false;
  bool _isDetectionActive = false;

  // Pattern matching
  final List<String> _suspiciousPatterns = [
    // Arabic/Urdu patterns for cheating detection
    'جواب',  // Answer
    'امتحان', // Exam
    'سوال',  // Question
    'حل',    // Solution
    'نقل',   // Copy

    // English patterns
    'answer',
    'exam',
    'test',
    'solution',
    'cheat',
    'copy',

    // Add more patterns as needed
  ];

  // Detection state
  Timer? _detectionTimer;
  RTCVideoRenderer? _currentRenderer;
  String? _teacherId;
  String? _teacherName;
  String? _studentId;
  String? _studentName;

  // Firestore instance
  final FirebaseFirestore _firestore = FirebaseFirestore.instance;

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
  Future<void> initialize() async {
    if (_isInitialized) return;

    try {
      // Initialize text recognizer with Arabic script support
      _textRecognizer = TextRecognizer(
        script: TextRecognitionScript.devanagiri, // Supports Arabic/Urdu
      );

      _isInitialized = true;
      debugPrint('✅ PatternDetectionService initialized');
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

  /// Add custom patterns to detect
  void addPatterns(List<String> patterns) {
    _suspiciousPatterns.addAll(patterns);
    debugPrint('✅ Added ${patterns.length} custom patterns');
  }

  /// Clear custom patterns
  void clearCustomPatterns() {
    _suspiciousPatterns.clear();
    debugPrint('🧹 Cleared custom patterns');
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
      // Capture frame as image
      final imageData = await _captureFrame(_currentRenderer!);
      if (imageData == null) {
        debugPrint('⚠️ Failed to capture frame');
        return;
      }

      // Save to temporary file for ML Kit
      final tempFile = await _saveToTempFile(imageData);

      // Recognize text
      final inputImage = InputImage.fromFilePath(tempFile.path);
      final recognizedText = await _textRecognizer.processImage(inputImage);

      // Clean up temp file
      await tempFile.delete();

      if (recognizedText.text.isEmpty) {
        return; // No text detected
      }

      debugPrint('📝 Detected text: ${recognizedText.text}');

      // Check for suspicious patterns
      final matchedPatterns = _checkForPatterns(recognizedText.text);

      if (matchedPatterns.isNotEmpty) {
        _totalDetections++;
        debugPrint('🚨 Pattern detected! Matched: $matchedPatterns');

        // Check cooldown before sending alert
        if (_shouldSendAlert()) {
          await _sendAlert(
            detectedText: recognizedText.text,
            matchedKeywords: matchedPatterns,
            screenshotData: imageData,
            source: source,
          );
        }
      }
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
      // This returns a ByteBuffer with RGBA data
      final frameData = await videoTrack.captureFrame();

      if (frameData == null) {
        debugPrint('⚠️ Failed to capture frame data');
        return null;
      }

      // Get frame dimensions
      final width = renderer.videoWidth ?? 640;
      final height = renderer.videoHeight ?? 480;

      debugPrint('📸 Captured frame: ${width}x$height, ${frameData.lengthInBytes} bytes');

      // Convert RGBA ByteBuffer to image
      final imageData = await _convertRGBAToJPEG(
        frameData.asUint8List(),
        width,
        height,
      );

      return imageData;
    } catch (e) {
      debugPrint('❌ Error capturing frame: $e');
      return null;
    }
  }

  /// Convert RGBA frame data to JPEG image
  Future<Uint8List> _convertRGBAToJPEG(
    Uint8List rgbaData,
    int width,
    int height,
  ) async {
    try {
      // Create image from RGBA data
      final image = img.Image.fromBytes(
        width: width,
        height: height,
        bytes: rgbaData.buffer,
        order: img.ChannelOrder.rgba,
      );

      // Encode as JPEG (smaller file size for transmission)
      final jpegData = img.encodeJpg(image, quality: 85);

      debugPrint('✅ Converted frame to JPEG: ${jpegData.length} bytes');
      return Uint8List.fromList(jpegData);
    } catch (e) {
      debugPrint('❌ Error converting RGBA to JPEG: $e');
      rethrow;
    }
  }

  /// Save image data to temporary file
  Future<File> _saveToTempFile(Uint8List imageData) async {
    final tempDir = await getTemporaryDirectory();
    final timestamp = DateTime.now().millisecondsSinceEpoch;
    final file = File('${tempDir.path}/frame_$timestamp.jpg');
    await file.writeAsBytes(imageData);
    return file;
  }

  /// Check if text contains suspicious patterns
  List<String> _checkForPatterns(String text) {
    final lowerText = text.toLowerCase();
    final matched = <String>[];

    for (final pattern in _suspiciousPatterns) {
      if (lowerText.contains(pattern.toLowerCase())) {
        matched.add(pattern);
      }
    }

    return matched;
  }

  /// Check if enough time has passed since last alert
  bool _shouldSendAlert() {
    if (_lastAlertTime == null) return true;

    final timeSinceLastAlert = DateTime.now().difference(_lastAlertTime!);
    return timeSinceLastAlert >= _alertCooldown;
  }

  /// Send alert directly to Firestore (admin app listens to this)
  Future<void> _sendAlert({
    required String detectedText,
    required List<String> matchedKeywords,
    required Uint8List screenshotData,
    required DetectionSource source,
  }) async {
    if (_teacherId == null || _teacherName == null) {
      debugPrint('⚠️ Alert not configured properly');
      return;
    }

    try {
      // Convert screenshot to base64
      final screenshotBase64 = base64Encode(screenshotData);

      // Create alert data for Firestore
      final alertData = {
        // Teacher info
        'teacherId': _teacherId!,
        'teacherName': _teacherName!,

        // Student info
        'studentId': _studentId,
        'studentName': _studentName,

        // Detection details
        'detectedPattern': detectedText,
        'matchedKeywords': matchedKeywords,
        'confidenceScore': _calculateConfidence(matchedKeywords.length),
        'source': source.toString().split('.').last, // 'camera' or 'screenShare'

        // Screenshot (base64)
        'screenshot': screenshotBase64,

        // Metadata
        'timestamp': DateTime.now().toIso8601String(),
        'createdAt': FieldValue.serverTimestamp(),

        // Alert status
        'status': 'new',
        'reviewed': false,
        'reviewedBy': null,
        'reviewedAt': null,
        'notes': null,

        // Alert type
        'alertType': 'pattern_detection',
        'severity': _calculateSeverity(matchedKeywords.length, _calculateConfidence(matchedKeywords.length)),

        // Additional context
        'metadata': {
          'appVersion': '1.0.0',
          'platform': 'teacher-desktop',
        }
      };

      // Save to Firestore 'safety_alerts' collection
      final docRef = await _firestore.collection('safety_alerts').add(alertData);

      _alertsSent++;
      _lastAlertTime = DateTime.now();
      debugPrint('✅ Alert saved to Firestore with ID: ${docRef.id}');
      notifyListeners();

    } catch (e) {
      debugPrint('❌ Error sending alert to Firestore: $e');
    }
  }

  /// Calculate severity based on keywords and confidence
  String _calculateSeverity(int keywordCount, double confidence) {
    if (keywordCount >= 3 || confidence >= 0.9) {
      return 'high';
    } else if (keywordCount >= 2 || confidence >= 0.7) {
      return 'medium';
    }
    return 'low';
  }

  /// Calculate confidence score based on number of matches
  double _calculateConfidence(int matchCount) {
    if (matchCount == 0) return 0.0;
    if (matchCount == 1) return 0.6;
    if (matchCount == 2) return 0.8;
    return 0.95;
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
    _textRecognizer.close();
    super.dispose();
  }
}
