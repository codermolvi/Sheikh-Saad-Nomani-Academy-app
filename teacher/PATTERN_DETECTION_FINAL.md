# Pattern Detection - Client-Side Implementation (Final)

## ✅ Complete Solution

Pattern detection now works **100% client-side** on Windows desktop with **direct Firestore access**:

- ✅ **Tesseract OCR** - Local text recognition (Arabic + English)
- ✅ **Firestore REST API** - Direct database writes (no SDK, no CMake issues!)
- ✅ **Database-centric** - Same architecture as admin app

## Architecture

```
Teacher App (Windows Desktop)
    ↓
Captures video frame every 3 seconds
    ↓
Tesseract OCR - Detects Arabic/English text (client-side)
    ↓
Pattern matching (جواب, امتحان, answer, exam, etc.)
    ↓
If match found → Write to Firestore via REST API
    ↓
Admin App reads from Firestore (real-time listener)
    ↓
Alert appears in admin dashboard!
```

**Key Point:** No backend needed! Both teacher and admin apps connect directly to Firestore database.

## Installation

### 1. Install Tesseract OCR on Windows

**Download and run installer:**
- https://github.com/UB-Mannheim/tesseract/wiki
- During installation, select **Arabic language data**
- Check "Add Tesseract to PATH"

**Verify installation:**
```powershell
# Add to current session if needed
$env:Path += ";C:\Program Files\Tesseract-OCR"

# Verify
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

## How It Works

### Firestore REST API

The teacher app writes directly to Firestore using the REST API:

**Endpoint:**
```
POST https://firestore.googleapis.com/v1/projects/tarteel1-b4050/databases/(default)/documents/safety_alerts?key=API_KEY
```

**Document Format:**
```json
{
  "fields": {
    "teacherId": {"stringValue": "teacher123"},
    "teacherName": {"stringValue": "John Doe"},
    "detectedPattern": {"stringValue": "امتحان کا جواب"},
    "matchedKeywords": {
      "arrayValue": {
        "values": [
          {"stringValue": "امتحان"},
          {"stringValue": "جواب"}
        ]
      }
    },
    "screenshot": {"stringValue": "base64_image_data"},
    "timestamp": {"timestampValue": "2026-01-30T12:00:00.000Z"},
    "alertType": {"stringValue": "pattern_detection"},
    "severity": {"stringValue": "medium"},
    "status": {"stringValue": "new"},
    "reviewed": {"booleanValue": false}
  }
}
```

### Admin App Integration

**No changes needed!** Admin app already:
- ✅ Listens to `safety_alerts` collection
- ✅ Filters by `alertType == 'pattern_detection'`
- ✅ Real-time updates via `onSnapshot`
- ✅ Shows alerts in Dashboard + Pattern Alerts page

## Testing

### 1. Start Teacher App

```powershell
cd D:\tarteel\new-apps\teacher-new\teacher
flutter run -d windows
```

### 2. Start Admin App

```bash
cd /path/to/admin-app
npm start
```

### 3. Test Pattern Detection

1. Login to teacher app
2. Start a video call
3. Click "Monitor" button to enable detection
4. Show text to camera:
   - Arabic: **"امتحان کا جواب"**
   - English: **"exam answer"**
5. Wait 3-5 seconds

### 4. Check Logs (Teacher App)

```
📸 Captured frame: 640x480
📝 Running Tesseract OCR on frame...
📝 Detected text: امتحان کا جواب
🚨 Pattern detected! Matched: [امتحان, جواب]
✅ Alert saved to Firestore with ID: abc123xyz
```

### 5. Verify in Admin App

- Open admin dashboard
- Navigate to Pattern Alerts
- Alert appears in real-time!

## Configuration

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

Change how often frames are analyzed:

```dart
await _patternDetection.startDetection(
  _localRenderer!,
  source: DetectionSource.camera,
  interval: const Duration(seconds: 5),  // Default: 3 seconds
);
```

### Alert Cooldown

Prevent spam (default: 30 seconds between alerts):

```dart
static const Duration _alertCooldown = Duration(seconds: 30);
```

## Firestore Security Rules

Make sure your Firestore security rules allow writes from authenticated users:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /safety_alerts/{document} {
      // Allow writes from teacher app with API key
      allow create: if request.auth != null || true;

      // Allow reads for admin app
      allow read: if true;

      // Allow updates for admin (reviewed, notes, etc.)
      allow update: if true;
    }
  }
}
```

