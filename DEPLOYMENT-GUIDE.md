# Deployment Guide - Saad Nomani Academy

## Overview

This guide covers deploying the complete Saad Nomani Academy system with:
- Signaling Server (Port 5003)
- Admin App
- Student App
- Teacher App
- Parent App

All apps connect to the same Firebase database (saad-nomani-academy).

---

## Architecture

```
VPS (148.113.203.250)
├── Signaling Server (Port 5003)
├── COTURN Server (Port 3478)
└── Firebase (saad-nomani-academy)

Apps (Connecting to VPS)
├── Admin App
├── Student App
├── Teacher App
└── Parent App
```

---

## Signaling Server Deployment

### 1. Upload Files to VPS

```bash
cd /mnt/f/shaikh\ saad\ nomani\ academy/webrtc-server

scp server-m.js user@148.113.203.250:/var/www/webrtc-server/
scp .env user@148.113.203.250:/var/www/webrtc-server/
scp firebase-service-account.json user@148.113.203.250:/var/www/webrtc-server/
scp package.json user@148.113.203.250:/var/www/webrtc-server/
```

### 2. SSH into VPS

```bash
ssh user@148.113.203.250
```

### 3. Install Dependencies

```bash
cd /var/www/webrtc-server
npm install
```

### 4. Open Port 5003

```bash
sudo ufw allow 5003/tcp
sudo ufw reload
sudo ufw status
```

### 5. Start Server with PM2

```bash
# Install PM2 globally (if not installed)
sudo npm install -g pm2

# Start server
pm2 start server-m.js --name "signaling-server"

# Save PM2 configuration
pm2 save

# Enable PM2 startup on boot
pm2 startup
# Follow the command it shows

# Check status
pm2 status
pm2 logs signaling-server
```

### 6. Test Server

```bash
# From VPS
curl http://localhost:5003/health

# From outside
curl http://148.113.203.250:5003/health
```

Expected response:
```json
{
  "status": "healthy",
  "uptime": 12345
}
```

---

## App Configurations

All apps are already configured to use port 5003. No changes needed!

### Admin App

**Config**: `Admin/src/config/environment.js`
```javascript
apiBaseUrl: 'http://148.113.203.250:5003/api'
socketUrl: 'http://148.113.203.250:5003'
```

### Student App

**Config**: `student/lib/config.dart`
```dart
static const String serverUrl = 'http://148.113.203.250:5003';
```

### Teacher App

**Config**: `teacher/lib/config.dart`
```dart
static const String serverUrl = 'http://148.113.203.250:5003';
```

### Parent App

**Config**: `parent-app/lib/config.dart`
```dart
static const String serverUrl = 'http://148.113.203.250:5003';
```

---

## Firebase Configuration

All apps use the same Firebase project: **saad-nomani-academy**

### Firebase Console

URL: https://console.firebase.google.com/project/saad-nomani-academy

### Firebase Features Enabled

- ✅ Authentication (Email/Password)
- ✅ Firestore Database
- ✅ Cloud Storage
- ✅ Cloud Messaging (FCM for push notifications)

### Firestore Security Rules

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

---

## COTURN Server

Already configured and running on VPS.

**Configuration**:
- IP: `148.113.203.250`
- Port: `3478` (UDP and TCP)
- Username: `shahzaib`
- Password: `tarteel`

No changes needed.

---

## Building Apps

### Admin App (Electron)

```bash
cd "/mnt/f/shaikh saad nomani academy/Admin"
npm install
npm run build

# Output in: Admin/dist/
```

### Student App (Flutter)

```bash
cd "/mnt/f/shaikh saad nomani academy/student"

# Android
flutter build apk --release

# Windows
flutter build windows --release

# macOS
flutter build macos --release
```

### Teacher App (Flutter)

```bash
cd "/mnt/f/shaikh saad nomani academy/teacher"

# Android
flutter build apk --release

# Windows
flutter build windows --release

# macOS
flutter build macos --release
```

### Parent App (Flutter)

```bash
cd "/mnt/f/shaikh saad nomani academy/parent-app"

# Android
flutter build apk --release
```

---

## Testing Checklist

After deployment, test these:

### Server Tests

- [ ] Server starts successfully
- [ ] Health endpoint responds: `curl http://148.113.203.250:5003/health`
- [ ] Firebase connection works (check logs)
- [ ] COTURN is accessible

