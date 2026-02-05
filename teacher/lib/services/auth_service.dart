import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../config.dart';

class TeacherUser {
  final String uid;
  final String email;
  final String username;
  final String role;

  TeacherUser({
    required this.uid,
    required this.email,
    required this.username,
    required this.role,
  });

  factory TeacherUser.fromJson(Map<String, dynamic> json) {
    return TeacherUser(
      uid: json['uid'] ?? '',
      email: json['email'] ?? '',
      username: json['username'] ?? json['name'] ?? '',
      role: json['role'] ?? '',
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'uid': uid,
      'email': email,
      'username': username,
      'role': role,
    };
  }
}

class AuthService with ChangeNotifier {
  AuthService({String? baseUrl}) : _baseUrl = baseUrl ?? AppConfig.baseUrl;

  final String _baseUrl;
  TeacherUser? _currentUser;
  Map<String, dynamic>? _userData;
  bool _isLoading = false;
  String? _error;

  TeacherUser? get currentUser => _currentUser;
  Map<String, dynamic>? get userData => _userData;
  bool get isLoading => _isLoading;
  bool get isAuthSynced => _currentUser != null;
  String? get error => _error;

  // SharedPreferences keys
  static const String _keyUserData = 'teacher_user_data';
  static const String _keyFullUserData = 'teacher_full_user_data';

  Future<void> _updateOnlineStatus(String userId, bool isOnline) async {
    try {
      final response = await http.post(
        Uri.parse('$_baseUrl/api/auth/updateOnlineStatus'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'userId': userId,
          'isOnline': isOnline,
        }),
      );

      if (response.statusCode == 200) {
        debugPrint('✅ Updated online status: $isOnline');
      } else {
        debugPrint('⚠️ Failed to update online status: ${response.statusCode}');
      }
    } catch (e) {
      debugPrint('❌ Error updating online status: $e');
      rethrow;
    }
  }

  Future<void> _refreshUserProfile() async {
    if (_currentUser == null) return;

    try {
      final response = await http.get(
        Uri.parse('$_baseUrl/api/user/${_currentUser!.uid}'),
        headers: {'Content-Type': 'application/json'},
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        final isActive = data['isActive'] != false;

        if (!isActive) {
          await handleForcedDisable(
              'Your account has been disabled by an administrator.');
        } else {
          _userData = data;
          _currentUser = TeacherUser.fromJson(data);
          final prefs = await SharedPreferences.getInstance();
          await prefs.setString(_keyFullUserData, jsonEncode(_userData));
          await prefs.setString(
              _keyUserData, jsonEncode(_currentUser!.toJson()));
        }
      } else if (response.statusCode == 404) {
        await handleForcedDisable('Your account no longer exists.');
      }
    } catch (e) {
      debugPrint('⚠️ Failed to refresh user profile: $e');
    }
  }

  Future<void> handleForcedDisable([String? reason]) async {
    final message = reason ?? 'Your account has been disabled.';
    await signOut();
    _error = message;
    _isLoading = false;
    notifyListeners();
  }

  /// Check for existing session on app startup
  Future<void> checkExistingSession() async {
    try {
      _isLoading = true;
      notifyListeners();

      final prefs = await SharedPreferences.getInstance();
      final userDataString = prefs.getString(_keyUserData);
      final fullUserDataString = prefs.getString(_keyFullUserData);

      if (userDataString != null && fullUserDataString != null) {
        final userJson = jsonDecode(userDataString);
        final fullUserJson = jsonDecode(fullUserDataString);

        _currentUser = TeacherUser.fromJson(userJson);
        _userData = fullUserJson;

        debugPrint('✅ Restored teacher session: ${_currentUser?.username}');

        // Update online status
        try {
          await _updateOnlineStatus(_currentUser!.uid, true);
        } catch (e) {
          debugPrint('⚠️ Failed to update online status: $e');
        }

        await _refreshUserProfile();
      } else {
        debugPrint('ℹ️ No existing teacher session found');
      }

      _isLoading = false;
      notifyListeners();
    } catch (e) {
      debugPrint('❌ Error checking existing session: $e');
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<String?> signIn(String email, String password) async {
    try {
      _isLoading = true;
      _error = null;
      notifyListeners();

      debugPrint('🔐 Attempting login for: $email');

      final response = await http.post(
        Uri.parse('$_baseUrl/api/auth/login'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'email': email,
          'password': password,
        }),
      );

      debugPrint('📡 Login response status: ${response.statusCode}');

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        debugPrint('📄 User data received: ${data['role']}');

        // Check if user is a teacher
        if (data['role'] != 'teacher') {
          _error = 'Teacher access required. User role is: ${data['role']}';
          _isLoading = false;
          notifyListeners();
          return 'Teacher access required';
        }

        if (data['isActive'] == false) {
          const errorMessage =
              'Your account has been disabled. Please contact support.';
          _error = errorMessage;
          _isLoading = false;
          notifyListeners();
          return errorMessage;
        }

        _currentUser = TeacherUser.fromJson(data);
        _userData = data;

        // Save to SharedPreferences for persistent session
        try {
          final prefs = await SharedPreferences.getInstance();
          await prefs.setString(
              _keyUserData, jsonEncode(_currentUser!.toJson()));
          await prefs.setString(_keyFullUserData, jsonEncode(_userData));
          debugPrint('✅ Teacher session saved to local storage');
        } catch (e) {
          debugPrint('⚠️ Failed to save session: $e');
          // Don't fail login if storage fails
        }

        // Update online status to true
        try {
          await _updateOnlineStatus(_currentUser!.uid, true);
        } catch (e) {
          debugPrint('⚠️ Failed to update online status: $e');
          // Don't fail login if online status update fails
        }

        _isLoading = false;
        notifyListeners();
        return null; // Success
      } else if (response.statusCode == 401) {
        const errorMessage = 'Invalid email or password';
        _error = errorMessage;
        _isLoading = false;
        notifyListeners();
        return errorMessage;
      } else {
        final errorMessage = 'Login failed: ${response.statusCode}';
        _error = errorMessage;
        _isLoading = false;
        notifyListeners();
        return errorMessage;
      }
    } catch (e) {
      String errorMessage = 'Network error. Please check your connection';

      if (e.toString().contains('Connection refused')) {
        errorMessage = 'Cannot connect to server. Please check your connection';
      } else if (e.toString().contains('SocketException')) {
        errorMessage = 'Network error. Please check your connection';
      } else {
        errorMessage = 'An unexpected error occurred: ${e.toString()}';
      }

      debugPrint('❌ Login error: $e');
      _error = errorMessage;
      _isLoading = false;
      notifyListeners();
      return errorMessage;
    }
  }

  Future<void> signOut() async {
    // Update online status to false before signing out
    if (_currentUser != null) {
      try {
        await _updateOnlineStatus(_currentUser!.uid, false);
      } catch (e) {
        debugPrint('⚠️ Failed to update online status on logout: $e');
        // Continue with logout even if status update fails
      }
    }

    // Clear saved session from SharedPreferences
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_keyUserData);
      await prefs.remove(_keyFullUserData);
      debugPrint('✅ Teacher session cleared from local storage');
    } catch (e) {
      debugPrint('⚠️ Failed to clear session: $e');
    }

    _currentUser = null;
    _userData = null;
    notifyListeners();
  }

  String get userName =>
      _userData?['username'] ?? _userData?['name'] ?? 'Teacher';
  String get userEmail => _currentUser?.email ?? '';
}
