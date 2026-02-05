import 'dart:async';
import 'dart:typed_data';
import 'package:flutter/foundation.dart';
import 'package:record/record.dart';
import 'stt_service.dart';

/// Service for capturing audio chunks and sending to STT
class AudioCaptureService with ChangeNotifier {
  final AudioRecorder _recorder = AudioRecorder();
  final STTService _sttService;

  bool _isRecording = false;
  bool _isPaused = false; // Track if audio capture is paused (mic muted)
  int _chunkCounter = 0;
  String? _callId;
  String _participantType = 'teacher';
  String? _teacherId;
  String? _teacherName;
  String? _teacherEmail;
  String? _studentId;
  StreamSubscription<Uint8List>? _audioStreamSubscription;

  AudioCaptureService({required STTService sttService}) : _sttService = sttService;

  bool get isRecording => _isRecording;
  int get chunksRecorded => _chunkCounter;

  /// Start capturing audio stream for live transcription
  Future<void> startCapture({
    required String callId,
    String participantType = 'teacher',
    String languageCode = 'en-US',
    String? teacherId,
    String? teacherName,
    String? teacherEmail,
    String? studentId,
  }) async {
    if (_isRecording) {
      debugPrint('⚠️ Audio capture already running');
      return;
    }

    try {
      _callId = callId;
      _participantType = participantType;
      _teacherId = teacherId;
      _teacherName = teacherName;
      _teacherEmail = teacherEmail;
      _studentId = studentId;
      _chunkCounter = 0;

      // Check microphone permission
      if (await _recorder.hasPermission()) {
        _isRecording = true;
        await _startStreamCapture(languageCode);

        debugPrint('✅ Audio capture started for call $callId');
        notifyListeners();
      } else {
        debugPrint('❌ Microphone permission denied');
        throw Exception('Microphone permission denied');
      }
    } catch (e) {
      debugPrint('❌ Failed to start audio capture: $e');
      _isRecording = false;
      notifyListeners();
      rethrow;
    }
  }

  Future<void> _startStreamCapture(String languageCode) async {
    try {
      final streamReady = await _sttService.startStreaming(
        languageCode: languageCode,
        alternativeLanguageCodes: const ['ur-PK', 'ar-SA'],
        participantType: _participantType,
        sampleRateHertz: 16000,
        callId: _callId,
        teacherId: _teacherId,
        teacherName: _teacherName,
        teacherEmail: _teacherEmail,
        studentId: _studentId,
      );
      if (!streamReady) {
        debugPrint('⚠️ STT stream not ready, skipping audio capture');
        _isRecording = false;
        notifyListeners();
        return;
      }

      final audioStream = await _recorder.startStream(
        const RecordConfig(
          encoder: AudioEncoder.pcm16bits,
          sampleRate: 16000,
          numChannels: 1,
          bitRate: 256000,
          streamBufferSize: 3200,
        ),
      );

      _audioStreamSubscription = audioStream.listen((chunk) {
        // Only process audio chunks if not paused (mic not muted)
        if (!_isPaused) {
          _chunkCounter++;
          debugPrint('🎙️ Audio chunk $_chunkCounter captured (${chunk.length} bytes)');
          _sttService.sendAudioChunk(chunk);
        } else {
          // Silently discard audio chunks when paused
          debugPrint('🔇 Audio chunk discarded (mic muted)');
        }
      }, onError: (e) {
        debugPrint('❌ Audio stream error: $e');
      });

      debugPrint('🎤 Live audio streaming started');
    } catch (e) {
      debugPrint('❌ Error starting live stream: $e');
    }
  }

  /// Pause audio capture (when mic is muted)
  void pauseCapture() {
    if (!_isRecording || _isPaused) return;

    _isPaused = true;
    debugPrint('⏸️ Audio capture paused (mic muted)');
    notifyListeners();
  }

  /// Resume audio capture (when mic is unmuted)
  void resumeCapture() {
    if (!_isRecording || !_isPaused) return;

    _isPaused = false;
    debugPrint('▶️ Audio capture resumed (mic unmuted)');
    notifyListeners();
  }

  /// Stop capturing audio
  Future<void> stopCapture() async {
    if (!_isRecording) return;

    try {
      _isRecording = false;
      _isPaused = false;
      await _audioStreamSubscription?.cancel();
      _audioStreamSubscription = null;

      await _recorder.stop();
      _sttService.stopStreaming();

      debugPrint('🛑 Audio capture stopped. Total chunks: $_chunkCounter');
      notifyListeners();
    } catch (e) {
      debugPrint('❌ Error stopping audio capture: $e');
    }
  }

  /// Dispose resources
  @override
  void dispose() {
    _audioStreamSubscription?.cancel();
    _recorder.dispose();
    super.dispose();
  }
}
