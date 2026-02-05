# Admin App - Pattern Detection Alerts Guide

## Where to Find Alerts

### 📍 Location 1: Dashboard (Main Page)
**Path:** Admin App → Dashboard (Home Screen)

Pattern detection alerts are displayed in a **full-width card at the top of Dashboard**:

```
Dashboard
├── Stats Cards (Total Users, Active Users, etc.)
├── 🚨 Pattern Detection Alerts  ← LOOK HERE!
├── Recent Activity
└── AI Alerts
```

### 📍 Location 2: Pattern Alerts Page (Dedicated Tab)
**Path:** Admin App → Pattern Alerts (Sidebar Menu)

Pattern alerts have their own **dedicated page** in the sidebar menu:

```
Admin App Sidebar
├── Dashboard
├── User Management
├── Employee Management
├── Family Management
├── Messages
├── Real-Time Monitoring
├── 🚨 Pattern Alerts  ← DEDICATED TAB!
├── Video Recordings
├── Alert Reports
└── Settings
```

**Features:**
- Shows up to 50 alerts (vs 10 on dashboard)
- Full-page view with more space
- Real-time updates
- Unread count badge on sidebar menu
- Same functionality as dashboard widget

### Features:
- ✅ Real-time updates (Firestore listener)
- ✅ Unread count badge
- ✅ Color-coded severity (Red = High, Orange = Medium, Blue = Low)
- ✅ Screenshot preview in detail view
- ✅ Mark as reviewed/dismissed
- ✅ Notification sound for high severity alerts
- ✅ Browser notifications (if permitted)

---

## Alert Display Details

### Alert Card Shows:
1. **Teacher Name** - Which teacher triggered the alert
2. **Severity Badge** - HIGH / MEDIUM / LOW
3. **NEW Badge** - If not yet reviewed
4. **Keywords** - Matched patterns (e.g., "exam, answer")
5. **Source Icon** - 📺 Screen Share or 📹 Camera
6. **Timestamp** - How long ago it occurred

### Click on Alert to See:
- ✅ Teacher full details
- ✅ Student full details (if in call)
- ✅ Complete detected pattern text
- ✅ All matched keywords
- ✅ Confidence score (%)
- ✅ **Full Screenshot** - Exactly what the teacher showed or captured

---

## How Alerts Work

### Step-by-Step Flow:

```
1. Teacher App (Video Call)
   ↓
   Teacher enables "Monitor" button
   ↓
2. Pattern Detected
   ↓
   System detects suspicious text pattern
   ↓
3. Firestore Save
   ↓
   Automatically saves to safety_alerts collection
   ↓
4. Admin App (Real-time Listener) ← AUTOMATIC!
   ↓
   Immediately receives new alert
   ↓
5. Dashboard Update
   ↓
   Alert shows in list
   ↓
6. Notifications
   ↓
   - Sound plays (for high severity)
   - Browser notification (if permitted)
   - Unread count badge updates
```

**No manual action needed!**
Admin app is already listening to Firestore in real-time.

---

## Alert Severity Levels

### 🔴 HIGH (Red)
- **3+ keywords** matched
- **OR confidence ≥ 90%**
- **Example:** Multiple suspicious keywords detected
- **Action:** Plays notification sound + Browser alert

### 🟠 MEDIUM (Orange)
- **2 keywords** matched
- **OR confidence ≥ 70%**
- **Example:** Two suspicious keywords detected
- **Action:** Shows in list

### 🔵 LOW (Blue)
- **1 keyword** matched
- **OR confidence < 70%**
- **Example:** Single keyword detected
- **Action:** Shows in list

---

## Alert Actions

### From Alert List:
1. **Click Eye Icon (👁️)** - View full details with screenshot
2. **Alert shows "NEW" badge** - Unreviewed alert

### From Detail Dialog:
1. **Mark as Reviewed** - Alert marked as checked
2. **Dismiss** - Alert dismissed (hidden from new list)

Both actions update Firestore automatically.

---

## Testing Alerts

### Quick Test:
1. **Open Admin App** - Login and go to Dashboard
2. **Open Teacher App** - Start video call
3. **Enable Monitor** - Click "Monitor" button
4. **Show Pattern** - Display or capture suspicious text
5. **Wait 3-5 seconds** - Pattern will be detected
6. **Check Admin** - Alert should appear in Dashboard!

### Expected Result:
- ✅ Alert appears in Dashboard list
- ✅ Notification sound plays (if high severity)
- ✅ Browser notification (if permitted)
- ✅ Screenshot visible in detail view

---

## Firestore Collection

