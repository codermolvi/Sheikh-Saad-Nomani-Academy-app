import 'dart:convert';

/// Model for pattern detection alerts sent to admin app
class DetectionAlert {
  final String teacherId;
  final String teacherName;
  final String? studentId;
  final String? studentName;
  final String detectedPattern;
  final List<String> matchedKeywords;
  final String screenshotBase64;
  final DateTime timestamp;
  final DetectionSource source;
  final double confidenceScore;

  DetectionAlert({
    required this.teacherId,
    required this.teacherName,
    this.studentId,
    this.studentName,
    required this.detectedPattern,
    required this.matchedKeywords,
    required this.screenshotBase64,
    required this.timestamp,
    required this.source,
    required this.confidenceScore,
  });

  /// Convert to JSON for sending to admin API
  Map<String, dynamic> toJson() {
    return {
      'teacherId': teacherId,
      'teacherName': teacherName,
      'studentId': studentId,
      'studentName': studentName,
      'detectedPattern': detectedPattern,
      'matchedKeywords': matchedKeywords,
      'screenshot': screenshotBase64,
      'timestamp': timestamp.toIso8601String(),
      'source': source.toString().split('.').last,
      'confidenceScore': confidenceScore,
    };
  }

  /// Create from JSON
  factory DetectionAlert.fromJson(Map<String, dynamic> json) {
    return DetectionAlert(
      teacherId: json['teacherId'],
      teacherName: json['teacherName'],
      studentId: json['studentId'],
      studentName: json['studentName'],
      detectedPattern: json['detectedPattern'],
      matchedKeywords: List<String>.from(json['matchedKeywords']),
      screenshotBase64: json['screenshot'],
      timestamp: DateTime.parse(json['timestamp']),
      source: DetectionSource.values.firstWhere(
        (e) => e.toString().split('.').last == json['source'],
      ),
      confidenceScore: json['confidenceScore']?.toDouble() ?? 0.0,
    );
  }

  /// Convert to JSON string
  String toJsonString() => jsonEncode(toJson());
}

/// Source of the detection (camera or screen share)
enum DetectionSource {
  camera,
  screenShare,
}