**Note:** The REST API uses the API key for authentication, not Firebase Auth tokens. You may need to adjust rules or use a more secure approach for production.

## Troubleshooting

### Issue 1: "Tesseract not found"

**Solution:**
```powershell
# Check installation
tesseract --version

# Add to PATH if needed
$env:Path += ";C:\Program Files\Tesseract-OCR"
```

### Issue 2: "Failed to send alert to Firestore: 403"

**Error:** Permission denied

**Solutions:**
1. Check Firestore security rules (see above)
2. Verify API key is correct in `pattern_detection_service_client.dart`
3. Check if Firestore API is enabled in Firebase Console

### Issue 3: "Failed to send alert to Firestore: 400"

**Error:** Bad request

**Solutions:**
1. Check internet connection
2. Verify Firestore document format is correct
3. Check console logs for detailed error message

### Issue 4: Arabic language not supported

**Solution:**
1. Download `ara.traineddata` from: https://github.com/tesseract-ocr/tessdata/blob/main/ara.traineddata
2. Copy to: `C:\Program Files\Tesseract-OCR\tessdata\`
3. Verify: `tesseract --list-langs`

### Issue 5: Slow OCR processing

**Solutions:**

1. **Increase detection interval:**
   ```dart
   interval: const Duration(seconds: 5),
   ```

2. **Lower image quality:**
   ```dart
   final jpegData = img.encodeJpg(image, quality: 60);
   ```

3. **Resize images:**
   ```dart
   final resized = img.copyResize(image, width: 640);
   ```

## Performance Optimization

### 1. Frame Analysis Rate
```dart
interval: const Duration(seconds: 5),  // Slower = less CPU usage
```

### 2. Image Quality
```dart
final jpegData = img.encodeJpg(image, quality: 60);  // Lower quality
```

### 3. Tesseract PSM Mode
```dart
FlutterTesseractOcr.extractText(
  tempFile.path,
  language: 'ara+eng',
  args: {
    "psm": "6",  // Uniform block of text
    "oem": "1",  // LSTM OCR Engine (faster)
  },
);
```

## Dependencies

### Required Packages (already in pubspec.yaml):

```yaml
dependencies:
  flutter_tesseract_ocr: ^0.4.25  # OCR engine
  image: ^4.1.3                    # Image processing
  http: ^1.1.0                     # HTTP requests
  path_provider: ^2.1.1            # Temp file storage
```

### No Firebase SDK Required!

- ❌ No `firebase_core`
- ❌ No `cloud_firestore`
- ✅ Direct REST API access via `http` package

## Summary

### ✅ What Works

- Client-side Tesseract OCR on Windows
- Arabic + English text recognition
- Pattern matching with custom keywords
- Direct Firestore writes via REST API
- Real-time alerts in admin app
- Screenshot capture and storage

### ✅ Advantages

- **No CMake issues** - No Firebase SDK dependency
- **Database-centric** - Same architecture as admin
- **Client-side processing** - Fast, works offline for OCR
- **Simple** - Just HTTP requests to Firestore
- **Scalable** - Each client handles own processing

### 📝 Requirements

- Tesseract OCR installed on Windows with Arabic language data
- Internet connection (for Firestore API calls)
- Firestore security rules configured

---

**Pattern detection is now fully functional with direct Firestore access!** 🎉

**Last Updated:** January 30, 2026
