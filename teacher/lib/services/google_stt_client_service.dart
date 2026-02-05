import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:googleapis_auth/auth_io.dart' as auth;
import 'pattern_monitoring_service.dart';

/// Simple client-side Google Cloud Speech-to-Text service
/// Uses REST API directly - no server-side Socket.IO needed
class GoogleSTTClientService with ChangeNotifier {
  // Google Cloud credentials (should be loaded from secure storage or config)
  static const String _projectId = 'YOUR_PROJECT_ID'; // Replace with your project ID
  static const String _apiKey = 'YOUR_API_KEY'; // Or use service account JSON

  final List<TranscriptResult> _transcripts = [];
  final List<PatternAlert> _alerts = [];
  bool _isActive = false;
  String? _error;
  int _totalTranscripts = 0;
  int _flaggedTranscripts = 0;

  // For batch processing
  Timer? _batchTimer;
  final List<Uint8List> _audioBuffer = [];
  final Duration _batchInterval = const Duration(seconds: 2);

  String _participantType = 'teacher';
  String? _callId;
  String? _teacherId;
  String? _teacherName;
  String? _teacherEmail;
  String? _studentId;

  List<TranscriptResult> get transcripts => List.unmodifiable(_transcripts);
  List<PatternAlert> get alerts => List.unmodifiable(_alerts);
  bool get isActive => _isActive;
  String? get error => _error;
  int get totalTranscripts => _totalTranscripts;
  int get flaggedTranscripts => _flaggedTranscripts;

  /// Start STT monitoring
  void start() {
    _isActive = true;
    _error = null;
    debugPrint('✅ Google STT Client service started');
    notifyListeners();
  }

  /// Stop STT monitoring
  void stop() {
    _isActive = false;
    _batchTimer?.cancel();
    _batchTimer = null;
    _audioBuffer.clear();
    debugPrint('🛑 Google STT Client service stopped');
    notifyListeners();
  }

  /// Clear all transcripts and alerts
  void clear() {
    _transcripts.clear();
    _alerts.clear();
    _totalTranscripts = 0;
    _flaggedTranscripts = 0;
    _error = null;
    notifyListeners();
  }

  /// Start audio streaming with batching
  Future<bool> startStreaming({
    String languageCode = 'en-US',
    List<String>? alternativeLanguageCodes,
    String participantType = 'teacher',
    int sampleRateHertz = 16000,
    String? callId,
    String? teacherId,
    String? teacherName,
    String? teacherEmail,
    String? studentId,
  }) async {
    if (!_isActive) {
      debugPrint('⚠️ STT service not active, cannot start stream');
      return false;
    }

    _participantType = participantType;
    _callId = callId;
    _teacherId = teacherId;
    _teacherName = teacherName;
    _teacherEmail = teacherEmail;
    _studentId = studentId;

    // Start batch processing timer
    _batchTimer = Timer.periodic(_batchInterval, (_) => _processBatch());

    debugPrint('✅ Started batch audio processing (${_batchInterval.inSeconds}s intervals)');
    return true;
  }

  /// Add audio chunk to buffer for batch processing
  void sendAudioChunk(Uint8List pcm16Data) {
    if (!_isActive) {
      return;
    }
    _audioBuffer.add(pcm16Data);
  }

  /// Process batched audio chunks
  Future<void> _processBatch() async {
    if (_audioBuffer.isEmpty) return;

    try {
      // Combine all buffered chunks
      final totalLength = _audioBuffer.fold<int>(0, (sum, chunk) => sum + chunk.length);
      final combinedAudio = Uint8List(totalLength);
      int offset = 0;
      for (final chunk in _audioBuffer) {
        combinedAudio.setRange(offset, offset + chunk.length, chunk);
        offset += chunk.length;
      }
      _audioBuffer.clear();

      debugPrint('🎤 Processing audio batch (${combinedAudio.length} bytes)');

      // Transcribe using Google Cloud REST API
      await _transcribeAudioDirect(combinedAudio);
    } catch (e) {
      debugPrint('❌ Batch processing error: $e');
    }
  }