### App Tests

- [ ] Admin app connects to server
- [ ] Admin can create users (student/teacher/parent)
- [ ] Student app can login
- [ ] Teacher app can login
- [ ] Parent app can login
- [ ] Video calls work between users
- [ ] Push notifications work
- [ ] Screen sharing works
- [ ] Call recording works

---

## Monitoring

### Server Logs

```bash
# View logs
pm2 logs signaling-server

# View last 100 lines
pm2 logs signaling-server --lines 100

# Monitor in real-time
pm2 logs signaling-server --raw
```

### Server Status

```bash
# Check status
pm2 status

# Restart if needed
pm2 restart signaling-server

# Stop server
pm2 stop signaling-server

# Start server
pm2 start signaling-server
```

### Server Stats

```bash
# CPU and memory usage
pm2 monit

# Detailed info
pm2 show signaling-server
```

---

## Troubleshooting

### Server won't start

**Check logs**:
```bash
pm2 logs signaling-server --err
```

**Common issues**:
1. Port 5003 already in use → Kill process: `lsof -i :5003` then `kill -9 <PID>`
2. Firebase credentials missing → Verify `firebase-service-account.json` exists
3. Permission denied → Check file permissions: `ls -la`

### Apps can't connect

**Check connectivity**:
```bash
# From VPS
curl http://localhost:5003/health

# From outside
curl http://148.113.203.250:5003/health
```

**Common issues**:
1. Firewall blocking port → `sudo ufw allow 5003/tcp`
2. Server not running → `pm2 status`
3. Wrong URL in app config → Verify URL is `http://148.113.203.250:5003`

### Login fails

**Check**:
1. Firebase API key in `.env`
2. Firebase Authentication enabled in console
3. User exists in Firestore `users` collection

**Test login manually**:
```bash
curl -X POST http://148.113.203.250:5003/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}'
```

### Video calls fail

**Check**:
1. COTURN server is running
2. Ports 3478 (UDP/TCP) are open
3. WebRTC connection logs in browser console
4. Network connectivity between peers

---

## Security

### Firewall Rules

```bash
# Allow SSH
sudo ufw allow 22/tcp

# Allow HTTP (if using web interface)
sudo ufw allow 80/tcp

# Allow HTTPS (if using SSL)
sudo ufw allow 443/tcp

# Allow Signaling Server
sudo ufw allow 5003/tcp

# Allow COTURN
sudo ufw allow 3478/tcp
sudo ufw allow 3478/udp

# Enable firewall
sudo ufw enable
```

### SSL/TLS (Optional but Recommended)

For production, use HTTPS instead of HTTP:

1. Get SSL certificate (Let's Encrypt, Cloudflare, etc.)
2. Update server to use HTTPS
3. Update app configs to use `https://` instead of `http://`

### Firebase Security

1. Rotate service account keys regularly
2. Use Firebase Security Rules to restrict access
3. Monitor Firebase usage and quota
4. Enable Firebase App Check for production

---

## Backup

### Important Files to Backup

1. `webrtc-server/server-m.js`
2. `webrtc-server/.env`
3. `webrtc-server/firebase-service-account.json`
4. App source code
5. Firebase Firestore data (export from console)

### Backup Command

```bash
# Backup server files
scp user@148.113.203.250:/var/www/webrtc-server/* ./backup/

# Backup Firebase (from console)
# Firebase Console > Firestore > Import/Export
```

---

## Updating

### Update Signaling Server

```bash
# On VPS
pm2 stop signaling-server

# Upload new server-m.js
scp server-m.js user@148.113.203.250:/var/www/webrtc-server/

# Restart
pm2 start signaling-server
pm2 save
```

### Update Apps

Rebuild and redistribute app packages to users.

---

## Support

### Useful Commands

```bash
# Server restart
pm2 restart signaling-server

# View logs
pm2 logs signaling-server

# Check process
pm2 list

# Delete process
pm2 delete signaling-server

# Save configuration
pm2 save

# Startup on boot
pm2 startup
```

### Resources

- Firebase Console: https://console.firebase.google.com/
- PM2 Documentation: https://pm2.keymetrics.io/docs/
- WebRTC Documentation: https://webrtc.org/

---

**Last Updated**: February 2, 2025
