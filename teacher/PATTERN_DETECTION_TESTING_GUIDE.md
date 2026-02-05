# Pattern Detection - Complete Testing Guide

## Why Phone Numbers Don't Trigger Alerts

**Phone numbers are NOT in the suspicious patterns list!**

The current patterns only detect these keywords:

**Arabic/Urdu:**
- جواب (Answer)
- امتحان (Exam)
- سوال (Question)
- حل (Solution)
- نقل (Copy)

**English:**
- answer
- exam
- test
- solution
- cheat
- copy

## Step-by-Step Testing Process

### Step 1: Verify Tesseract is Working

Before testing the full flow, verify Tesseract OCR is installed:

```powershell
# Open PowerShell
tesseract --version
tesseract --list-langs
```

**Expected output:**
```
tesseract 5.5.0
...
List of available languages:
ara
eng
...
```

**If this fails:**
- Tesseract is not installed or not in PATH
- See `TESSERACT_MANUAL_INSTALL.md` for installation guide

### Step 2: Start server.js

Pattern detection REQUIRES server.js to be running!

```bash
# Open WSL or Git Bash
cd /mnt/d/tarteel/new-apps/webrtc-server
node server.js
```

**Expected output:**
```
Server running on port 3000
✅ Firebase Admin initialized
Socket.IO server initialized
```

**If server.js is NOT running:**
- Teacher app will fail to send alerts
- Check console for "Failed to send alert to server" errors

### Step 3: Start Admin App

```bash
# Open another terminal
cd /mnt/d/tarteel/new-apps/admin
npm start
```

**Expected:** Admin app opens in browser at `http://localhost:3000` or configured port

### Step 4: Start Teacher App

```powershell
# PowerShell
cd D:\tarteel\new-apps\teacher-new\teacher
flutter run -d windows
```

**Wait for app to fully load**

### Step 5: Enable Pattern Detection

1. **Login** to teacher app
2. **Start a video call** with a student
3. **Click the "Monitor" button** in the bottom controls
   - Button should turn ORANGE when active
   - Top bar should show "Detection Active" indicator

**Check console logs:**
```
🔍 Initializing Tesseract OCR...
📡 Server API URL: http://localhost:3000/api
✅ PatternDetectionService (Client-side Windows) initialized
🔍 Pattern detection started on camera
```

**If you don't see these logs:**
- Pattern detection is not enabled
- Click "Monitor" button again

### Step 6: Test with Correct Patterns

Show one of these texts to the camera (large, clear, good lighting):

**Arabic Text to Test:**
```
امتحان
جواب
سوال
```

**English Text to Test:**
```
ANSWER
EXAM
TEST
CHEAT
```

**How to show text:**
1. **Option A:** Write on paper with marker (large, clear text)
2. **Option B:** Open Notepad, type text in large font (72pt+), show to camera
3. **Option C:** Show phone with text on screen (white background, black text)

**IMPORTANT:**
- Text must be LARGE (at least 3-4 cm tall)
- GOOD LIGHTING (bright room, no shadows)
- HIGH CONTRAST (black text on white background)
- Hold STEADY for 3-5 seconds

### Step 7: Check Teacher App Logs

Watch the console carefully:

**Success flow:**
```
📸 Captured frame: 640x480
📝 Running Tesseract OCR on frame...
📝 Detected text: EXAM
🚨 Pattern detected! Matched: [exam]
✅ Alert sent to server and saved to Firestore with ID: abc123xyz
```

**If you see:**
```
📸 Captured frame: 640x480
📝 Running Tesseract OCR on frame...
📝 Detected text: [empty or wrong text]
```
**Problem:** Tesseract can't read the text
**Solution:** Improve text clarity (see tips above)

**If you see:**
```
📝 Detected text: EXAM
```
But NO "Pattern detected!" message:
**Problem:** Text doesn't match patterns (case-sensitive)
**Solution:** The patterns are lowercase, but detection uses `.toLowerCase()` so this should work

