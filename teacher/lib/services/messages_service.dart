import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../config.dart';
import 'pattern_monitoring_service.dart';

class MessagesService with ChangeNotifier {
  MessagesService({String? baseUrl}) : _baseUrl = baseUrl ?? AppConfig.baseUrl;

  final String _baseUrl;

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

  /// Get messages for a conversation as stream (one-shot).
  Stream<List<Map<String, dynamic>>> getMessagesForConversationStream(
      String conversationId) async* {
    yield await getMessagesForConversation(conversationId);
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
      // Check for inappropriate patterns in message content
      PatternAlert? patternAlert;
      if (type == 'text' && content.trim().isNotEmpty) {
        patternAlert = PatternMonitoringService.checkTranscript(content);

        if (patternAlert != null) {
          debugPrint('🚨 PATTERN DETECTED IN MESSAGE');
          debugPrint('   Severity: ${patternAlert.severity}');
          debugPrint('   Reason: ${patternAlert.reason}');
          debugPrint('   Keyword: ${patternAlert.keyword}');
          debugPrint('   Content: $content');

          // Save to safety alerts
          await _saveFlaggedMessage(
            senderId: senderId,
            receiverId: receiverId,
            content: content,
            senderName: senderName,
            receiverName: receiverName,
            senderRole: senderRole,
            receiverRole: receiverRole,
            alert: patternAlert,
          );
        }
      }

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
          // Include pattern alert info
          'patternAlert': patternAlert?.toJson(),
        }),
      );

      if (response.statusCode == 200) {
        return {'success': true, 'patternAlert': patternAlert};
      }

      final error =
          jsonDecode(response.body)['error'] ?? 'Failed to send message';
      return {'success': false, 'error': error};
    } catch (e) {
      debugPrint('Error sending message: $e');
      return {'success': false, 'error': e.toString()};
    }
  }

  /// Save flagged message to backend (message_alerts collection)
  Future<void> _saveFlaggedMessage({
    required String senderId,
    required String receiverId,
    required String content,
    required String senderName,
    required String receiverName,
    required String senderRole,
    required String receiverRole,
    required PatternAlert alert,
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
        Uri.parse('$_baseUrl/api/message-alert'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          // Core alert fields (same structure as safety_alerts)
          'alertCategory': 'teacher_monitoring',
          'alertSource': 'message',
          'communicationType': 'message',
          'contentType': 'text_message',
          'createdAt': now.toIso8601String(),
          'detectionSource': 'message_monitoring',
          'flagged': true,
          'immediateAlert': alert.severity == 'high',
          'reason': alert.reason,
          'receiverId': receiverRole == 'student' ? receiverId : senderId,
          'resolved': false,
          'senderId': senderRole == 'teacher' ? senderId : receiverId,
          'severity': alert.severity,
          'source': 'message_monitoring',
          'studentId': receiverRole == 'student' ? receiverId : senderId,
          'teacherId': senderRole == 'teacher' ? senderId : receiverId,
          'teacherName': senderRole == 'teacher' ? senderName : receiverName,
          'type': alertType,
          'userRole': senderRole,

          // Message-specific fields (NOT call-related)
          'messageContent': content,
          'patternMatched': alert.pattern,
          'senderName': senderName,
          'receiverName': receiverName,
          'conversationId': _getConversationId(senderId, receiverId),
        }),
      ).timeout(const Duration(seconds: 5));

      if (response.statusCode == 200) {
        debugPrint('✅ Message alert saved to Firestore (message_alerts collection)');
      } else {
        debugPrint('⚠️ Failed to save message alert: ${response.statusCode}');
      }
    } catch (e) {
      debugPrint('❌ Error saving message alert: $e');
    }
  }

  /// Generate conversation ID for message alerts
  String _getConversationId(String userId1, String userId2) {
    final participants = [userId1, userId2]..sort();
    return participants.join('_');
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
}
