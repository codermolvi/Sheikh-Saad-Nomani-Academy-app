import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../config.dart';
import 'call_listener_service.dart';
import 'native_call_channel.dart';

class StudentUser {
  final String uid;
  final String email;
  final String username;
  final String role;

  StudentUser({
    required this.uid,
    required this.email,
    required this.username,
    required this.role,
  });

  factory StudentUser.fromJson(Map<String, dynamic> json) {
    return StudentUser(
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
  StudentUser? _currentUser;
  Map<String, dynamic>? _userData;
  bool _isLoading = false; // No initialization needed with REST API
  String? _error;

  StudentUser? get currentUser => _currentUser;
  Map<String, dynamic>? get userData => _userData;
  bool get isLoading => _isLoading;
  bool get isAuthSynced => _currentUser != null;
  String? get error => _error;

  // SharedPreferences keys
  static const String _keyUserData = 'student_user_data';
  static const String _keyFullUserData = 'student_full_user_data';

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
          _currentUser = StudentUser.fromJson(data);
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

        _currentUser = StudentUser.fromJson(userJson);
        _userData = fullUserJson;

        debugPrint('✅ Restored student session: ${_currentUser?.username}');

        // Update online status
        try {
          await _updateOnlineStatus(_currentUser!.uid, true);
        } catch (e) {
          debugPrint('⚠️ Failed to update online status: $e');
        }

        // Start call listener service for existing session
        try {
          await CallListenerService.start();
        } catch (e) {
          debugPrint('⚠️ Failed to start call listener: $e');
        }

        await _refreshUserProfile();
      } else {
        debugPrint('ℹ️ No existing student session found');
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

      final response = await http.post(
        Uri.parse('$_baseUrl/api/auth/login'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'email': email,
          'password': password,
        }),
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);

        // Check if user is a student
        if (data['role'] != 'student') {
          _error = 'Student access required';
          _isLoading = false;
          notifyListeners();
          return 'Student access required';
        }

        if (data['isActive'] == false) {
          const errorMessage =
              'Your account has been disabled. Please contact support.';
          _error = errorMessage;
          _isLoading = false;
          notifyListeners();
          return errorMessage;
        }

        _currentUser = StudentUser.fromJson(data);
        _userData = data;

        // Save to SharedPreferences for persistent session
        try {
          final prefs = await SharedPreferences.getInstance();
          await prefs.setString(
              _keyUserData, jsonEncode(_currentUser!.toJson()));
          await prefs.setString(_keyFullUserData, jsonEncode(_userData));
          debugPrint('✅ Student session saved to local storage');
        } catch (e) {
          debugPrint('⚠️ Failed to save session: $e');
          // Don't fail login if storage fails
        }

        // Set user session in native code (iOS/macOS) for push token registration
        try {
          await NativeCallChannel.setUserSession(_currentUser!.uid, _currentUser!.role);
        } catch (e) {
          debugPrint('⚠️ Failed to set user session in native code: $e');
          // Don't fail login if native call fails
        }

        // Update online status to true
        try {
          await _updateOnlineStatus(_currentUser!.uid, true);
        } catch (e) {
          debugPrint('⚠️ Failed to update online status: $e');
          // Don't fail login if online status update fails
        }

        // Start call listener service to keep app alive for incoming calls
        try {
          await CallListenerService.start();
        } catch (e) {
          debugPrint('⚠️ Failed to start call listener: $e');
          // Don't fail login if call listener fails to start
        }

        _isLoading = false;
        notifyListeners();
        return null; // Success
      } else if (response.statusCode == 401) {
        _error = 'Invalid email or password';
        _isLoading = false;
        notifyListeners();
        return 'Invalid email or password';
      } else if (response.statusCode == 403) {
        const errorMessage =
            'Your account has been disabled. Please contact support.';
        _error = errorMessage;
        _isLoading = false;
        notifyListeners();
        return errorMessage;
      } else {
        _error = 'Login failed: ${response.statusCode}';
        _isLoading = false;
        notifyListeners();
        return 'Login failed: ${response.statusCode}';
      }
    } catch (e) {
      String errorMessage = 'Network error. Please check your connection';

      if (e.toString().contains('Connection refused')) {
        errorMessage =
            'Cannot connect to server at ${AppConfig.serverUrl}. Please check the server is running';
      } else if (e.toString().contains('SocketException')) {
        errorMessage = 'Network error. Please check your connection';
      } else {
        errorMessage = 'An unexpected error occurred: ${e.toString()}';
      }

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

    // Stop call listener service when logging out
    try {
      await CallListenerService.stop();
    } catch (e) {
      debugPrint('⚠️ Failed to stop call listener: $e');
    }

    // Clear user session in native code (iOS/macOS)
    try {
      await NativeCallChannel.clearUserSession();
    } catch (e) {
      debugPrint('⚠️ Failed to clear user session in native code: $e');
    }

    // Clear saved session from SharedPreferences
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_keyUserData);
      await prefs.remove(_keyFullUserData);
      debugPrint('✅ Student session cleared from local storage');
    } catch (e) {
      debugPrint('⚠️ Failed to clear session: $e');
    }

    _currentUser = null;
    _userData = null;
    notifyListeners();
  }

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

  String get userName =>
      _userData?['username'] ?? _userData?['name'] ?? 'Student';
  String get userEmail => _currentUser?.email ?? '';
}
