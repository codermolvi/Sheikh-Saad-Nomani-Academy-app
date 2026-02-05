import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../config.dart';

/// Student model for teacher app
/// IMPORTANT: Email and other contact details are stored for backend purposes only
/// and should NEVER be displayed in the teacher UI to protect student privacy
class Student {
  final String uid;
  final String name;
  final String email; // DO NOT DISPLAY - for backend use only
  final bool isOnline;
  final DateTime? lastSeen;
  final String? profileImage;

  Student({
    required this.uid,
    required this.name,
    required this.email,
    this.isOnline = false,
    this.lastSeen,
    this.profileImage,
  });

  factory Student.fromJson(Map<String, dynamic> json) {
    return Student(
      uid: json['uid'] ?? json['_id'] ?? '',
      name: json['name'] ?? json['username'] ?? 'Unknown',
      email: json['email'] ?? '',
      isOnline: json['isOnline'] ?? false,
      lastSeen: json['lastSeen'] != null
          ? DateTime.tryParse(json['lastSeen'].toString())
          : null,
      profileImage: json['profileImage'],
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'uid': uid,
      'name': name,
      'email': email,
      'isOnline': isOnline,
      'lastSeen': lastSeen?.toIso8601String(),
      'profileImage': profileImage,
    };
  }

  String getInitials() {
    final parts = name.trim().split(' ');
    if (parts.isEmpty) return 'S';
    if (parts.length == 1) return parts[0][0].toUpperCase();
    return '${parts[0][0]}${parts[parts.length - 1][0]}'.toUpperCase();
  }
}

class StudentsService with ChangeNotifier {
  StudentsService({String? baseUrl}) : _baseUrl = baseUrl ?? AppConfig.baseUrl;

  final String _baseUrl;

  List<Student> _students = [];
  bool _isLoading = false;
  String? _error;

  List<Student> get students => _students;
  bool get isLoading => _isLoading;
  String? get error => _error;

  List<Student> get onlineStudents =>
      _students.where((s) => s.isOnline).toList();
  List<Student> get offlineStudents =>
      _students.where((s) => !s.isOnline).toList();

  /// Fetch students assigned to a specific teacher
  Future<void> fetchStudentsForTeacher(String teacherId) async {
    try {
      _isLoading = true;
      _error = null;
      notifyListeners();

      debugPrint('📚 Fetching students for teacher: $teacherId');

      final response = await http.get(
        Uri.parse('$_baseUrl/api/teacher/$teacherId/students'),
        headers: {'Content-Type': 'application/json'},
      ).timeout(
        const Duration(seconds: 10),
        onTimeout: () {
          throw Exception('Request timeout');
        },
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        final List<dynamic> studentsData = data['students'] ?? [];

        _students = studentsData
            .map((json) => Student.fromJson(json as Map<String, dynamic>))
            .toList();

        // Sort: online first, then by name
        _students.sort((a, b) {
          if (a.isOnline != b.isOnline) {
            return a.isOnline ? -1 : 1;
          }
          return a.name.compareTo(b.name);
        });

        debugPrint('✅ Loaded ${_students.length} students for teacher $teacherId');
      } else if (response.statusCode == 404) {
        _students = [];
        debugPrint('ℹ️ No students found for teacher $teacherId');
      } else {
        throw Exception('Failed to load students: ${response.statusCode}');
      }

      _isLoading = false;
      notifyListeners();
    } catch (e) {
      debugPrint('❌ Error fetching students: $e');
      _error = e.toString();
      _isLoading = false;
      notifyListeners();
    }
  }

  /// Legacy method - kept for backwards compatibility
  Future<void> fetchStudents() async {
    debugPrint('⚠️ fetchStudents() called without teacherId');
    _students = [];
    _isLoading = false;
    notifyListeners();
  }

  /// Get a student by ID
  Student? getStudentById(String uid) {
    try {
      return _students.firstWhere((s) => s.uid == uid);
    } catch (e) {
      return null;
    }
  }

  /// Update student online status
  void updateStudentStatus(String uid, bool isOnline) {
    final index = _students.indexWhere((s) => s.uid == uid);
    if (index != -1) {
      final student = _students[index];
      _students[index] = Student(
        uid: student.uid,
        name: student.name,
        email: student.email,
        isOnline: isOnline,
        lastSeen: isOnline ? null : DateTime.now(),
        profileImage: student.profileImage,
      );

      // Re-sort after status change
      _students.sort((a, b) {
        if (a.isOnline != b.isOnline) {
          return a.isOnline ? -1 : 1;
        }
        return a.name.compareTo(b.name);
      });

      notifyListeners();
      debugPrint('✅ Updated student status: $uid -> $isOnline');
    }
  }

  /// Search students by name only (email is hidden for privacy)
  List<Student> searchStudents(String query) {
    if (query.isEmpty) return _students;

    final lowerQuery = query.toLowerCase();
    return _students
        .where((s) => s.name.toLowerCase().contains(lowerQuery))
        .toList();
  }

  /// Refresh students list
  Future<void> refresh() => fetchStudents();

  /// Clear students list
  void clear() {
    _students = [];
    _error = null;
    notifyListeners();
  }
}
