# Saad Nomani Academy - Teacher App

A cross-platform desktop application for Quran teachers to conduct video calls with students. Built with Flutter for Windows, macOS, and Linux.

## Features

### ✅ Implemented

- **Authentication**
  - Teacher login with email/password
  - Session persistence
  - Automatic session restoration
  - Role-based access control

- **Student Management**
  - View all students
  - See online/offline status
  - Search and filter students
  - Student profile display

- **Video Calling**
  - One-to-one video calls with students
  - WebRTC-based real-time communication
  - Audio and video controls
  - Adaptive video quality (HD/Standard)

- **Call Controls**
  - Microphone mute/unmute
  - Camera on/off
  - Screen sharing
  - Call recording (UI ready, backend pending)
  - End call

- **Call History**
  - Track completed calls
  - View call duration
  - Call statistics
  - Filter by date range

- **Settings**
  - Video quality preferences (HD/Standard)
  - Default microphone state
  - Default camera state
  - Account information

### 🚧 Planned Features

- **Virtual Background** (TFLite + MediaPipe integration)
- **Call Recording** (Desktop-compatible recording service)
- **Whiteboard** (Canvas-based collaborative drawing)
- **Multi-student Calls** (Expand from one-to-one to group calls)
- **Chat** (In-call text messaging)
- **File Sharing** (Send/receive files during calls)

## Architecture

### Tech Stack

- **Framework**: Flutter 3.10.4+
- **State Management**: Provider
- **WebRTC**: flutter_webrtc ^0.11.7
- **Real-time Communication**: socket_io_client ^2.0.3+1
- **Local Storage**: shared_preferences ^2.2.2
- **Window Management**: window_manager ^0.3.7

### Project Structure

```
lib/
├── config.dart                   # App configuration
├── main.dart                     # Entry point with Provider setup
├── screens/
│   ├── login_screen.dart         # Authentication UI
│   ├── dashboard_screen.dart     # Students list & main navigation
│   ├── video_call_screen.dart    # Video call interface
│   ├── settings_screen.dart      # App settings
│   └── call_history_screen.dart  # Call history & statistics
├── services/
│   ├── auth_service.dart         # Authentication & session management
│   ├── webrtc_service.dart       # WebRTC implementation (1,537 lines)
│   ├── students_service.dart     # Student data management
│   ├── app_config_service.dart   # Dynamic server configuration
│   ├── settings_service.dart     # User preferences
│   └── call_history_service.dart # Call tracking & statistics
└── widgets/
    ├── student_card.dart         # Reusable student list item
    ├── connection_status_indicator.dart
    ├── empty_state.dart
    ├── loading_overlay.dart
    └── call_control_button.dart
```

## Server Configuration

### Current Server
- **URL**: `http://148.113.203.250:5005`
- **TURN Server**: `148.113.203.250:3478`

### API Endpoints

- `POST /api/auth/login` - Teacher authentication
- `GET /api/user/:uid` - Get user profile
- `POST /api/auth/updateOnlineStatus` - Update online status
- `GET /api/users?role=student` - Fetch students list
- `GET /api/config` - Get dynamic configuration (TURN credentials, etc.)

## Getting Started

### Prerequisites

- Flutter SDK 3.10.4 or higher
- Desktop development enabled for your platform:
  - **macOS**: Xcode
  - **Windows**: Visual Studio 2022 with Desktop C++ workload
  - **Linux**: GTK+ development libraries

### Installation

1. **Navigate to project directory**
   ```bash
   cd /Users/mc/tarteel/dev/teacher_desktop
   ```

2. **Install dependencies**
   ```bash
   flutter pub get
   ```

3. **Verify setup**
   ```bash
   flutter doctor
   flutter devices
   ```

### Running the App

**macOS:**
```bash
flutter run -d macos
```

**Windows:**
```bash
flutter run -d windows
```

**Linux:**
```bash
flutter run -d linux
```

### Building for Production

**macOS:**
```bash
flutter build macos --release
```

**Windows:**
```bash
flutter build windows --release
```

**Linux:**
```bash
flutter build linux --release
```

## Development

### Code Reuse from Student App

This project reuses **60-70% of code** from the Flutter Student app:
- ✅ `webrtc_service.dart` - 1,537 lines (adapted for teacher role)
- ✅ `app_config_service.dart` - 100% reusable
- ✅ `settings_service.dart` - 100% reusable
- ✅ `auth_service.dart` - Adapted (StudentUser → TeacherUser)

### Key Differences from Student App

| Feature | Student App | Teacher App |
|---------|-------------|-------------|
| **Call Initiation** | Cannot initiate | Can initiate calls |
| **WebRTC Role** | Answerer (creates ANSWER) | Caller (creates OFFER) |
| **Screen Sharing** | View only | Can share screen |
| **Recording** | No control | Can start/stop recording |

## Documentation

- **Migration Plan**: `FLUTTER_TEACHER_APP_MIGRATION_PLAN.md` (in /dev directory)
- **Virtual Background**: `VIRTUAL_BACKGROUND_IMPLEMENTATION.md` (in this directory)

## Version

**Current**: 1.0.0+1

## License

Proprietary - Tarteel Platform
