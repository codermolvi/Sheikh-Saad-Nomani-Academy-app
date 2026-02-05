import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../config.dart';

class FirestoreService with ChangeNotifier {
  FirestoreService({String? baseUrl}) : _baseUrl = baseUrl ?? AppConfig.baseUrl;

  final String _baseUrl;

  /// Get all teachers as stream (polling every 30 seconds)
  Stream<List<Map<String, dynamic>>> getTeachers() async* {
    while (true) {
      try {
        final response = await http.get(
          Uri.parse('$_baseUrl/api/teachers'),
          headers: {'Content-Type': 'application/json'},
        );

        if (response.statusCode == 200) {
          final data = jsonDecode(response.body);
          final List<dynamic> teachers = data['teachers'] ?? [];
          yield teachers.map((t) => Map<String, dynamic>.from(t)).toList();
        } else {
          yield [];
        }
      } catch (e) {
        debugPrint('Error fetching teachers: $e');
        yield [];
      }
      await Future.delayed(const Duration(seconds: 30));
    }
  }

  /// Get specific teacher
  Future<Map<String, dynamic>?> getTeacher(String teacherId) async {
    try {
      final response = await http.get(
        Uri.parse('$_baseUrl/api/teacher/$teacherId'),
        headers: {'Content-Type': 'application/json'},
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return null;
    } catch (e) {
      debugPrint('Error fetching teacher: $e');
      return null;
    }
  }

  /// Get call logs for student as stream (polling every 30 seconds)
  Stream<List<Map<String, dynamic>>> getCallLogs(String studentId) async* {
    while (true) {
      try {
        final response = await http.get(
          Uri.parse('$_baseUrl/api/student/$studentId/call-logs?limit=50'),
          headers: {'Content-Type': 'application/json'},
        );

        if (response.statusCode == 200) {
          final data = jsonDecode(response.body);
          final List<dynamic> callLogs = data['callLogs'] ?? [];
          yield callLogs.map((log) {
            final m = Map<String, dynamic>.from(log);
            // Convert ISO strings to DateTime
            if (m['createdAt'] is String) {
              m['createdAt'] = DateTime.parse(m['createdAt']);
            }
            if (m['startTime'] is String) {
              m['startTime'] = DateTime.parse(m['startTime']);
            }
            if (m['endTime'] is String) {
              m['endTime'] = DateTime.parse(m['endTime']);
            }
            return m;
          }).toList();
        } else {
          yield [];
        }
      } catch (e) {
        debugPrint('Error fetching call logs: $e');
        yield [];
      }
      await Future.delayed(const Duration(seconds: 30));
    }
  }

  /// Get messages for user (one-time fetch, use WebSocket for real-time updates)
  Future<List<Map<String, dynamic>>> getMessages(String userId) async {
    try {
      final response = await http.get(
        Uri.parse('$_baseUrl/api/student/$userId/messages?limit=50'),
        headers: {'Content-Type': 'application/json'},
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        final List<dynamic> messages = data['messages'] ?? [];
        return messages.map((msg) {
          final m = Map<String, dynamic>.from(msg);
          if (m['timestamp'] is String) {
            m['timestamp'] = DateTime.parse(m['timestamp']);
          }
          return m;
        }).toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching messages: $e');
      return [];
    }
  }

  /// Get user data
  Future<Map<String, dynamic>?> getUser(String userId) async {
    try {
      final response = await http.get(
        Uri.parse('$_baseUrl/api/user/$userId'),
        headers: {'Content-Type': 'application/json'},
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return null;
    } catch (e) {
      debugPrint('Error fetching user: $e');
      return null;
    }
  }

  /// Update user online status (handled by auth service via REST API now)
  Future<void> setOnlineStatus(String userId, bool online) async {
    debugPrint('✅ Online status updates handled by auth service');
  }

  /// Get student by ID
  Future<Map<String, dynamic>?> getStudentById(String studentId) async {
    return getUser(studentId);
  }

  /// Get teacher by ID
  Future<Map<String, dynamic>?> getTeacherById(String teacherId) async {
    return getTeacher(teacherId);
  }

  /// Get teacher status stream (polling every 15 seconds)
  Stream<Map<String, dynamic>?> getTeacherStream(String teacherId) async* {
    while (true) {
      yield await getTeacher(teacherId);
      await Future.delayed(const Duration(seconds: 15));
    }
  }

  /// Get call logs as list with pagination
  Future<List<Map<String, dynamic>>> getCallLogsAsList(
    String studentId, {
    int limit = 10,
    int offset = 0,
  }) async {
    try {
      final response = await http.get(
        Uri.parse(
            '$_baseUrl/api/student/$studentId/call-logs?limit=$limit&offset=$offset'),
        headers: {'Content-Type': 'application/json'},
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        final List<dynamic> callLogs = data['callLogs'] ?? [];
        return callLogs.map((log) {
          final m = Map<String, dynamic>.from(log);
          // Convert ISO strings to DateTime
          if (m['createdAt'] is String) {
            m['createdAt'] = DateTime.parse(m['createdAt']);
          }
          if (m['startTime'] is String) {
            m['startTime'] = DateTime.parse(m['startTime']);
          }
          if (m['endTime'] is String) {
            m['endTime'] = DateTime.parse(m['endTime']);
          }
          return m;
        }).toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching call logs: $e');
      return [];
    }
  }

  /// Get unread message count
  Future<int> getUnreadMessageCount(String userId) async {
    try {
      final response = await http.get(
        Uri.parse('$_baseUrl/api/student/$userId/messages?limit=50'),
        headers: {'Content-Type': 'application/json'},
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        final List<dynamic> messages = data['messages'] ?? [];
        return messages.where((msg) => msg['isRead'] == false).length;
      }
      return 0;
    } catch (e) {
      debugPrint('Error fetching unread message count: $e');
      return 0;
    }
  }

  /// Get scheduled classes for a date range
  Stream<List<Map<String, dynamic>>> getScheduledClasses(
    String studentId,
    DateTime startDate,
    DateTime endDate,
  ) {
    // TODO: Implement API endpoint for scheduled classes
    return Stream.value([]);
  }

  /// Get conversations for a user
  Future<List<Map<String, dynamic>>> getConversations(String userId) async {
    try {
      final response = await http.get(
        Uri.parse('$_baseUrl/api/student/$userId/conversations'),
        headers: {'Content-Type': 'application/json'},
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        final List<dynamic> conversations = data['conversations'] ?? [];
        return conversations.map((conv) {
          final m = Map<String, dynamic>.from(conv);
          if (m['lastMessageTime'] is String) {
            m['lastMessageTime'] = DateTime.parse(m['lastMessageTime']);
          }
          return m;
        }).toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching conversations: $e');
      return [];
    }
  }

  /// Get conversations as stream (use WebSocket for real-time updates)
  /// This is kept for backwards compatibility but should be replaced with WebSocket listeners
  Stream<List<Map<String, dynamic>>> getConversationsStream(
      String userId) async* {
    yield await getConversations(userId);
    // No more polling - use WebSocket 'receive-message' events for updates
  }

  /// Get messages for a conversation
  Future<List<Map<String, dynamic>>> getMessagesForConversation(
      String conversationId) async {
    try {
      final response = await http.get(
        Uri.parse('$_baseUrl/api/conversation/$conversationId/messages'),
        headers: {'Content-Type': 'application/json'},
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        final List<dynamic> messages = data['messages'] ?? [];
        return messages.map((msg) {
          final m = Map<String, dynamic>.from(msg);
          if (m['timestamp'] is String) {
            m['timestamp'] = DateTime.parse(m['timestamp']);
          }
          return m;
        }).toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching conversation messages: $e');
      return [];
    }
  }

  /// Get messages for a conversation as stream (use WebSocket for real-time updates)
  /// This is kept for backwards compatibility but should be replaced with WebSocket listeners
  Stream<List<Map<String, dynamic>>> getMessagesForConversationStream(
      String conversationId) async* {
    yield await getMessagesForConversation(conversationId);
    // No more polling - use WebSocket 'receive-message' events for updates
  }

  /// Send a message
  Future<Map<String, dynamic>> sendMessage({
    required String senderId,
    required String receiverId,
    required String content,
    required String senderName,
    required String receiverName,
    required String senderRole,
    required String receiverRole,
    String type = 'text',
  }) async {
    try {
      final response = await http.post(
        Uri.parse('$_baseUrl/api/messages/send'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'senderId': senderId,
          'receiverId': receiverId,
          'content': content,
          'senderName': senderName,
          'receiverName': receiverName,
          'senderRole': senderRole,
          'receiverRole': receiverRole,
          'type': type,
        }),
      );

      if (response.statusCode == 200) {
        return {'success': true};
      }

      final error =
          jsonDecode(response.body)['error'] ?? 'Failed to send message';
      return {'success': false, 'error': error};
    } catch (e) {
      debugPrint('Error sending message: $e');
      return {'success': false, 'error': e.toString()};
    }
  }

  /// Mark messages as read
  Future<void> markMessagesAsRead(String conversationId, String userId) async {
    try {
      final response = await http.post(
        Uri.parse('$_baseUrl/api/messages/mark-read'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'conversationId': conversationId,
          'userId': userId,
        }),
      );

      if (response.statusCode == 200) {
        debugPrint('✅ Messages marked as read');
      } else {
        debugPrint('⚠️ Failed to mark messages as read');
      }
    } catch (e) {
      debugPrint('Error marking messages as read: $e');
    }
  }

  /// Get users by role
  Future<List<Map<String, dynamic>>> getUsersByRole(String role) async {
    String endpoint;
    String dataKey;

    if (role == 'teacher') {
      endpoint = '/api/teachers';
      dataKey = 'teachers';
    } else if (role == 'admin') {
      endpoint = '/api/admins';
      dataKey = 'admins';
    } else {
      // For other roles, would need a dedicated endpoint
      return [];
    }

    try {
      final response = await http.get(
        Uri.parse('$_baseUrl$endpoint'),
        headers: {'Content-Type': 'application/json'},
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        final List<dynamic> users = data[dataKey] ?? [];
        return users.map((u) => Map<String, dynamic>.from(u)).toList();
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching $role by role: $e');
      return [];
    }
  }

  /// Calculate call statistics
  Future<Map<String, dynamic>> getCallStatistics(String studentId) async {
    try {
      final response = await http.get(
        Uri.parse('$_baseUrl/api/student/$studentId/statistics'),
        headers: {'Content-Type': 'application/json'},
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }

      return {
        'totalCalls': 0,
        'successfulCalls': 0,
        'rejectedCalls': 0,
        'failedCalls': 0,
        'successRate': 0,
        'totalDuration': 0,
        'averageDuration': 0,
        'totalRecordingSize': 0,
      };
    } catch (e) {
      debugPrint('Error fetching call statistics: $e');
      return {
        'totalCalls': 0,
        'successfulCalls': 0,
        'rejectedCalls': 0,
        'failedCalls': 0,
        'successRate': 0,
        'totalDuration': 0,
        'averageDuration': 0,
        'totalRecordingSize': 0,
      };
    }
  }
}
