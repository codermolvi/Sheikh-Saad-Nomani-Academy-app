# Pattern Detection - Client-Side Implementation for Windows

## Overview

Pattern detection now works **100% client-side** on Windows desktop using:
- ✅ **Tesseract OCR** - Local text recognition (Arabic + English)
- ✅ **HTTP API** - Sends alerts to admin backend
- ✅ **No Firebase dependency** - No CMake issues!

## How It Works

```
Teacher App (Windows Desktop)
    ↓
Captures video frame every 3 seconds
    ↓
Converts RGBA → JPEG (local processing)
    ↓
Tesseract OCR - Detects Arabic/English text (local)
    ↓
Pattern matching (جواب, امتحان, answer, exam, etc.)
    ↓
If match found → Send alert via HTTP
    ↓
Admin Backend → Saves to Firestore
    ↓
Admin App shows alert in real-time!
```

## Installation Steps

### 1. Install Tesseract OCR

Tesseract must be installed on Windows. See `TESSERACT_MANUAL_INSTALL.md` for detailed instructions.

**Quick steps:**
1. Download installer from: https://github.com/UB-Mannheim/tesseract/wiki
2. Run installer and select **Arabic language** during setup
3. Check "Add Tesseract to PATH"
4. Restart PowerShell

**Verify installation:**
```powershell
tesseract --version
tesseract --list-langs  # Should show 'ara' and 'eng'
```

### 2. Install Flutter Packages

```powershell
cd D:\tarteel\new-apps\teacher-new\teacher
flutter clean
flutter pub get
```

### 3. Build and Run

```powershell
flutter run -d windows
```

## Configuration

### Admin API URL

By default, the service connects to `http://localhost:3001/api`

To change the API URL, update the configuration in `app_config_service.dart` or set it programmatically:

```dart
final patternDetection = context.read<PatternDetectionServiceClient>();
patternDetection.setApiUrl('http://your-server:3001/api');
```

### Suspicious Patterns

Located in `pattern_detection_service_client.dart`:

```dart
final List<String> _suspiciousPatterns = [
  // Arabic/Urdu
  'جواب',  // Answer
  'امتحان', // Exam
  'سوال',  // Question
  'حل',    // Solution
  'نقل',   // Copy

  // English
  'answer',
  'exam',
  'test',
  'solution',
  'cheat',
  'copy',
];
```

### Detection Interval

Change how often frames are analyzed (default: 3 seconds):

```dart
await _patternDetection.startDetection(
  _localRenderer!,
  source: DetectionSource.camera,
  interval: const Duration(seconds: 5),  // Analyze every 5 seconds
);
```

### Alert Cooldown

Prevent spam alerts (default: 30 seconds between alerts):

```dart
static const Duration _alertCooldown = Duration(seconds: 30);
```

## Testing Pattern Detection

### 1. Start the Admin Backend

Make sure the admin backend is running:
```bash
cd /path/to/admin-backend
npm start
```

The backend should be listening on `http://localhost:3001`

### 2. Start Teacher App

```powershell
cd D:\tarteel\new-apps\teacher-new\teacher
flutter run -d windows
```

### 3. Test Detection

1. Login with teacher credentials
2. Start a video call
3. Click "Monitor" button to enable pattern detection
4. Show Arabic or English text to camera:
   - Hold paper with: **"امتحان کا جواب"**
   - Or type on screen: **"exam answer"**
5. Wait 3-5 seconds for OCR processing

### 4. Check Logs

Watch for these console messages:
```
📸 Captured frame: 640x480
📝 Running Tesseract OCR on frame...
📝 Detected text: امتحان کا جواب
🚨 Pattern detected! Matched: [امتحان, جواب]
✅ Alert sent to admin API successfully
```

### 5. Verify in Admin App

- Open admin app at `http://localhost:3000`
- Go to Dashboard or Pattern Alerts page
- Alert should appear in real-time!

## Troubleshooting

### Issue 1: "Tesseract not found"

**Solution:**
```powershell
# Check installation
tesseract --version

# If not found, add to PATH temporarily:
$env:Path += ";C:\Program Files\Tesseract-OCR"

# Verify again
tesseract --version
```

### Issue 2: "Failed to send alert: Connection refused"

**Error:** Admin API not reachable

**Solution:**
1. Make sure admin backend is running on port 3001
2. Check firewall settings
3. Verify API URL in logs: `📡 Admin API URL: http://localhost:3001/api`

### Issue 3: Arabic language not supported

**Error:** `Tesseract doesn't contain any data for lang=ara`

**Solution:**
1. Download Arabic traineddata: https://github.com/tesseract-ocr/tessdata/blob/main/ara.traineddata
2. Copy to: `C:\Program Files\Tesseract-OCR\tessdata\`
3. Verify: `tesseract --list-langs`

### Issue 4: Slow OCR processing

**Symptoms:** UI freezes, frames take too long

**Solutions:**
1. Increase detection interval:
   ```dart
   interval: const Duration(seconds: 5),
   ```

2. Lower image quality in `pattern_detection_service_client.dart`:
   ```dart
   final jpegData = img.encodeJpg(image, quality: 60);
   ```

3. Resize images before OCR:
   ```dart
   final resized = img.copyResize(image, width: 640);
   ```

### Issue 5: No patterns detected

**Symptoms:** OCR runs but no matches

**Solutions:**
1. **Improve text clarity:**
   - Use larger, bold text
   - Good lighting
   - High contrast (black on white)

2. **Check OCR output in logs:**
   ```
   📝 Detected text: [check what OCR actually sees]
   ```

3. **Test Tesseract directly:**
   ```powershell
   tesseract test-image.jpg output -l ara+eng
   type output.txt
   ```

## Performance Optimization

### 1. Adjust Frame Rate
```dart
interval: const Duration(seconds: 5),  // Slower = less CPU usage
```

### 2. Lower Image Quality
```dart
final jpegData = img.encodeJpg(image, quality: 60);  // 85 → 60
```

### 3. Use Optimized PSM Mode
```dart
FlutterTesseractOcr.extractText(
  tempFile.path,
  language: 'ara+eng',
  args: {
    "psm": "6",  // Assume uniform block of text
    "oem": "1",  // LSTM OCR Engine (faster)
  },
);
```

## Admin Backend API

The admin backend needs this endpoint to receive alerts:

**POST** `/api/safety-alerts`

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
  "screenshot": "base64_encoded_image_data",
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
  "alertId": "alert_abc123"
}
```

## Summary

### ✅ Advantages of This Approach

- **No Firebase dependency** - Avoids CMake compatibility issues
- **Client-side OCR** - Fast local processing, works offline
- **Simple HTTP API** - Easy to implement and debug
- **Existing infrastructure** - Uses admin backend already in place
- **Real-time alerts** - Admin app gets instant notifications

### ✅ What Works

- Tesseract OCR on Windows desktop
- Arabic + English text recognition
- Pattern matching
- Screenshot capture
- HTTP alert delivery
- Real-time admin notifications

### 📝 Requirements

- Tesseract OCR installed on Windows with Arabic language data
- Admin backend running on port 3001
- Internet connection (for API calls)

---

**Pattern detection is now fully functional on Windows desktop!** 🎉

**Last Updated:** January 30, 2026
