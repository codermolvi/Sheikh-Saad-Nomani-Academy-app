import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:image/image.dart' as img;
import 'package:path_provider/path_provider.dart';
import 'package:http/http.dart' as http;

import '../models/detection_alert.dart';

/// Client-side Pattern Detection Service for Windows Desktop
/// Uses Tesseract OCR (works on Windows) + server.js API for database operations
class PatternDetectionServiceClient extends ChangeNotifier {
  bool _isInitialized = false;
  bool _isDetectionActive = false;

  // Pattern matching - Detect contact information sharing only
  // NOTE: Exam/test keywords are NOT included - only contact info detection
  final List<String> _suspiciousPatterns = [
    // ========== CONTACT INFORMATION - ENGLISH ==========
    'contact', 'phone', 'mobile', 'cell', 'whatsapp', 'number',
    'call me', 'text me', 'message me',

    // ========== SOCIAL MEDIA - ENGLISH ==========
    'facebook', 'instagram', 'snapchat', 'tiktok', 'twitter', 'telegram',
    'youtube', 'discord', 'linkedin',
    'add me', 'follow me', 'dm me',
    'my insta', 'my snap', 'my fb',

    // ========== YOUTUBE/CONTENT PROMOTION ==========
    'youtube channel', 'subscribe', 'my channel',
    'check out my', 'visit my channel',

    // ========== CONTACT INFO - ROMAN URDU ==========
    'mera number', 'apna contact', 'number do', 'pata batao',
    'whatsapp pe', 'milo whatsapp',
    'ghar ka pata', 'kahan rehte',

    // ========== CONTACT INFO - URDU SCRIPT ==========
    // Only longer, more specific patterns to avoid OCR noise
    'نمبر', 'رابطہ', 'واٹس ایپ', 'فیس بک', 'انسٹاگرام', 'یوٹیوب',
    'میرا نمبر', 'تمہارا نمبر', 'پتہ بتاؤ',

    // ========== CONTACT INFO - ARABIC ==========
    // Only longer, more specific patterns to avoid OCR noise
    'رقم الهاتف', 'هاتف', 'موبايل', 'جوال',
    'واتساب', 'فيسبوك', 'انستقرام', 'يوتيوب',
    'اتصال بي', 'تواصل معي',

    // ========== PHONE NUMBERS - INTERNATIONAL ==========
    // Pakistan
    '03', '+92', '0092',

    // United States & Canada
    '+1', '001',

    // United Kingdom
    '+44', '0044',

    // India
    '+91', '0091',

    // China
    '+86', '0086',

    // Saudi Arabia
    '+966', '00966',

    // United Arab Emirates
    '+971', '00971',

    // Egypt
    '+20', '0020',

    // Turkey
    '+90', '0090',

    // Germany
    '+49', '0049',

    // France
    '+33', '0033',

    // Italy
    '+42', '0042',

    // Spain
    '+34', '0034',

    // Japan
    '+81', '0081',

    // South Korea
    '+82', '0082',

    // Australia
    '+61', '0061',

    // Indonesia
    '+62', '0062',

    // Malaysia
    '+60', '0060',

    // Bangladesh
    '+880', '00880',

    // Philippines
    '+63', '0063',

    // Iran
    '+98', '0098',

    // Iraq
    '+964', '00964',

    // Afghanistan
    '+93', '0093',

    // Qatar
    '+974', '00974',

    // Kuwait
    '+965', '00965',

    // Oman
    '+968', '00968',

    // Bahrain
    '+973', '00973',

    // Jordan
    '+962', '00962',

    // Lebanon
    '+961', '00961',

    // Syria
    '+963', '00963',

    // Yemen
    '+967', '00967'

    // ========== EMAIL DETECTION ==========
    '@gmail', '@yahoo', '@hotmail', '@outlook', '.com',

    // ========== PRIVATE TUTORING ==========
    'private class', 'private lesson', 'contact me directly',
    'teaching privately', 'outside this platform',

    // ========== MEETING REQUESTS ==========
    'meet privately', 'meet alone', 'come to my',
    'your place', 'my place',

    // ========== INAPPROPRIATE ==========
    'send photo', 'send pic', 'show picture',
    'our secret', 'between us', 'keep secret',

    // ========== DIGIT SEQUENCES (for phone number detection) ==========
    'phone-number-detected', // Added by digit detection algorithm
  ];

  // Detection state
  Timer? _detectionTimer;
  RTCVideoRenderer? _currentRenderer;
  String? _teacherId;
  String? _teacherName;
  String? _studentId;
  String? _studentName;

