import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../config.dart';

class AppConfigService {
  static const String _cacheKey = 'flutter_student_app_config';

  Map<String, dynamic>? _currentConfig;

  // Default fallback configuration
  static final Map<String, dynamic> _defaultConfig = {
    'socketUrl': AppConfig.serverUrl,
    'apiBaseUrl': AppConfig.baseUrl,
    'appEnv': 'production',
    'sttEnabled': true,
  };

  /// Initialize app config from server
  Future<Map<String, dynamic>> initialize() async {
    debugPrint('🔧 Initializing app config...');

    try {
      // Try to fetch from server
      final serverConfig = await _fetchConfigFromServer();

      if (serverConfig != null) {
        debugPrint('✅ Using server config');
        _currentConfig = _buildConfig(serverConfig);
        await _cacheConfig(_currentConfig!);
        return _currentConfig!;
      }
    } catch (error) {
      debugPrint('❌ Failed to load config from server: $error');
    }

    // Fallback to cache
    try {
      final cached = await _loadConfigFromCache();
      if (cached != null) {
        debugPrint('📦 Using cached config');
        _currentConfig = cached;
        return _currentConfig!;
      }
    } catch (error) {
      debugPrint('⚠️ Failed to load cached config: $error');
    }

    // Final fallback to defaults
    debugPrint('⚙️ Using default config');
    _currentConfig = _buildConfig(_defaultConfig);
    return _currentConfig!;
  }

  /// Fetch config from server via REST API
  Future<Map<String, dynamic>?> _fetchConfigFromServer() async {
    debugPrint('📡 Fetching app config from server...');

    try {
      final response = await http.get(
        Uri.parse('${AppConfig.baseUrl}/api/config'),
        headers: {'Content-Type': 'application/json'},
      ).timeout(
        const Duration(seconds: 10),
        onTimeout: () {
          throw Exception('Server fetch timeout (10s)');
        },
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        debugPrint('✅ App config loaded from server');
        debugPrint('🔄 App config socketUrl: ${data['socketUrl'] ?? 'null'}');
        debugPrint(
            '🔄 TURN config: ${data['turn'] != null ? 'Loaded' : 'Not available'}');
        return data;
      } else {
        debugPrint('⚠️ App config request failed: ${response.statusCode}');
        return null;
      }
    } catch (e) {
      debugPrint('❌ Error fetching config from server: $e');
      rethrow;
    }
  }

  /// Build normalized config
  Map<String, dynamic> _buildConfig(Map<String, dynamic> partial) {
    final turnConfig = _normalizeTurnConfig(
      partial['turn'] ?? partial['turnConfig'] ?? partial['turnServer'],
    );

    debugPrint('🔧 App config normalized: socketUrl=${partial['socketUrl'] ?? _defaultConfig['socketUrl']}, turn=${turnConfig != null ? 'yes' : 'no'}');

    return {
      'apiBaseUrl': partial['apiBaseUrl'] ?? _defaultConfig['apiBaseUrl'],
      'socketUrl': partial['socketUrl'] ?? _defaultConfig['socketUrl'],
      'appEnv': partial['appEnv'] ??
          partial['environment'] ??
          _defaultConfig['appEnv'],
      'turn': turnConfig,
      'sttEnabled': partial['sttEnabled'] ??
          partial['enableStt'] ??
          _defaultConfig['sttEnabled'],
      'updatedAt': partial['updatedAt'],
    };
  }

  /// Normalize TURN server config
  Map<String, dynamic>? _normalizeTurnConfig(dynamic turn) {
    if (turn == null) return null;

    Map<String, dynamic> turnMap;

    // Handle array format
    if (turn is List && turn.isNotEmpty) {
      turnMap = turn.first is Map ? Map<String, dynamic>.from(turn.first) : {};
    } else if (turn is Map) {
      turnMap = Map<String, dynamic>.from(turn);
    } else {
      return null;
    }

    // Extract values
    final host = turnMap['host'] as String?;
    final port = turnMap['port'] as int? ?? 3478;
    final username =
        turnMap['username'] as String? ?? turnMap['user'] as String?;
    final credential =
        turnMap['credential'] as String? ?? turnMap['password'] as String?;

    // Handle urls field
    List<String> urls = [];
    if (turnMap['urls'] != null) {
      if (turnMap['urls'] is List) {
        urls = (turnMap['urls'] as List).map((e) => e.toString()).toList();
      } else if (turnMap['urls'] is String) {
        urls = [turnMap['urls'] as String];
      }
    }

    // Generate URLs from host if not provided
    if (urls.isEmpty && host != null) {
      urls = [
        'turn:$host:$port?transport=udp',
        'turn:$host:$port?transport=tcp',
      ];
    }

    return {
      'host': host,
      'port': port,
      'username': username,
      'credential': credential,
      'urls': urls,
    };
  }

  /// Cache config to local storage
  Future<void> _cacheConfig(Map<String, dynamic> config) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final payload = {
        'config': config,
        'cachedAt': DateTime.now().millisecondsSinceEpoch,
      };
      await prefs.setString(_cacheKey, jsonEncode(payload));
    } catch (e) {
      debugPrint('⚠️ Failed to cache app config: $e');
    }
  }

  /// Load config from cache
  Future<Map<String, dynamic>?> _loadConfigFromCache() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_cacheKey);

      if (raw == null) return null;

      final parsed = jsonDecode(raw);
      if (parsed != null && parsed['config'] != null) {
        return Map<String, dynamic>.from(parsed['config']);
      }
    } catch (e) {
      debugPrint('⚠️ Failed to parse cached app config: $e');
    }

    return null;
  }

  /// Verify signaling server health
  Future<void> verifySocketHealth() async {
    final socketUrl = getSocketUrl();
    try {
      final response = await http
          .get(Uri.parse('$socketUrl/health'))
          .timeout(const Duration(seconds: 5));
      if (response.statusCode != 200) {
        throw Exception('Signaling server unhealthy');
      }
    } catch (e) {
      throw Exception('Signaling server unavailable');
    }
  }

  /// Get current config
  Map<String, dynamic> getConfig() {
    return _currentConfig ?? _buildConfig(_defaultConfig);
  }

  /// Get socket URL
  String getSocketUrl() {
    final config = getConfig();
    return config['socketUrl'] as String? ??
        _defaultConfig['socketUrl'] as String;
  }

  /// Get TURN server config
  Map<String, dynamic>? getTurnConfig() {
    final config = getConfig();
    return config['turn'] as Map<String, dynamic>?;
  }

  /// Whether live STT is enabled
  bool isSttEnabled() {
    final config = getConfig();
    final enabled = config['sttEnabled'];
    return enabled is bool ? enabled : true;
  }

  /// API base URL for REST calls
  String getApiBaseUrl() {
    final config = getConfig();
    return config['apiBaseUrl'] as String? ?? AppConfig.baseUrl;
  }

  /// Admin API URL for pattern detection alerts
  String getAdminApiUrl() {
    final config = getConfig();
    // Check for specific admin URL, otherwise use base URL
    return config['adminApiUrl'] as String? ?? getApiBaseUrl();
  }
}