**If you see:**
```
🚨 Pattern detected! Matched: [exam]
❌ Failed to send alert to server: Connection refused
```
**Problem:** server.js is not running
**Solution:** Start server.js (Step 2)

### Step 8: Check server.js Logs

If teacher app shows "Alert sent successfully", check server.js console:

**Expected:**
```
🔍 POST /api/safety-alerts (Pattern Detection)
✅ Pattern detection alert saved: xyz123abc
   - Teacher: John Doe (teacher123)
   - Student: Jane Smith (student456)
   - Pattern: EXAM
   - Keywords: exam
   - Severity: low
```

**If you DON'T see this:**
- server.js is not receiving the request
- Check teacher app is sending to correct URL (`http://localhost:3000/api`)

### Step 9: Check Admin App

1. Open admin app in browser
2. Go to **Pattern Alerts** page (or Dashboard)
3. Alert should appear in real-time

**If alert doesn't appear:**
- Check Firestore console: https://console.firebase.google.com/
- Go to Firestore Database → `safety_alerts` collection
- Look for new documents with `alertType: "pattern_detection"`

## Common Issues & Solutions

### Issue 1: "Tesseract not found" in teacher app

**Error in console:**
```
❌ Failed to run Tesseract OCR
```

**Solution:**
```powershell
# Verify Tesseract is in PATH
tesseract --version

# If not found, add to PATH for current session:
$env:Path += ";C:\Program Files\Tesseract-OCR"

# Restart teacher app
```

### Issue 2: No text detected

**Logs show:**
```
📝 Detected text:
```

**Problem:** Tesseract can't read the text

**Solutions:**
1. **Use LARGER text** - at least 72pt font or 3-4cm tall if handwritten
2. **Better lighting** - bright, even lighting, no shadows
3. **Higher contrast** - black text on pure white background
4. **Hold steady** - keep camera/paper still for 3-5 seconds
5. **Test Tesseract directly:**

```powershell
# Create a test image with text "EXAM" (use Paint or screenshot)
# Save as C:\test-image.jpg

# Run Tesseract directly
tesseract C:\test-image.jpg C:\output -l eng
type C:\output.txt
```

If Tesseract can't read it directly, the image quality is too low.

### Issue 3: Text detected but no pattern match

**Logs show:**
```
📝 Detected text: phone number 12345
```
But no "Pattern detected!" message.

**Problem:** Text doesn't contain any suspicious keywords

**Solution:** Test with actual keywords from the list:
- Use "EXAM" or "ANSWER" or "TEST"
- NOT phone numbers, names, or random text

### Issue 4: Pattern detected but alert not sent

**Logs show:**
```
🚨 Pattern detected! Matched: [exam]
❌ Failed to send alert to server: Connection refused
```

**Problem:** server.js is not running or wrong port

**Solution:**
```bash
# Start server.js
cd /mnt/d/tarteel/new-apps/webrtc-server
node server.js

# Verify it's running on port 3000
# Check server logs for "Server running on port 3000"
```

### Issue 5: Alert sent but not in admin app

**Teacher logs:**
```
✅ Alert sent to server and saved to Firestore with ID: abc123
```

**server.js logs:**
```
✅ Pattern detection alert saved: abc123
```

**But admin app shows nothing**

**Solution:**
1. **Check Firestore directly:**
   - Go to: https://console.firebase.google.com/
   - Select project: `tarteel1-b4050`
   - Go to Firestore Database
   - Look for `safety_alerts` collection
   - Check for documents with `alertType: "pattern_detection"`

2. **Check admin app is listening:**
   - Open browser console (F12)
   - Check for errors
   - Verify Firestore listener is active

3. **Refresh admin app** and check again

### Issue 6: Cooldown period

If you tested once successfully, you need to wait 30 seconds before next alert.