  /// Transcribe audio using Google Cloud Speech-to-Text REST API
  Future<void> _transcribeAudioDirect(Uint8List pcm16Audio) async {
    try {
      final audioBase64 = base64Encode(pcm16Audio);

      // Use Google Cloud Speech-to-Text REST API
      // https://cloud.google.com/speech-to-text/docs/reference/rest/v1/speech/recognize
      final response = await http.post(
        Uri.parse('https://speech.googleapis.com/v1/speech:recognize?key=$_apiKey'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'config': {
            'encoding': 'LINEAR16',
            'sampleRateHertz': 16000,
            'languageCode': 'en-US',
            'alternativeLanguageCodes': ['ur-PK', 'ar-SA'],
            'enableAutomaticPunctuation': true,
            'model': 'default',
          },
          'audio': {
            'content': audioBase64,
          },
        }),
      ).timeout(
        const Duration(seconds: 10),
        onTimeout: () => throw Exception('STT request timeout'),
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);

        // Extract transcript from response
        final results = data['results'] as List?;
        if (results == null || results.isEmpty) {
          debugPrint('ℹ️ No speech detected in audio batch');
          return;
        }

        for (final result in results) {
          final alternatives = result['alternatives'] as List?;
          if (alternatives == null || alternatives.isEmpty) continue;

          final transcript = alternatives[0]['transcript'] as String? ?? '';
          final confidence = (alternatives[0]['confidence'] as num?)?.toDouble() ?? 0.0;

          if (transcript.isEmpty) continue;

          await _handleTranscript(
            transcript: transcript,
            confidence: confidence,
            participantType: _participantType,
            callId: _callId,
            teacherId: _teacherId,
            teacherName: _teacherName,
            teacherEmail: _teacherEmail,
            studentId: _studentId,
          );
        }
      } else {
        _error = 'Google STT API error: ${response.statusCode}';
        debugPrint('❌ $_error - ${response.body}');
        notifyListeners();
      }
    } catch (e) {
      _error = e.toString();
      debugPrint('❌ STT transcription error: $e');
      notifyListeners();
    }
  }

  Future<PatternAlert?> _handleTranscript({
    required String transcript,
    required double confidence,
    required String participantType,
    String? callId,
    String? teacherId,
    String? teacherName,
    String? teacherEmail,
    String? studentId,
  }) async {
    _totalTranscripts++;

    final patternAlert = PatternMonitoringService.checkTranscript(transcript);
    if (patternAlert != null) {
      _flaggedTranscripts++;
      _alerts.add(patternAlert);

      await _saveFlaggedTranscript(
        callId: callId,
        transcript: transcript,
        confidence: confidence,
        participantType: participantType,
        alert: patternAlert,
        teacherId: teacherId,
        teacherName: teacherName,
        teacherEmail: teacherEmail,
        studentId: studentId,
      );
    }

    _transcripts.insert(
      0,
      TranscriptResult(
        transcript: transcript,
        confidence: confidence,
        participantType: participantType,
        patternAlert: patternAlert,
      ),
    );
    if (_transcripts.length > 100) {
      _transcripts.removeLast();
    }
    notifyListeners();
    return patternAlert;
  }

  /// Save flagged transcript to backend
  Future<void> _saveFlaggedTranscript({
    String? callId,
    required String transcript,
    required double confidence,
    required String participantType,
    required PatternAlert alert,
    String? teacherId,
    String? teacherName,
    String? teacherEmail,
    String? studentId,
  }) async {
    try {
      final now = DateTime.now();
      String alertType = 'inappropriate_content';

      if (alert.reason.toLowerCase().contains('private lesson')) {
        alertType = 'private_lesson_solicitation';
      } else if (alert.reason.toLowerCase().contains('contact')) {
        alertType = 'contact_info_sharing';
      } else if (alert.reason.toLowerCase().contains('grooming')) {
        alertType = 'grooming_behavior';
      } else if (alert.reason.toLowerCase().contains('threat')) {
        alertType = 'threatening_language';
      } else if (alert.reason.toLowerCase().contains('social media')) {
        alertType = 'social_media_contact';
      }

      // Send to your backend server for storage
      final response = await http.post(
        Uri.parse('${AppConfig.baseUrl}/api/safety-alert'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'alertCategory': 'teacher_monitoring',
          'alertSource': 'call',
          'callId': callId ?? 'unknown',
          'communicationType': 'call',
          'contentType': 'speech_monitoring',
          'createdAt': now.toIso8601String(),
          'detectionSource': 'live_transcription',
          'flagged': true,
          'immediateAlert': alert.severity == 'high',
          'reason': alert.reason,
          'receiverId': studentId ?? 'unknown_student',
          'resolved': false,
          'senderId': teacherId ?? 'unknown_teacher',
          'sessionId': callId ?? 'session_${now.millisecondsSinceEpoch}',
          'severity': alert.severity,
          'source': 'live_transcription',
          'studentId': studentId ?? 'unknown_student',
          'teacherEmail': teacherEmail ?? 'unknown@example.com',
          'teacherId': teacherId ?? 'unknown_teacher',
          'teacherName': teacherName ?? 'Unknown Teacher',
          'type': alertType,
          'userRole': 'teacher',
          'transcript': transcript,
          'confidence': confidence,
          'patternMatched': alert.pattern,
          'languageCode': 'en-US',
        }),
      ).timeout(const Duration(seconds: 5));

      if (response.statusCode == 200) {
        debugPrint('✅ Safety alert saved');
      }
    } catch (e) {
      debugPrint('❌ Error saving safety alert: $e');
    }
  }

  void stopStreaming() {
    _batchTimer?.cancel();
    _batchTimer = null;
    _audioBuffer.clear();
    debugPrint('🛑 Stopped audio streaming');
  }

  /// Get statistics
  Map<String, dynamic> getStats() {
    final highAlerts = _alerts.where((a) => a.severity == 'high').length;
    final mediumAlerts = _alerts.where((a) => a.severity == 'medium').length;
    final lowAlerts = _alerts.where((a) => a.severity == 'low').length;

    return {
      'totalTranscripts': _totalTranscripts,
      'flaggedTranscripts': _flaggedTranscripts,
      'highAlerts': highAlerts,
      'mediumAlerts': mediumAlerts,
      'lowAlerts': lowAlerts,
      'cleanTranscripts': _totalTranscripts - _flaggedTranscripts,
    };
  }
}

// Import from existing stt_service.dart
class TranscriptResult {
  final String transcript;
  final double confidence;
  final String participantType;
  final DateTime timestamp;
  final PatternAlert? patternAlert;

  TranscriptResult({
    required this.transcript,
    required this.confidence,
    required this.participantType,
    DateTime? timestamp,
    this.patternAlert,
  }) : timestamp = timestamp ?? DateTime.now();
}

// Placeholder - import from your config
class AppConfig {
  static String get baseUrl => 'http://148.113.203.250:5005';
}