Alerts save in: `safety_alerts` collection

### Document Structure:
```javascript
{
  // Teacher Info
  teacherId: "abc123",
  teacherName: "Ahmed Khan",

  // Student Info
  studentId: "xyz789",
  studentName: "Ali Ahmed",

  // Detection
  detectedPattern: "Detected text pattern",
  matchedKeywords: ["keyword1", "keyword2"],
  confidenceScore: 0.8,
  source: "screenShare", // or "camera"

  // Screenshot (base64)
  screenshot: "data:image/jpeg;base64,...",

  // Status
  status: "new", // new, reviewed, dismissed
  reviewed: false,
  severity: "high", // high, medium, low

  // Timestamps
  timestamp: "2026-01-30T...",
  createdAt: Firestore Timestamp,
  reviewedAt: null
}
```

---

## Code Implementation

### Component Location:
```
/mnt/d/tarteel/new-apps/admin/src/components/PatternDetectionAlerts.jsx
```

### Integration:
```jsx
// Dashboard.jsx
import PatternDetectionAlerts from '../components/PatternDetectionAlerts';

// In render
<Grid item xs={12}>
  <PatternDetectionAlerts maxAlerts={10} />
</Grid>
```

### Real-time Listener:
```javascript
// Automatically listens to Firestore
const alertsQuery = query(
  collection(db, 'safety_alerts'),
  where('alertType', '==', 'pattern_detection'),
  orderBy('createdAt', 'desc'),
  limit(10)
);

onSnapshot(alertsQuery, (snapshot) => {
  // Auto-updates when new alert added
  snapshot.docChanges().forEach(change => {
    if (change.type === 'added') {
      playNotificationSound();
      showBrowserNotification();
    }
  });
});
```

---

## Notifications Setup

### Browser Notifications:
Admin app automatically requests permission on first load.

**To Enable:**
1. Click "Allow" when browser asks
2. Or go to browser settings → Notifications → Allow for admin app

### Sound Notifications:
- Automatically plays for HIGH severity alerts
- Sound file: `/notification-sound.mp3` (optional)
- Works even if browser is minimized

---

## Customization

### Change Max Alerts Shown:
```jsx
<PatternDetectionAlerts maxAlerts={20} />  // Default: 10
```

### Filter by Severity:
```javascript
// In component, modify query
where('severity', '==', 'high')  // Only high severity
```

### Auto-refresh Interval:
Real-time listener automatically updates - no manual refresh needed!

---

## Troubleshooting

### Issue 1: Alerts Not Showing
**Check:**
1. ✅ Admin app running?
2. ✅ Logged in as admin?
3. ✅ Firestore connection active? (check console)
4. ✅ Teacher app sent alert? (check Firestore console)

**Solution:**
```javascript
// Check browser console for errors
// Should see: "Real-time listener active"
```

### Issue 2: No Notification Sound
**Check:**
1. ✅ Browser sound enabled?
2. ✅ Volume not muted?
3. ✅ Sound file exists? (`/notification-sound.mp3`)

**Solution:**
```javascript
// Test sound manually in console
new Audio('/notification-sound.mp3').play()
```

### Issue 3: Screenshot Not Loading
**Check:**
1. ✅ Screenshot data in Firestore?
2. ✅ Base64 format correct?

**Solution:**
Screenshots are base64 encoded - very large alerts may take time to load.

---

## Navigation

### From Dashboard:
1. Open admin app
2. Login with admin credentials
3. Dashboard is already selected
4. Scroll down to "🚨 Pattern Detection Alerts" section
5. Latest 10 alerts will be displayed

### From Pattern Alerts Page:
1. Open admin app
2. Login with admin credentials
3. Click "Pattern Alerts" in left sidebar
4. Full page view will show up to 50 alerts
5. Sidebar menu item will show unread badge

---

## Summary

### ✅ Alert Locations:
**Option 1:** Admin App → Dashboard → Top Section (10 alerts)
**Option 2:** Admin App → Pattern Alerts Tab (50 alerts)

### ✅ Features:
- Real-time updates (automatic)
- Full screenshot preview
- Mark as reviewed
- Notification sound
- Browser notifications
- Color-coded severity

### ✅ No Setup Required:
- Firestore listener already active
- Auto-refresh on every new alert
- Works immediately

### ✅ Testing:
1. Enable "Monitor" in teacher app
2. Show or capture suspicious text
3. Check admin Dashboard or Pattern Alerts page
4. Alert will appear in real-time

---

**That's it!** Pattern detection alerts are fully working in the admin app.

**Last Updated:** January 30, 2026
