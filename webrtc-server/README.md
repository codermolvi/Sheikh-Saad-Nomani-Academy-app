# WebRTC Signaling Server

Signaling server for Saad Nomani Academy video calling system.

## Configuration

- **Port**: 5003
- **URL**: `http://148.113.203.250:5003`
- **Firebase Project**: saad-nomani-academy
- **COTURN Server**: `turn:148.113.203.250:3478`

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

File: `.env`

```env
PORT=5003
SOCKET_URL=http://148.113.203.250:5003
TURN_URLS=turn:148.113.203.250:3478,turn:148.113.203.250:3478?transport=tcp
TURN_USERNAME=shahzaib
TURN_CREDENTIAL=tarteel
FIREBASE_API_KEY=AIzaSyA6WeuzikZuLKvDNjFAFQmwyNhTO8Gg5IQ
```

Firebase Admin SDK credentials are loaded from `firebase-service-account.json`.

### 3. Run Server

**Development**:
```bash
node server-m.js
```

**Production (with PM2)**:
```bash
pm2 start server-m.js --name "signaling-server"
pm2 save
pm2 startup
```

## Health Check

```bash
curl http://148.113.203.250:5003/health
```

Expected response:
```json
{
  "status": "healthy",
  "uptime": 12345
}
```

## VPS Deployment

### 1. Upload Files

```bash
scp server-m.js user@148.113.203.250:/path/to/webrtc-server/
scp .env user@148.113.203.250:/path/to/webrtc-server/
scp firebase-service-account.json user@148.113.203.250:/path/to/webrtc-server/
```

### 2. Open Port

```bash
sudo ufw allow 5003/tcp
sudo ufw reload
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Start Server

```bash
pm2 start server-m.js --name "signaling-server"
pm2 save
```

## Monitoring

```bash
# View logs
pm2 logs signaling-server

# Check status
pm2 status

# Restart
pm2 restart signaling-server
```

## Features

- WebRTC signaling (SDP exchange, ICE candidates)
- Real-time video call management
- Admin monitoring dashboard
- Push notifications (FCM)
- Live transcription (Google Speech-to-Text)
- Call recording support
- Pattern detection alerts
- Automatic stale call cleanup

## Endpoints

### Health

- `GET /` - Server info and stats
- `GET /health` - Health check

### Authentication

- `POST /api/auth/login` - User login
- `POST /api/auth/updateOnlineStatus` - Update user online status

### User Management

- `GET /api/user/:userId` - Get user by ID
- `POST /api/admin/user-status` - Update user active status
- `POST /api/admin/link-student-parents` - Link student with parents

### Configuration

- `GET /api/config` - Get TURN server configuration

### Admin

- `GET /admin/stats` - Get server statistics

## Socket.IO Events

### Client Events

- `user-connected` - User connects to server
- `user-disconnected` - User disconnects
- `offer` - Send WebRTC offer
- `answer` - Send WebRTC answer
- `ice-candidate` - Send ICE candidate
- `call-initiated` - Initiate call
- `accept-call` - Accept incoming call
- `reject-call` - Reject incoming call
- `end-call` - End active call

### Server Events

- `incoming-call` - Receive incoming call
- `call-accepted` - Call was accepted
- `call-rejected` - Call was rejected
- `call-ended` - Call ended
- `offer` - Receive WebRTC offer
- `answer` - Receive WebRTC answer
- `ice-candidate` - Receive ICE candidate
- `active-video-calls` - Active calls list (admin only)
- `account-status-changed` - User account status changed

## Troubleshooting

### Server won't start

**Problem**: Port already in use

**Solution**:
```bash
# Find process using port 5003
lsof -i :5003

# Kill process
kill -9 <PID>
```

### Firebase errors

**Problem**: "Firebase not configured"

**Solution**: Ensure `firebase-service-account.json` exists and `.env` has `FIREBASE_API_KEY`.

### Login fails

**Problem**: "Invalid credentials"

**Solution**: Verify Firebase API key in `.env` and check Firebase Authentication is enabled.

### Cannot connect from apps

**Problem**: Connection refused

**Solution**:
1. Check server is running: `pm2 status`
2. Verify port 5003 is open: `sudo ufw status`
3. Test connectivity: `curl http://148.113.203.250:5003/health`

## Support

For issues, check:
1. Server logs: `pm2 logs signaling-server`
2. Firebase Console for quota/limits
3. Network connectivity to VPS

---

**Last Updated**: February 2, 2025