  // Server API configuration
  String _serverApiUrl = 'http://148.113.203.250:5005/api';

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
  Future<void> initialize({String? apiUrl}) async {
    if (_isInitialized) return;

    try {
      // Set API URL if provided
      if (apiUrl != null) {
        _serverApiUrl = apiUrl;
      }

      // Test Tesseract OCR availability
      debugPrint('🔍 Initializing Tesseract OCR...');
      debugPrint('📡 Server API URL: $_serverApiUrl');

      _isInitialized = true;
      debugPrint('✅ PatternDetectionService (Client-side Windows) initialized');
    } catch (e) {
      debugPrint('❌ Failed to initialize PatternDetectionService: $e');
      rethrow;
    }
  }

  /// Set the server API URL
  void setApiUrl(String url) {
    _serverApiUrl = url;
    debugPrint('📡 Server API URL updated: $_serverApiUrl');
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
      // Capture frame as image
      final imageData = await _captureFrame(_currentRenderer!);
      if (imageData == null) {
        debugPrint('⚠️ Failed to capture frame');
        return;
      }

      // Save to temporary file for Tesseract
      final tempFile = await _saveToTempFile(imageData);

      // Perform OCR using system Tesseract directly
      debugPrint('📝 Running Tesseract OCR on frame...');
      final recognizedText = await _runTesseractOCR(tempFile.path);

      // Keep frame file for debugging (don't delete immediately)
      // Only keep the latest 3 frames to avoid filling disk
      await _cleanupOldFrames();
      debugPrint('🔍 Frame kept for debugging: ${tempFile.path}');

      if (recognizedText.isEmpty) {
        debugPrint('⚠️ No text detected by OCR');
        return; // No text detected
      }

      debugPrint('📝 Detected text: $recognizedText');
      debugPrint('📝 Text length: ${recognizedText.length} characters');

      // Check for suspicious patterns
      final matchedPatterns = _checkForPatterns(recognizedText);

      if (matchedPatterns.isNotEmpty) {
        _totalDetections++;
        debugPrint('🚨 Pattern detected! Matched: $matchedPatterns');

        // Check cooldown before sending alert
        if (_shouldSendAlert()) {
          await _sendAlert(
            detectedText: recognizedText,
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
        debugPrint('⚠️ Renderer not ready for frame capture (textureId: ${renderer.textureId}, srcObject: ${renderer.srcObject})');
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

      // Get frame dimensions first
      final width = renderer.videoWidth ?? 640;
      final height = renderer.videoHeight ?? 480;

      debugPrint('📸 Attempting to capture frame: ${width}x$height');

      // Capture raw frame data and convert to PNG
      try {
        debugPrint('📸 Capturing raw frame data...');
        final frameData = await videoTrack.captureFrame();

        if (frameData == null) {
          debugPrint('⚠️ Failed to capture frame data');
          return null;
        }

        debugPrint('📸 Captured raw frame: ${frameData.lengthInBytes} bytes');

        // Convert to image with manual color channel swapping
        final imageData = await _convertFrameToImage(
          frameData.asUint8List(),
          width,
          height,
        );

        return imageData;
      } catch (e) {
        debugPrint('❌ Error in captureFrame: $e');
        return null;
      }
    } catch (e) {
      debugPrint('❌ Error capturing frame: $e');
      return null;
    }
  }

  /// Convert frame data to PNG image
  /// Tries to interpret raw frame data correctly by testing pixel swapping
  Future<Uint8List> _convertFrameToImage(
    Uint8List frameData,
    int width,
    int height,
  ) async {
    try {
      debugPrint('🖼️ Converting frame: ${width}x$height, data size: ${frameData.length} bytes');

      final expectedSize = width * height * 4; // RGBA = 4 bytes per pixel
      debugPrint('🖼️ Expected RGBA size: $expectedSize bytes');

      // Trim to exact size if needed
      Uint8List actualFrameData = frameData;
      if (frameData.length > expectedSize) {
        actualFrameData = Uint8List.fromList(frameData.sublist(0, expectedSize));
        debugPrint('✅ Trimmed from ${frameData.length} to ${actualFrameData.length} bytes');
      }

      // Manual pixel conversion: Swap R and B channels (BGRA → RGBA)
      // This is needed because Windows WebRTC uses BGRA but image package expects RGBA
      debugPrint('🔄 Manually swapping color channels (BGRA → RGBA)...');
      final swappedData = Uint8List(actualFrameData.length);

      for (int i = 0; i < actualFrameData.length; i += 4) {
        swappedData[i] = actualFrameData[i + 2];     // R = B
        swappedData[i + 1] = actualFrameData[i + 1]; // G = G
        swappedData[i + 2] = actualFrameData[i];     // B = R
        swappedData[i + 3] = actualFrameData[i + 3]; // A = A
      }

      debugPrint('✅ Color channels swapped');

      // Now create image with RGBA (after manual swap)
      final image = img.Image.fromBytes(
        width: width,
        height: height,
        bytes: swappedData.buffer,
        order: img.ChannelOrder.rgba,
      );

      final pngData = img.encodePng(image, level: 6);
      debugPrint('✅ Converted to PNG: ${pngData.length} bytes');
      return Uint8List.fromList(pngData);

    } catch (e) {
      debugPrint('❌ Error converting frame to image: $e');
      rethrow;
    }
  }

  /// OLD CONVERSION METHOD - kept for reference
  Future<Uint8List> _convertRGBAToJPEG_OLD(
    Uint8List frameData,
    int width,
    int height,
  ) async {
    try {
      debugPrint('🖼️ Converting frame: ${width}x$height, data size: ${frameData.length} bytes');

      final expectedSize = width * height * 4; // RGBA = 4 bytes per pixel
      debugPrint('🖼️ Expected RGBA: $expectedSize bytes');

      // Calculate bytes per pixel
      final bytesPerPixel = frameData.length / (width * height);
      debugPrint('🖼️ Bytes per pixel: $bytesPerPixel');

      // If we have extra bytes (padding/header), trim to exact size needed
      Uint8List actualFrameData = frameData;
      if (frameData.length > expectedSize) {
        final extraBytes = frameData.length - expectedSize;
        debugPrint('⚠️ Frame has $extraBytes extra bytes, trimming...');
        // Take only the first expectedSize bytes (remove padding at end)
        actualFrameData = Uint8List.fromList(frameData.sublist(0, expectedSize));
        debugPrint('✅ Trimmed to exact size: ${actualFrameData.length} bytes');
      } else if (frameData.length < expectedSize) {
        debugPrint('⚠️ Frame data is smaller than expected!');
      }

      // Try approach: Use image package's built-in fromBytes with different formats
      // Use trimmed data (actualFrameData) instead of original frameData
      try {
        // Try 1: ABGR format
        debugPrint('🖼️ Trying ABGR format...');
        final imageABGR = img.Image.fromBytes(
          width: width,
          height: height,
          bytes: actualFrameData.buffer,
          order: img.ChannelOrder.abgr,
        );
        final pngData = img.encodePng(imageABGR, level: 6);
        debugPrint('✅ Converted frame to PNG using ABGR: ${pngData.length} bytes');
        return Uint8List.fromList(pngData);
      } catch (e) {
        debugPrint('⚠️ ABGR format failed: $e');
      }

      try {
        // Try 2: ARGB format
        debugPrint('🖼️ Trying ARGB format...');
        final imageARGB = img.Image.fromBytes(
          width: width,
          height: height,
          bytes: actualFrameData.buffer,
          order: img.ChannelOrder.argb,
        );
        final pngData = img.encodePng(imageARGB, level: 6);
        debugPrint('✅ Converted frame to PNG using ARGB: ${pngData.length} bytes');
        return Uint8List.fromList(pngData);
      } catch (e) {
        debugPrint('⚠️ ARGB format failed: $e');
      }

      try {
        // Try 3: BGRA format
        debugPrint('🖼️ Trying BGRA format...');
        final imageBGRA = img.Image.fromBytes(
          width: width,
          height: height,
          bytes: actualFrameData.buffer,
          order: img.ChannelOrder.bgra,
        );
        final pngData = img.encodePng(imageBGRA, level: 6);
        debugPrint('✅ Converted frame to PNG using BGRA: ${pngData.length} bytes');
        return Uint8List.fromList(pngData);
      } catch (e) {
        debugPrint('⚠️ BGRA format failed: $e');
      }

      // Fallback: Try RGBA (original)
      debugPrint('🖼️ Falling back to RGBA format...');
      final imageRGBA = img.Image.fromBytes(
        width: width,
        height: height,
        bytes: actualFrameData.buffer,
        order: img.ChannelOrder.rgba,
      );
      final pngData = img.encodePng(imageRGBA, level: 6);
      debugPrint('✅ Converted frame to PNG using RGBA: ${pngData.length} bytes');
      return Uint8List.fromList(pngData);

    } catch (e) {
      debugPrint('❌ Error converting frame to image: $e');
      rethrow;
    }
  }

  /// Save image data to temporary file
  Future<File> _saveToTempFile(Uint8List imageData) async {
    final tempDir = await getTemporaryDirectory();
    final timestamp = DateTime.now().millisecondsSinceEpoch;
    final file = File('${tempDir.path}/frame_$timestamp.png');
    await file.writeAsBytes(imageData);
    debugPrint('💾 Saved temp frame: ${file.path} (${imageData.length} bytes)');
    return file;
  }

  /// Clean up old frame files, keep only latest 3 for debugging
  Future<void> _cleanupOldFrames() async {
    try {
      final tempDir = await getTemporaryDirectory();
      final files = Directory(tempDir.path)
          .listSync()
          .where((f) => f.path.contains('frame_') && f.path.endsWith('.png'))
          .toList();

      if (files.length > 3) {
        // Sort by modification time, oldest first
        files.sort((a, b) => a.statSync().modified.compareTo(b.statSync().modified));

        // Delete all except the latest 3
        for (var i = 0; i < files.length - 3; i++) {
          await files[i].delete();
        }
        debugPrint('🧹 Cleaned up ${files.length - 3} old frame files');
      }
    } catch (e) {
      debugPrint('⚠️ Failed to clean up old frames: $e');
    }
  }

  /// Run Tesseract OCR on image file using system tesseract.exe
  /// Uses only PSM 3 for speed (multi-PSM was too slow)
  Future<String> _runTesseractOCR(String imagePath) async {
    try {
      final tempDir = await getTemporaryDirectory();
      final timestamp = DateTime.now().millisecondsSinceEpoch;
      final outputBase = '${tempDir.path}/ocr_output_$timestamp';

      debugPrint('📝 Starting Tesseract OCR (PSM 3, eng only for speed)...');
      debugPrint('📝 Image path: $imagePath');
      debugPrint('📝 Output will be: $outputBase.txt');

      ProcessResult result;
      try {
        result = await Process.run(
          'tesseract',
          [
            imagePath,
            outputBase,
            '-l', 'eng', // English only (faster than eng+ara)
            '--psm', '3', // Automatic page segmentation
            '--oem', '3', // LSTM OCR engine
          ],
        ).timeout(
          const Duration(seconds: 5), // 5 second timeout (faster)
          onTimeout: () {
            debugPrint('⚠️ Tesseract OCR TIMEOUT after 5 seconds!');
            throw TimeoutException('Tesseract OCR timeout');
          },
        );

        debugPrint('✅ Tesseract completed with exit code: ${result.exitCode}');

        if (result.exitCode != 0) {
          debugPrint('⚠️ Tesseract stderr: ${result.stderr}');
        }

        if (result.stdout != null && result.stdout.toString().isNotEmpty) {
          debugPrint('📝 Tesseract stdout: ${result.stdout}');
        }
      } catch (e) {
        debugPrint('❌ Tesseract process error: $e');
        rethrow;
      }

      // Read the output file
      final outputFile = File('$outputBase.txt');
      debugPrint('📝 Checking for output file: ${outputFile.path}');

      if (await outputFile.exists()) {
        debugPrint('✅ Output file exists, reading...');
        final text = await outputFile.readAsString();
        debugPrint('📝 Raw text length: ${text.length} characters');

        await outputFile.delete(); // Clean up

        if (text.trim().isNotEmpty) {
          final preview = text.trim().length > 100 ? text.trim().substring(0, 100) : text.trim();
          debugPrint('✅ OCR result: "$preview"');
          debugPrint('📝 Full text length: ${text.trim().length} characters');
        } else {
          debugPrint('⚠️ OCR returned empty text');
        }

        return text.trim();
      } else {
        debugPrint('❌ OCR output file NOT FOUND: ${outputFile.path}');

        // List files in temp directory for debugging
        final tempDir = await getTemporaryDirectory();
        try {
          final files = Directory(tempDir.path).listSync();
          debugPrint('📁 Files in temp directory: ${files.length} files');
          files.take(5).forEach((file) {
            debugPrint('  - ${file.path}');
          });
        } catch (e) {
          debugPrint('⚠️ Could not list temp directory: $e');
        }

        return '';
      }
    } catch (e) {
      debugPrint('❌ Error running Tesseract: $e');
      return '';
    }
  }

  /// Check if text contains suspicious patterns
  List<String> _checkForPatterns(String text) {
    final lowerText = text.toLowerCase();
    final matched = <String>[];

    // Check for keyword patterns
    for (final pattern in _suspiciousPatterns) {
      final lowerPattern = pattern.toLowerCase();

      if (lowerText.contains(lowerPattern)) {
        // Filter out very short pattern matches (1-2 chars) unless it's a number code
        // This prevents Arabic/Urdu single characters from matching OCR noise
        if (pattern.length <= 2 && !RegExp(r'^[\d\+]').hasMatch(pattern)) {
          // Skip single/double character patterns that aren't number codes
          debugPrint('⚠️ Skipping short pattern match: $pattern (likely OCR noise)');
          continue;
        }

        matched.add(pattern);
      }
    }

    // Additional check: Look for sequences of digits (potential phone numbers)
    // Only trigger if we have enough digits AND not already matched text patterns
    final allDigits = text.replaceAll(RegExp(r'\D'), ''); // Remove non-digits

    if (allDigits.isNotEmpty) {
      debugPrint('🔢 Found ${allDigits.length} digits total: $allDigits');
    }

    // Only trigger phone number detection if:
    // 1. We have 7+ digits (more conservative threshold)
    // 2. OR we have 5+ digits but NO other patterns matched (likely just phone number)
    if (allDigits.length >= 7) {
      debugPrint('📞 Phone number detected: $allDigits (${allDigits.length} digits)');
      matched.add('phone-number-detected');
    } else if (allDigits.length >= 5 && matched.isEmpty) {
      // Only if no text patterns matched, might be phone number with poor OCR
      debugPrint('📞 Potential phone number detected: $allDigits (${allDigits.length} digits, no text patterns)');
      matched.add('phone-number-detected');
    }

    return matched;
  }

  /// Check if enough time has passed since last alert
  bool _shouldSendAlert() {
    if (_lastAlertTime == null) return true;

    final timeSinceLastAlert = DateTime.now().difference(_lastAlertTime!);
    return timeSinceLastAlert >= _alertCooldown;
  }

  /// Send a manual test alert (for testing without OCR)
  Future<void> sendTestAlert({String testText = '03001234567'}) async {
    debugPrint('🧪 Sending test alert with text: $testText');

    await _sendAlert(
      detectedText: testText,
      matchedKeywords: ['03', 'phone-number-detected'],
      screenshotData: Uint8List(0), // Empty
      source: DetectionSource.camera,
    );
  }

  /// Send alert to server.js API which will save to Firestore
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
      // DISABLED: Screenshot conversion (too slow/problematic)
      // final screenshotBase64 = base64Encode(screenshotData);
      debugPrint('📸 Screenshot feature disabled - sending alert without screenshot');

      // Create alert data (simple JSON, server.js will handle Firestore format)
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

        // Screenshot (disabled for performance)
        'screenshot': null,

        // Metadata
        'timestamp': DateTime.now().toIso8601String(),
        'createdAt': DateTime.now().toIso8601String(),

        // Alert status
        'status': 'new',
        'reviewed': false,

        // Alert type
        'alertType': 'pattern_detection',
        'severity': _calculateSeverity(matchedKeywords.length, _calculateConfidence(matchedKeywords.length)),

        // Additional context
        'metadata': {
          'appVersion': '1.0.0',
          'platform': 'teacher-desktop-windows-client',
          'ocrEngine': 'tesseract-client-side',
          'screenshotDisabled': true,
        }
      };

      // Send to server.js API
      final response = await http.post(
        Uri.parse('$_serverApiUrl/safety-alerts'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode(alertData),
      );

      if (response.statusCode == 200 || response.statusCode == 201) {
        final responseData = jsonDecode(response.body);
        final alertId = responseData['id'] ?? responseData['alertId'] ?? 'unknown';

        _alertsSent++;
        _lastAlertTime = DateTime.now();
        debugPrint('✅ Alert sent to server and saved to Firestore with ID: $alertId');
        notifyListeners();
      } else {
        debugPrint('❌ Failed to send alert to server: ${response.statusCode}');
        debugPrint('Response: ${response.body}');
      }

    } catch (e) {
      debugPrint('❌ Error sending alert to server: $e');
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
    if (matchCount == 1) return 0.75; // 75% for single clear match
    if (matchCount == 2) return 0.85; // 85% for two matches
    if (matchCount == 3) return 0.92; // 92% for three matches
    return 0.98; // 98% for 4+ matches (very high confidence)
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
