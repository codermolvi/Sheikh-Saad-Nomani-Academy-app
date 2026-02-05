import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

class CallRecord {
  final String id;
  final String studentId;
  final String studentName;
  final DateTime startTime;
  final DateTime? endTime;
  final int? duration; // in seconds
  final String status; // 'completed', 'missed', 'failed', 'rejected'
  final bool wasRecorded;
  final String? recordingPath;

  CallRecord({
    required this.id,
    required this.studentId,
    required this.studentName,
    required this.startTime,
    this.endTime,
    this.duration,
    required this.status,
    this.wasRecorded = false,
    this.recordingPath,
  });

  factory CallRecord.fromJson(Map<String, dynamic> json) {
    return CallRecord(
      id: json['id'] ?? '',
      studentId: json['studentId'] ?? '',
      studentName: json['studentName'] ?? '',
      startTime: DateTime.parse(json['startTime']),
      endTime: json['endTime'] != null ? DateTime.parse(json['endTime']) : null,
      duration: json['duration'],
      status: json['status'] ?? 'unknown',
      wasRecorded: json['wasRecorded'] ?? false,
      recordingPath: json['recordingPath'],
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'studentId': studentId,
      'studentName': studentName,
      'startTime': startTime.toIso8601String(),
      'endTime': endTime?.toIso8601String(),
      'duration': duration,
      'status': status,
      'wasRecorded': wasRecorded,
      'recordingPath': recordingPath,
    };
  }

  String getFormattedDuration() {
    if (duration == null) return 'N/A';

    final minutes = duration! ~/ 60;
    final seconds = duration! % 60;

    if (minutes > 0) {
      return '${minutes}m ${seconds}s';
    } else {
      return '${seconds}s';
    }
  }

  String getFormattedDate() {
    final now = DateTime.now();
    final difference = now.difference(startTime);

    if (difference.inDays == 0) {
      return 'Today at ${_formatTime(startTime)}';
    } else if (difference.inDays == 1) {
      return 'Yesterday at ${_formatTime(startTime)}';
    } else if (difference.inDays < 7) {
      return '${difference.inDays} days ago';
    } else {
      return '${startTime.day}/${startTime.month}/${startTime.year}';
    }
  }

  String _formatTime(DateTime time) {
    final hour = time.hour.toString().padLeft(2, '0');
    final minute = time.minute.toString().padLeft(2, '0');
    return '$hour:$minute';
  }
}

class CallHistoryService with ChangeNotifier {
  static const String _storageKey = 'call_history';
  static const int _maxRecords = 100; // Keep last 100 calls

  List<CallRecord> _records = [];
  bool _isLoading = false;

  List<CallRecord> get records => _records;
  bool get isLoading => _isLoading;

  List<CallRecord> get todayCalls {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    return _records.where((r) => r.startTime.isAfter(today)).toList();
  }

  List<CallRecord> get weekCalls {
    final now = DateTime.now();
    final weekAgo = now.subtract(const Duration(days: 7));
    return _records.where((r) => r.startTime.isAfter(weekAgo)).toList();
  }

  int get totalCalls => _records.length;
  int get completedCalls => _records.where((r) => r.status == 'completed').length;
  int get missedCalls => _records.where((r) => r.status == 'missed').length;

  /// Initialize and load call history from storage
  Future<void> initialize() async {
    try {
      _isLoading = true;
      notifyListeners();

      final prefs = await SharedPreferences.getInstance();
      final jsonString = prefs.getString(_storageKey);

      if (jsonString != null) {
        final List<dynamic> jsonList = jsonDecode(jsonString);
        _records = jsonList
            .map((json) => CallRecord.fromJson(json as Map<String, dynamic>))
            .toList();

        // Sort by start time (most recent first)
        _records.sort((a, b) => b.startTime.compareTo(a.startTime));

        debugPrint('✅ Loaded ${_records.length} call records');
      }

      _isLoading = false;
      notifyListeners();
    } catch (e) {
      debugPrint('❌ Error loading call history: $e');
      _isLoading = false;
      notifyListeners();
    }
  }