**Logs show:**
```
🚨 Pattern detected! Matched: [exam]
[No "Alert sent" message]
```

**Problem:** Cooldown active (prevents spam)

**Solution:** Wait 30 seconds and test again

## Quick Test Checklist

Use this checklist for quick testing:

- [ ] Tesseract installed: `tesseract --version` works
- [ ] Arabic language installed: `tesseract --list-langs` shows `ara`
- [ ] server.js running: Console shows "Server running on port 3000"
- [ ] Admin app running: Browser open at admin URL
- [ ] Teacher app running: App fully loaded
- [ ] Video call started: Connected to student
- [ ] Pattern detection enabled: "Monitor" button is ORANGE
- [ ] Using correct patterns: "EXAM", "ANSWER", "TEST", etc. (NOT phone numbers!)
- [ ] Text is large and clear: At least 72pt font or 3-4cm tall
- [ ] Good lighting: Bright, even, no shadows
- [ ] Waited 30 seconds: Since last alert (if testing multiple times)

## Test Patterns to Use

### Best Patterns for Testing

**English (easiest to test):**
```
EXAM
ANSWER
TEST
CHEAT
```

**Arabic (requires Arabic font):**
```
امتحان
جواب
```

### How to Display for Testing

**Method 1: Paper (Recommended)**
- Write "EXAM" on white paper with black marker
- Make letters at least 3-4cm tall
- Hold 20-30cm from camera
- Keep steady for 5 seconds

**Method 2: Screen**
- Open Notepad or Word
- Type "EXAM" in 96pt font, bold
- White background, black text
- Show screen to camera

**Method 3: Phone**
- Open Notes app
- Type "EXAM" in largest font
- Full brightness, white background
- Show phone screen to camera

## Adding Phone Numbers to Patterns (Optional)

If you want to detect phone numbers, edit the patterns:

**File:** `lib/services/pattern_detection_service_client.dart`

```dart
final List<String> _suspiciousPatterns = [
  // Existing patterns
  'جواب', 'امتحان', 'سوال', 'حل', 'نقل',
  'answer', 'exam', 'test', 'solution', 'cheat', 'copy',

  // Add phone number patterns
  '03', // Pakistani mobile numbers start with 03
  '92', // Pakistan country code
  'phone',
  'number',
  'contact',
];
```

Then rebuild the app:
```powershell
flutter run -d windows
```

## Expected Timeline

When everything works correctly:

```
0s: Show "EXAM" to camera
3s: First detection interval (every 3 seconds)
   📸 Captured frame
   📝 Running OCR
   📝 Detected text: EXAM
   🚨 Pattern detected!
   ✅ Alert sent

Immediately: server.js receives and saves
Immediately: Admin app shows new alert
```

Total time: ~3-5 seconds from showing text to seeing alert in admin.

## Debugging Commands

Run these to check status:

```powershell
# Check Tesseract
tesseract --version
tesseract --list-langs

# Check if server.js is running
# (In WSL/Git Bash)
ps aux | grep node

# Check if admin app is running
# (Open in browser and check)
```

## Summary

**Most Common Mistakes:**

1. ❌ Testing with phone numbers (not in patterns list)
2. ❌ server.js not running (alerts fail to send)
3. ❌ Text too small (Tesseract can't read)
4. ❌ Poor lighting (OCR fails)
5. ❌ Not clicking "Monitor" button (detection not enabled)

**Correct Testing Flow:**

1. ✅ Start server.js
2. ✅ Start admin app
3. ✅ Start teacher app
4. ✅ Start video call
5. ✅ Click "Monitor" button (turns ORANGE)
6. ✅ Show "EXAM" text (large, clear, 72pt+)
7. ✅ Wait 3-5 seconds
8. ✅ Check teacher logs for "Alert sent"
9. ✅ Check server logs for "Alert saved"
10. ✅ Check admin app for new alert

---

**Last Updated:** January 30, 2026
