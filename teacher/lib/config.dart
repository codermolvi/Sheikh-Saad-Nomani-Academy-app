class AppConfig {
  // Teacher Server URL - New Signaling Server (Port 5003)
  static const String serverUrl = 'http://148.113.203.250:5003';

  /// Get the base URL for API calls
  static String get baseUrl {
    return serverUrl;
  }

  /// Get the socket URL for WebRTC signaling
  static String get socketUrl {
    return serverUrl;
  }
}
