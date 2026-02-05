# Pattern Detection - Complete Implementation Guide

## ✅ Architecture (Correct!)

**Teacher/Student Apps (Flutter):**
- Send REST API requests to `server.js`
- `server.js` handles all Firestore operations
- **Why:** Firestore SDK doesn't work well with Flutter desktop

**Admin App (Electron/Web):**
- Connects DIRECTLY to Firestore
- Uses Firestore SDK (works fine in web/electron)
- No `server.js` needed for admin

## Pattern Detection Flow

```
Teacher App (Windows Desktop)
    ↓
Tesseract OCR (client-side) - detects Arabic/English patterns
    ↓
HTTP POST to server.js → /api/safety-alerts
    ↓
server.js saves to Firestore (safety_alerts collection)
    ↓
Admin App reads from Firestore (real-time listener)
    ↓
Alert appears in admin dashboard!
```

**Key Points:**
- ✅ OCR processing happens on teacher's Windows desktop (client-side)
- ✅ Teacher app sends alert to server.js via HTTP
- ✅ server.js saves to Firestore
- ✅ Admin app reads from Firestore directly
- ✅ Same architecture as existing teacher/student CRUD operations

## Installation

### 1. Install Tesseract OCR on Windows

**Run installer:**
- Download from: https://github.com/UB-Mannheim/tesseract/wiki
- Select **Arabic language** during installation
- Check "Add Tesseract to PATH"

**Verify:**
```powershell
# Add to current session if needed
$env:Path += ";C:\Program Files\Tesseract-OCR"

# Verify installation
tesseract --version
tesseract --list-langs  # Should show 'ara' and 'eng'
```

### 2. Build Teacher App

```powershell
cd D:\tarteel\new-apps\teacher-new\teacher

# Clean previous builds
flutter clean

# Get packages
flutter pub get

# Build and run
flutter run -d windows
```

### 3. Start server.js

```bash
cd /path/to/webrtc-server
npm start
# Server should start on port 3000
```

### 4. Start Admin App

```bash
cd /path/to/admin-app
npm start
# Admin app should start on port 3000 (or configured port)
```

## Testing End-to-End

### 1. Start All Services

```bash
# Terminal 1: Start server.js
cd /mnt/d/tarteel/new-apps/webrtc-server
node server.js

# Terminal 2: Start admin app
cd /mnt/d/tarteel/new-apps/admin
npm start

# PowerShell: Start teacher app
cd D:\tarteel\new-apps\teacher-new\teacher
flutter run -d windows
```

### 2. Test Pattern Detection

1. **Login to teacher app**
2. **Start a video call** with a student
3. **Click "Monitor" button** to enable pattern detection
4. **Show text to camera:**
   - Arabic: **"امتحان کا جواب"** (exam answer)
   - English: **"exam answer"**
5. **Wait 3-5 seconds** for OCR processing

### 3. Check Logs

**Teacher App Console:**
```
📸 Captured frame: 640x480
📝 Running Tesseract OCR on frame...
📝 Detected text: امتحان کا جواب
🚨 Pattern detected! Matched: [امتحان, جواب]
✅ Alert sent to server and saved to Firestore with ID: abc123
```

**server.js Console:**
```
🔍 POST /api/safety-alerts (Pattern Detection)
✅ Pattern detection alert saved: abc123
   - Teacher: John Doe (teacher123)
   - Student: Jane Smith (student456)
   - Pattern: امتحان کا جواب
   - Keywords: امتحان, جواب
   - Severity: medium
```

**Admin App:**
- Alert appears in Dashboard
- Pattern Alerts page shows new alert
- Real-time update (no refresh needed)

## API Endpoint Details

### POST /api/safety-alerts

**URL:** `http://localhost:3000/api/safety-alerts`

**Request Body:**
```json
{
  "teacherId": "teacher123",
  "teacherName": "John Doe",
  "studentId": "student456",
  "studentName": "Jane Smith",
  "detectedPattern": "امتحان کا جواب",
  "matchedKeywords": ["امتحان", "جواب"],
  "confidenceScore": 0.8,
  "source": "camera",
  "screenshot": "base64_encoded_image",
  "timestamp": "2026-01-30T12:00:00.000Z",
  "status": "new",
  "reviewed": false,
  "alertType": "pattern_detection",
  "severity": "medium",
  "metadata": {
    "appVersion": "1.0.0",
    "platform": "teacher-desktop-windows-client",
    "ocrEngine": "tesseract-client-side"
  }
}
```