  /// Add a new call record
  Future<void> addCall(CallRecord record) async {
    try {
      _records.insert(0, record); // Add to beginning

      // Limit to max records
      if (_records.length > _maxRecords) {
        _records = _records.sublist(0, _maxRecords);
      }

      await _saveToStorage();
      notifyListeners();

      debugPrint('✅ Added call record: ${record.id}');
    } catch (e) {
      debugPrint('❌ Error adding call record: $e');
    }
  }

  /// Update an existing call record
  Future<void> updateCall(String callId, {
    DateTime? endTime,
    int? duration,
    String? status,
    bool? wasRecorded,
    String? recordingPath,
  }) async {
    try {
      final index = _records.indexWhere((r) => r.id == callId);
      if (index == -1) {
        debugPrint('⚠️ Call record not found: $callId');
        return;
      }

      final oldRecord = _records[index];
      _records[index] = CallRecord(
        id: oldRecord.id,
        studentId: oldRecord.studentId,
        studentName: oldRecord.studentName,
        startTime: oldRecord.startTime,
        endTime: endTime ?? oldRecord.endTime,
        duration: duration ?? oldRecord.duration,
        status: status ?? oldRecord.status,
        wasRecorded: wasRecorded ?? oldRecord.wasRecorded,
        recordingPath: recordingPath ?? oldRecord.recordingPath,
      );

      await _saveToStorage();
      notifyListeners();

      debugPrint('✅ Updated call record: $callId');
    } catch (e) {
      debugPrint('❌ Error updating call record: $e');
    }
  }

  /// Delete a call record
  Future<void> deleteCall(String callId) async {
    try {
      _records.removeWhere((r) => r.id == callId);
      await _saveToStorage();
      notifyListeners();

      debugPrint('✅ Deleted call record: $callId');
    } catch (e) {
      debugPrint('❌ Error deleting call record: $e');
    }
  }

  /// Clear all call history
  Future<void> clearHistory() async {
    try {
      _records.clear();
      await _saveToStorage();
      notifyListeners();

      debugPrint('✅ Cleared call history');
    } catch (e) {
      debugPrint('❌ Error clearing call history: $e');
    }
  }

  /// Get calls for a specific student
  List<CallRecord> getCallsForStudent(String studentId) {
    return _records.where((r) => r.studentId == studentId).toList();
  }

  /// Get statistics for a date range
  Map<String, dynamic> getStatistics({DateTime? startDate, DateTime? endDate}) {
    var filteredRecords = _records;

    if (startDate != null) {
      filteredRecords = filteredRecords
          .where((r) => r.startTime.isAfter(startDate))
          .toList();
    }

    if (endDate != null) {
      filteredRecords = filteredRecords
          .where((r) => r.startTime.isBefore(endDate))
          .toList();
    }

    final totalDuration = filteredRecords
        .where((r) => r.duration != null)
        .fold<int>(0, (sum, r) => sum + (r.duration ?? 0));

    return {
      'totalCalls': filteredRecords.length,
      'completedCalls': filteredRecords.where((r) => r.status == 'completed').length,
      'missedCalls': filteredRecords.where((r) => r.status == 'missed').length,
      'failedCalls': filteredRecords.where((r) => r.status == 'failed').length,
      'totalDuration': totalDuration,
      'averageDuration': filteredRecords.isNotEmpty
          ? totalDuration / filteredRecords.length
          : 0,
      'recordedCalls': filteredRecords.where((r) => r.wasRecorded).length,
    };
  }

  /// Save records to storage
  Future<void> _saveToStorage() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final jsonList = _records.map((r) => r.toJson()).toList();
      final jsonString = jsonEncode(jsonList);
      await prefs.setString(_storageKey, jsonString);
    } catch (e) {
      debugPrint('❌ Error saving call history: $e');
    }
  }
}
