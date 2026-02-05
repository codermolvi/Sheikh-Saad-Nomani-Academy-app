import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'pattern_monitoring_service.dart';
import '../config.dart';

/// Transcript result from STT
class TranscriptResult {
  final String transcript;
  final double confidence;
  final String participantType; // 'teacher' or 'student'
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

/// Service for Speech-to-Text via backend server (REST API with batching)
class STTService with ChangeNotifier {
  static String get _sttServerUrl => AppConfig.baseUrl;

  final List<TranscriptResult> _transcripts = [];
  final List<PatternAlert> _alerts = [];
  bool _isActive = false;
  String? _error;
  int _totalTranscripts = 0;
  int _flaggedTranscripts = 0;

  // Batch processing instead of streaming
  Timer? _batchTimer;
  final List<Uint8List> _audioBuffer = [];
  final Duration _batchInterval = const Duration(seconds: 3);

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
    debugPrint('✅ STT service started');
    notifyListeners();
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

    debugPrint('🔍 Checking transcript for patterns: "$transcript"');

    final patternAlert = PatternMonitoringService.checkTranscript(transcript);
    if (patternAlert != null) {
      _flaggedTranscripts++;
      _alerts.add(patternAlert);

      debugPrint('🚨 PATTERN MATCHED!');
      debugPrint('   Severity: ${patternAlert.severity}');
      debugPrint('   Reason: ${patternAlert.reason}');
      debugPrint('   Keyword: ${patternAlert.keyword}');
      debugPrint('   Pattern: ${patternAlert.pattern}');
      debugPrint('   Saving to Firestore...');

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
    } else {
      debugPrint('   ✓ No patterns matched - clean transcript');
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
  /// Stop STT monitoring
  void stop() {
    _isActive = false;
    _batchTimer?.cancel();
    _batchTimer = null;
    _audioBuffer.clear();
    debugPrint('🛑 STT service stopped');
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
    _error = null;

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
    if (_audioBuffer.isEmpty) {
      return;
    }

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

      debugPrint('🎤 Processing audio batch (${combinedAudio.length} bytes, ${(combinedAudio.length / 16000 / 2).toStringAsFixed(1)}s)');

      // Transcribe using REST API
      await transcribeAudio(
        audioBase64: base64Encode(combinedAudio),
        participantType: _participantType,
        callId: _callId,
        teacherId: _teacherId,
        teacherName: _teacherName,
        teacherEmail: _teacherEmail,
        studentId: _studentId,
      );
    } catch (e) {
      debugPrint('❌ Batch processing error: $e');
    }
  }

  void stopStreaming() {
    _batchTimer?.cancel();
    _batchTimer = null;
    _audioBuffer.clear();
    debugPrint('🛑 Stopped audio batch processing');
  }

  /// Transcribe audio chunk via backend
  Future<TranscriptResult?> transcribeAudio({
    required String audioBase64,
    required String participantType,
    String? callId,
    String? teacherId,
    String? teacherName,
    String? teacherEmail,
    String? studentId,
    String languageCode = 'en-US',
  }) async {
    if (!_isActive) {
      debugPrint('⚠️ STT service not active, skipping transcription');
      return null;
    }

    try {
      debugPrint('🎤 Sending audio to STT service ($participantType)');

      final response = await http.post(
        Uri.parse('$_sttServerUrl/api/stt/transcribe'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'audioBase64': audioBase64,
          'languageCode': languageCode,
          'alternativeLanguageCodes': ['ur-PK', 'ar-SA'],
          'encoding': 'LINEAR16',
          'sampleRateHertz': 16000,
          'callId': callId,
          'participantType': participantType,
        }),
      ).timeout(
        const Duration(seconds: 10),
        onTimeout: () {
          throw Exception('STT request timeout');
        },
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);

        if (data['success'] == true) {
          final transcript = data['transcript'] as String? ?? '';
          final confidence = (data['confidence'] as num?)?.toDouble() ?? 0.0;

          if (transcript.isEmpty) {
            debugPrint('ℹ️ No speech detected in audio chunk');
            return null;
          }

          final patternAlert = await _handleTranscript(
            transcript: transcript,
            confidence: confidence,
            participantType: participantType,
            callId: callId,
            teacherId: teacherId,
            teacherName: teacherName,
            teacherEmail: teacherEmail,
            studentId: studentId,
          );

          return TranscriptResult(
            transcript: transcript,
            confidence: confidence,
            participantType: participantType,
            patternAlert: patternAlert,
          );
        } else {
          _error = data['error'] ?? 'Transcription failed';
          debugPrint('❌ STT error: $_error');
          notifyListeners();
          return null;
        }
      } else {
        _error = 'STT service error: ${response.statusCode}';
        debugPrint('❌ $_error');
        notifyListeners();
        return null;
      }
    } catch (e) {
      _error = e.toString();
      debugPrint('❌ STT transcription error: $e');
      notifyListeners();
      return null;
    }
  }

  /// Save flagged transcript to backend (safety_alerts collection)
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

      // Determine alert type from reason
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

      final response = await http.post(
        Uri.parse('$_sttServerUrl/api/safety-alert'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          // Core alert fields (matching your safety_alerts structure)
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

          // Additional STT-specific fields
          'transcript': transcript,
          'confidence': confidence,
          'patternMatched': alert.pattern,
          'languageCode': 'en-US',
        }),
      ).timeout(const Duration(seconds: 5));

      if (response.statusCode == 200) {
        debugPrint('✅ Safety alert saved to Firestore (safety_alerts collection)');
      } else {
        debugPrint('⚠️ Failed to save safety alert: ${response.statusCode}');
      }
    } catch (e) {
      debugPrint('❌ Error saving safety alert: $e');
    }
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