**Response:**
```json
{
  "success": true,
  "id": "abc123xyz",
  "alertId": "abc123xyz",
  "message": "Pattern detection alert saved successfully"
}
```

## Configuration

### Server URL

By default, teacher app connects to `http://localhost:3000/api`

To change (in `app_config_service.dart` or similar):
```dart
final patternDetection = context.read<PatternDetectionServiceClient>();
patternDetection.setApiUrl('http://your-server:3000/api');
```

### Suspicious Patterns

Edit in `pattern_detection_service_client.dart`:

```dart
final List<String> _suspiciousPatterns = [
  // Arabic/Urdu
  'جواب',  // Answer
  'امتحان', // Exam
  'سوال',  // Question
  'حل',    // Solution
  'نقل',   // Copy

  // English
  'answer', 'exam', 'test', 'solution', 'cheat', 'copy',
];
```

### Detection Interval

```dart
await _patternDetection.startDetection(
  _localRenderer!,
  source: DetectionSource.camera,
  interval: const Duration(seconds: 5),  // Default: 3 seconds
);
```

### Alert Cooldown

```dart
static const Duration _alertCooldown = Duration(seconds: 30);
```

## Troubleshooting

### Issue 1: "Tesseract not found"

**Solution:**
```powershell
# Add to PATH
$env:Path += ";C:\Program Files\Tesseract-OCR"

# Verify
tesseract --version
```

### Issue 2: "Connection refused" or "Failed to send alert"

**Symptoms:** Teacher app can't connect to server.js

**Solutions:**
1. Make sure server.js is running: `node server.js`
2. Check server is on correct port (default: 3000)
3. Check firewall settings
4. Verify URL in teacher app logs: `📡 Server API URL: http://localhost:3000/api`

### Issue 3: "Firestore not configured" (server.js)

**Symptoms:** Server returns 503 error

**Solutions:**
1. Check Firebase Admin credentials in server.js
2. Verify `serviceAccountKey.json` exists
3. Check Firebase project configuration

### Issue 4: Arabic language not supported

**Solution:**
1. Download `ara.traineddata`: https://github.com/tesseract-ocr/tessdata/blob/main/ara.traineddata
2. Copy to: `C:\Program Files\Tesseract-OCR\tessdata\`
3. Verify: `tesseract --list-langs`

### Issue 5: Alerts not appearing in admin app

**Solutions:**
1. Check admin app is connected to correct Firestore project
2. Verify `safety_alerts` collection exists in Firestore
3. Check admin app console for errors
4. Verify real-time listener is active
5. Check Firestore security rules allow reads

## Files Modified

### Teacher App

1. **`lib/services/pattern_detection_service_client.dart`**
   - Client-side OCR using Tesseract
   - HTTP API calls to server.js
   - Pattern matching logic

2. **`lib/main.dart`**
   - Registers pattern detection service

3. **`pubspec.yaml`**
   - Added dependencies:
     - `flutter_tesseract_ocr: ^0.4.25`
     - `image: ^4.1.3`
     - `http: ^1.1.0` (already existed)

### Server (webrtc-server)

1. **`server.js`**
   - Added `/api/safety-alerts` endpoint
   - Saves pattern detection alerts to Firestore

### Admin App

- **No changes needed!**
- Already configured to read from `safety_alerts` collection

## Summary

### ✅ What Works

- Client-side Tesseract OCR on Windows
- Arabic + English text recognition
- Pattern matching with custom keywords
- HTTP API to server.js
- server.js saves to Firestore
- Admin app reads from Firestore in real-time
- Consistent with existing architecture

### ✅ Advantages

- **No Firebase SDK in Flutter** - No CMake issues
- **Consistent architecture** - Same as other teacher/student operations
- **Client-side processing** - Fast OCR, works offline
- **Scalable** - Each teacher processes their own video
- **Database-centric admin** - Admin reads directly from Firestore

### 📝 Requirements

- Tesseract OCR on Windows with Arabic language
- server.js running on port 3000
- Firestore configured in server.js
- Internet connection (for API calls)

---

**Pattern detection is ready to test!** 🎉

**Last Updated:** January 30, 2026
