const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const dotenv = require('dotenv');
const speech = require('@google-cloud/speech');

// Load environment variables from .env file
dotenv.config();

const CONFIG_FALLBACK_VERSION = new Date().toISOString();

let admin = null;
let messaging = null;
let firestore = null;

try {
  admin = require('firebase-admin');

  if (!admin.apps.length) {
    const serviceAccount = resolveFirebaseCredential();

    if (serviceAccount) {
      admin.initializeApp({
        credential: serviceAccount
      });
      console.log('✅ Firebase Admin initialized for push notifications');
    } else {
      console.warn('⚠️ Firebase Admin credentials not provided. Push notifications disabled.');
    }
  }

  if (admin.apps.length) {
    messaging = admin.messaging();
    firestore = admin.firestore();
    console.log('✅ Firestore initialized for parent lookups');
  }
} catch (error) {
  console.warn('⚠️ firebase-admin not available. Push notifications and parent lookups disabled.', error?.message || error);
  admin = null;
  messaging = null;
  firestore = null;
}

function resolveFirebaseCredential() {
  if (!admin) {
    return null;
  }

  try {
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      return admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON));
    }

    if (
      process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_CLIENT_EMAIL &&
      process.env.FIREBASE_PRIVATE_KEY
    ) {
      return admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
      });
    }

    if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      return admin.credential.applicationDefault();
    }

    // Try to load firebase-service-account.json from current directory
    const fs = require('fs');
    const path = require('path');
    const serviceAccountPath = path.join(__dirname, 'firebase-service-account.json');

    if (fs.existsSync(serviceAccountPath)) {
      console.log('🔑 Loading Firebase credentials from firebase-service-account.json');
      const serviceAccount = require(serviceAccountPath);
      return admin.credential.cert(serviceAccount);
    }
  } catch (error) {
    console.warn('⚠️ Failed to parse Firebase credentials:', error?.message || error);
  }

  return null;
}

// ============================================
// Google Cloud Speech-to-Text Setup
// ============================================
let sttClient = null;

try {
  if (process.env.GOOGLE_STT_CREDENTIALS_JSON) {
    const credentials = JSON.parse(process.env.GOOGLE_STT_CREDENTIALS_JSON);
    sttClient = new speech.SpeechClient({
      credentials: credentials,
      projectId: credentials.project_id
    });
    console.log('✅ Google Cloud STT client initialized');
  } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    sttClient = new speech.SpeechClient();
    console.log('✅ Google Cloud STT client initialized (using GOOGLE_APPLICATION_CREDENTIALS)');
  } else {
    console.warn('⚠️ Google Cloud STT credentials not provided. Live transcription disabled.');
  }
} catch (error) {
  console.warn('⚠️ Failed to initialize Google Cloud STT:', error?.message || error);
  sttClient = null;
}

const app = express();
const server = http.createServer(app);

// Configure Socket.IO with CORS
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
    credentials: true
  },
  // Keep connections alive during video calls with audio capture/transcription
  // Teacher app processes audio chunks every 5s which can delay ping responses
  pingTimeout: 60000,      // 60 seconds - tolerate busy clients (default is 5s)
  pingInterval: 25000,     // 25 seconds - check connection regularly (default)
  // Total time before disconnect: ~85 seconds (25s + 60s)
  // Grace period mechanism below handles reconnections if disconnect occurs
});

// Configure CORS for Express
app.use(cors({ origin: "*", credentials: true }));
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

// Port from environment or default
const PORT = process.env.PORT || 5005;

// Active calls registry for admin monitoring
const activeCalls = new Map();
const connectedUsers = new Map();
const pendingOffers = new Map(); // userId -> Map(callId -> offer)
const pushTokens = new Map(); // userId -> Map(token -> metadata)
const disconnectedCallTimers = new Map(); // callId -> timeout handle

function emitActiveCallsSnapshot() {
  const snapshot = Array.from(activeCalls.values());
  connectedUsers.forEach((user, socketId) => {
    if (user.role === 'admin') {
      io.to(socketId).emit('active-video-calls', snapshot);
    }
  });
}

function emitAccountStatusChange(userId, isActive) {
  connectedUsers.forEach((user, socketId) => {
    if (user.userId === userId) {
      io.to(socketId).emit('account-status-changed', {
        userId,
        isActive,
        timestamp: new Date().toISOString()
      });
    }
  });
}

const MAX_PENDING_OFFER_AGE = 60 * 1000; // 60 seconds
const MAX_PENDING_CALL_AGE = 90 * 1000; // 90 seconds - calls that never connect
const MAX_CONNECTED_CALL_AGE = 2 * 60 * 60 * 1000; // 2 hours - max call duration
const RECONNECTION_GRACE_PERIOD = 60 * 1000; // 60 seconds - grace period for socket reconnection during calls

console.log('🚀 Video Calling Signaling Server Starting...');

// Health check endpoint
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    server: 'video-calling-signaling-server',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    stats: {
      activeCalls: activeCalls.size,
      connectedUsers: connectedUsers.size
    }
  });
});

// Health endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', uptime: process.uptime() });
});

// ============================================
// Parent App REST API Endpoints
// ============================================

// Login endpoint
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;

  if (!admin || !firestore) {
    return res.status(503).json({ error: 'Firebase not configured' });
  }

  try {
    // Verify password with Firebase Authentication
    let userRecord;
    try {
      userRecord = await admin.auth().getUserByEmail(email);
    } catch (authError) {
      console.error('User not found in Firebase Auth:', authError.message);
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Verify password using Firebase REST API
    const FIREBASE_API_KEY = process.env.FIREBASE_API_KEY || process.env.REACT_APP_FIREBASE_API_KEY;
    if (!FIREBASE_API_KEY) {
      console.error('❌ FIREBASE_API_KEY not configured in environment');
      return res.status(503).json({ error: 'Server configuration error' });
    }

    const verifyPasswordResponse = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email,
          password: password,
          returnSecureToken: true
        })
      }
    );

    if (!verifyPasswordResponse.ok) {
      console.error('Password verification failed');
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Get user data from Firestore
    const usersRef = firestore.collection('users');
    const snapshot = await usersRef.where('email', '==', email).limit(1).get();

    if (snapshot.empty) {
      // User exists in Auth but not in Firestore - this shouldn't happen
      console.error('User exists in Auth but not in Firestore');
      return res.status(401).json({ error: 'User data not found' });
    }

    const userDoc = snapshot.docs[0];
    const userData = userDoc.data();

    const isActive = userData.isActive !== false;

    if (!isActive) {
      return res.status(403).json({ error: 'Account disabled' });
    }

    console.log(`✅ Login successful for ${email} (${userData.role})`);

    res.json({
      uid: userDoc.id,
      email: userData.email,
      name: userData.name,
      role: userData.role,
      children: userData.children || [],
      isActive
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Update user online status
app.post('/api/auth/updateOnlineStatus', async (req, res) => {
  const { userId, isOnline } = req.body;

  console.log(`🔄 POST /api/auth/updateOnlineStatus - userId: ${userId}, isOnline: ${isOnline}`);

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  if (!userId) {
    return res.status(400).json({ error: 'userId is required' });
  }

  if (typeof isOnline !== 'boolean') {
    return res.status(400).json({ error: 'isOnline must be a boolean' });
  }

  try {
    // Check if admin is available
    if (!admin) {
      console.error('❌ Firebase admin not initialized');
      return res.status(503).json({ error: 'Firebase admin not configured' });
    }

    // First check if user exists
    const userRef = firestore.collection('users').doc(userId);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      console.error(`❌ User ${userId} not found`);
      return res.status(404).json({ error: 'User not found' });
    }

    // Update online status
    await userRef.update({
      isOnline: isOnline,
      lastSeen: admin.firestore.FieldValue.serverTimestamp()
    });

    console.log(`✅ Updated online status for ${userId}: ${isOnline}`);

    // If this is a parent, update all their children's parentOnlineIds
    const userData = userDoc.data();
    if (userData.role === 'parent' && userData.children && Array.isArray(userData.children)) {
      console.log(`👨‍👩‍👧 Updating ${userData.children.length} children with parent online status`);

      for (const child of userData.children) {
        if (child.childId) {
          try {
            const childRef = firestore.collection('users').doc(child.childId);
            const childDoc = await childRef.get();

            if (childDoc.exists) {
              const childData = childDoc.data();
              let parentOnlineIds = childData.parentOnlineIds || [];

              if (isOnline) {
                // Add parent to online list if not already there
                if (!parentOnlineIds.includes(userId)) {
                  parentOnlineIds.push(userId);
                }
              } else {
                // Remove parent from online list
                parentOnlineIds = parentOnlineIds.filter(id => id !== userId);
              }

              await childRef.update({
                parentOnlineIds: parentOnlineIds,
                lastParentStatusUpdate: admin.firestore.FieldValue.serverTimestamp()
              });

              console.log(`  ✅ Updated child ${child.childId}: parentOnlineIds=${JSON.stringify(parentOnlineIds)}`);
            }
          } catch (error) {
            console.error(`  ⚠️ Failed to update child ${child.childId}:`, error.message);
            // Continue with other children even if one fails
          }
        }
      }
    }

    res.json({ success: true });
  } catch (error) {
    console.error('❌ Update online status error:', error);
    console.error('❌ Error details:', error.message);
    console.error('❌ Error stack:', error.stack);
    res.status(500).json({ error: 'Failed to update online status', details: error.message });
  }
});

// Get parent data
app.get('/api/parent/:parentId', async (req, res) => {
  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const parentDoc = await firestore.collection('users').doc(req.params.parentId).get();

    if (!parentDoc.exists) {
      return res.status(404).json({ error: 'Parent not found' });
    }

    res.json(parentDoc.data());
  } catch (error) {
    console.error('Get parent error:', error);
    res.status(500).json({ error: 'Failed to get parent data' });
  }
});

// Get children for parent
app.get('/api/parent/:parentId/children', async (req, res) => {
  console.log(`📋 GET /api/parent/${req.params.parentId}/children`);

  if (!firestore) {
    console.error('❌ Firestore not configured');
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const parentDoc = await firestore.collection('users').doc(req.params.parentId).get();

    if (!parentDoc.exists) {
      return res.status(404).json({ error: 'Parent not found' });
    }

    const parentData = parentDoc.data();
    const children = [];

    // Get children from parent.children array
    if (parentData.children && Array.isArray(parentData.children)) {
      for (const child of parentData.children) {
        if (child.childId) {
          const childDoc = await firestore.collection('users').doc(child.childId).get();
          if (childDoc.exists) {
            children.push({
              id: childDoc.id,
              ...childDoc.data()
            });
          }
        }
      }
    }

    // Also check reverse lookup (students with this parent in parentIds)
    const studentsRef = firestore.collection('users');
    const snapshot = await studentsRef
      .where('parentIds', 'array-contains', req.params.parentId)
      .get();

    snapshot.forEach(doc => {
      // Avoid duplicates
      if (!children.find(c => c.id === doc.id)) {
        children.push({
          id: doc.id,
          ...doc.data()
        });
      }
    });

    // Enrich each child with alert and message counts
    const enrichedChildren = await Promise.all(children.map(async (child) => {
      // Count active alerts for this child (from safety_alerts collection)
      let activeAlertCount = 0;
      try {
        const alertsSnapshot = await firestore.collection('safety_alerts')
          .where('studentId', '==', child.id)
          .get();
        activeAlertCount = alertsSnapshot.size;
      } catch (error) {
        console.error(`Error counting alerts for child ${child.id}:`, error.message);
        // Continue with 0 count on error
      }

      // Count unread messages for this child
      let unreadMessageCount = 0;
      try {
        const messagesSnapshot = await firestore.collection('messages')
          .where('recipientId', '==', child.id)
          .where('read', '==', false)
          .get();
        unreadMessageCount = messagesSnapshot.size;
      } catch (error) {
        console.error(`Error counting messages for child ${child.id}:`, error.message);
        // Continue with 0 count on error
      }

      return {
        ...child,
        activeAlertCount,
        unreadMessageCount
      };
    }));

    console.log(`✅ Returning ${enrichedChildren.length} children for parent ${req.params.parentId}`);
    res.json({ children: enrichedChildren });
  } catch (error) {
    console.error('Get children error:', error);
    res.status(500).json({ error: 'Failed to get children' });
  }
});

// Get alerts for children
app.get('/api/parent/:parentId/alerts', async (req, res) => {
  console.log(`🚨 GET /api/parent/${req.params.parentId}/alerts`);

  if (!firestore) {
    console.error('❌ Firestore not configured');
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    // Get parent's children IDs directly
    const parentDoc = await firestore.collection('users').doc(req.params.parentId).get();

    if (!parentDoc.exists) {
      console.error(`❌ Parent ${req.params.parentId} not found`);
      return res.status(404).json({ error: 'Parent not found' });
    }

    const parentData = parentDoc.data();
    const childIds = [];

    // Get child IDs from parent.children array
    if (parentData.children && Array.isArray(parentData.children)) {
      childIds.push(...parentData.children.map(c => c.childId).filter(Boolean));
    }

    // Also check reverse lookup
    const studentsSnapshot = await firestore.collection('users')
      .where('parentIds', 'array-contains', req.params.parentId)
      .get();

    studentsSnapshot.forEach(doc => {
      if (!childIds.includes(doc.id)) {
        childIds.push(doc.id);
      }
    });

    console.log(`📋 Found ${childIds.length} children for parent ${req.params.parentId}`);

    const alerts = [];

    if (childIds.length > 0) {
      // Firestore 'in' operator supports max 10 items, so batch if needed
      const batchSize = 10;
      for (let i = 0; i < childIds.length; i += batchSize) {
        const batch = childIds.slice(i, i + batchSize);

        try {
          // Query safety_alerts collection
          const alertsSnapshot = await firestore.collection('safety_alerts')
            .where('studentId', 'in', batch)
            .limit(50)
            .get();

          alertsSnapshot.forEach(doc => {
            const data = doc.data();
            alerts.push({
              id: doc.id,
              ...data,
              // Ensure createdAt exists for client-side sorting
              createdAt: data.createdAt || new Date().toISOString()
            });
          });
        } catch (batchError) {
          console.error(`Error fetching alerts for batch:`, batchError.message);
          // Continue with other batches
        }
      }

      // Sort alerts by createdAt in memory (descending - newest first)
      alerts.sort((a, b) => {
        const dateA = new Date(a.createdAt);
        const dateB = new Date(b.createdAt);
        return dateB - dateA;
      });

      // Limit to 50 most recent
      if (alerts.length > 50) {
        alerts.splice(50);
      }
    }

    console.log(`✅ Returning ${alerts.length} alerts for parent ${req.params.parentId}`);
    res.json({ alerts });
  } catch (error) {
    console.error('Get alerts error:', error.message);
    console.error(error.stack);
    res.status(500).json({ error: 'Failed to get alerts' });
  }
});

// Get announcements
app.get('/api/announcements', async (req, res) => {
  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const snapshot = await firestore.collection('announcements')
      .orderBy('createdAt', 'desc')
      .limit(20)
      .get();

    const announcements = [];
    snapshot.forEach(doc => {
      announcements.push({
        id: doc.id,
        ...doc.data()
      });
    });

    res.json({ announcements });
  } catch (error) {
    console.error('Get announcements error:', error);
    res.status(500).json({ error: 'Failed to get announcements' });
  }
});

// Get app configuration (TURN server, etc.)
app.get('/api/config', async (req, res) => {
  console.log('⚙️ GET /api/config');

  const configVersion =
    process.env.CONFIG_VERSION ||
    process.env.CONFIG_UPDATED_AT ||
    CONFIG_FALLBACK_VERSION;

  const envTurnUrls = process.env.TURN_URLS
    ? process.env.TURN_URLS.split(',').map((url) => url.trim()).filter(Boolean)
    : [];
  const envTurn = {
    urls: envTurnUrls,
    host: process.env.TURN_HOST || null,
    port: process.env.TURN_PORT ? Number(process.env.TURN_PORT) : undefined,
    username: process.env.TURN_USERNAME || null,
    credential: process.env.TURN_CREDENTIAL || null
  };
  const envSocketUrl = process.env.SOCKET_URL || null;
  const envConfig = {
    socketUrl: envSocketUrl,
    turn: envTurnUrls.length > 0 || envTurn.host ? envTurn : null
  };

  if (process.env.APP_CONFIG_JSON) {
    try {
      const configData = JSON.parse(process.env.APP_CONFIG_JSON);
      return res.json({
        socketUrl: configData.socketUrl || null,
        turn: configData.turn || null,
        configVersion: configData.configVersion || configVersion,
        updatedAt: configData.updatedAt || configVersion
      });
    } catch (error) {
      console.error('❌ Failed to parse APP_CONFIG_JSON:', error.message);
      return res.status(500).json({ error: 'Invalid APP_CONFIG_JSON' });
    }
  }

  try {
    if (envConfig.socketUrl || envConfig.turn) {
      console.log('✅ Returning env app config');
      return res.json({
        socketUrl: envConfig.socketUrl,
        turn: envConfig.turn,
        configVersion,
        updatedAt: configVersion
      });
    }

    return res.status(503).json({ error: 'Config not configured' });
  } catch (error) {
    console.error('Get config error:', error.message);
    res.status(500).json({ error: 'Failed to get config' });
  }
});

app.get('/api/config/status', (req, res) => {
  const configVersion =
    process.env.CONFIG_VERSION ||
    process.env.CONFIG_UPDATED_AT ||
    CONFIG_FALLBACK_VERSION;

  const envTurnUrls = process.env.TURN_URLS
    ? process.env.TURN_URLS.split(',').map((url) => url.trim()).filter(Boolean)
    : [];
  const envTurn = {
    urls: envTurnUrls,
    host: process.env.TURN_HOST || null,
    port: process.env.TURN_PORT ? Number(process.env.TURN_PORT) : undefined,
    username: process.env.TURN_USERNAME || null,
    credential: process.env.TURN_CREDENTIAL || null
  };
  const envSocketUrl = process.env.SOCKET_URL || null;
  const envConfig = {
    socketUrl: envSocketUrl,
    turn: envTurnUrls.length > 0 || envTurn.host ? envTurn : null
  };

  let source = 'none';
  if (process.env.APP_CONFIG_JSON) {
    source = 'app_config_json';
  } else if (envConfig.socketUrl || envConfig.turn) {
    source = 'env_vars';
  }

  res.json({
    source,
    configVersion,
    hasSocketUrl: Boolean(envConfig.socketUrl || process.env.APP_CONFIG_JSON),
    hasTurn: Boolean(envConfig.turn || process.env.APP_CONFIG_JSON)
  });
});

app.post(['/push/register', '/api/push/register'], (req, res) => {
  const { userId, token, platform, role, app: appName, tokenType } = req.body || {};

  if (!userId || !token) {
    return res.status(400).json({ success: false, error: 'userId and token are required' });
  }

  registerPushToken({ userId, token, platform, role, app: appName, tokenType });

  res.json({ success: true, pushEnabled: Boolean(messaging) });
});

// Allow clients (e.g., teacher app) to trigger a push notification when they
// write messages directly to Firestore without going through this server.
app.post('/api/messages/push', (req, res) => {
  if (!messaging) {
    return res.status(503).json({ success: false, error: 'Push notifications not configured' });
  }

  const {
    recipientId,
    senderId,
    senderName,
    content,
    conversationId
  } = req.body || {};

  if (!recipientId || !senderId) {
    return res.status(400).json({
      success: false,
      error: 'recipientId and senderId are required'
    });
  }

  console.log('💬 POST /api/messages/push', {
    recipientId,
    senderId,
    conversationId
  });

  sendMessagePush({
    recipientId,
    senderId,
    senderName,
    content,
    conversationId
  });

  res.json({ success: true });
});

// ============================================
// Student App REST API Endpoints
// ============================================

// Get all teachers
app.get('/api/teachers', async (req, res) => {
  console.log('👨‍🏫 GET /api/teachers');

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const snapshot = await firestore.collection('users')
      .where('role', '==', 'teacher')
      .get();

    const teachers = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      if (data.isActive === false) {
        return;
      }
      teachers.push({
        id: doc.id,
        ...data
      });
    });

    console.log(`✅ Returning ${teachers.length} teachers`);
    res.json({ teachers });
  } catch (error) {
    console.error('Get teachers error:', error);
    res.status(500).json({ error: 'Failed to get teachers' });
  }
});

// Get specific teacher
app.get('/api/teacher/:teacherId', async (req, res) => {
  console.log(`👨‍🏫 GET /api/teacher/${req.params.teacherId}`);

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const teacherDoc = await firestore.collection('users').doc(req.params.teacherId).get();

    if (!teacherDoc.exists) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    const data = teacherDoc.data();
    if (data.isActive === false) {
      return res.status(403).json({ error: 'Teacher account disabled' });
    }

    res.json({
      id: teacherDoc.id,
      ...data
    });
  } catch (error) {
    console.error('Get teacher error:', error);
    res.status(500).json({ error: 'Failed to get teacher' });
  }
});

// Get students assigned to a specific teacher
app.get('/api/teacher/:teacherId/students', async (req, res) => {
  console.log(`👨‍🎓 GET /api/teacher/${req.params.teacherId}/students`);

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const snapshot = await firestore.collection('users')
      .where('role', '==', 'student')
      .where('assignedTeacher', '==', req.params.teacherId)
      .get();

    const students = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      if (data.isActive === false) {
        return;
      }
      students.push({
        id: doc.id,
        uid: doc.id,
        ...data
      });
    });

    console.log(`✅ Returning ${students.length} students for teacher ${req.params.teacherId}`);
    res.json({ students });
  } catch (error) {
    console.error('Get students error:', error);
    res.status(500).json({ error: 'Failed to get students' });
  }
});

// Transcribe audio via HTTP (for Flutter desktop)
app.post('/api/stt/transcribe', async (req, res) => {
  console.log('🎤 POST /api/stt/transcribe');

  if (!sttClient) {
    return res.status(503).json({
      success: false,
      error: 'STT service not configured'
    });
  }

  try {
    const {
      audioBase64,
      languageCode = 'en-US',
      callId,
      participantType = 'teacher'
    } = req.body;

    if (!audioBase64) {
      return res.status(400).json({
        success: false,
        error: 'No audio data provided'
      });
    }

    // Google Cloud STT request
    const request = {
      audio: { content: audioBase64 },
      config: {
        encoding: 'WEBM_OPUS',
        sampleRateHertz: 48000,
        languageCode: languageCode,
        enableAutomaticPunctuation: true,
        model: 'latest_short',
        useEnhanced: true,
        maxAlternatives: 1
      }
    };

    const [response] = await sttClient.recognize(request);

    if (!response.results || response.results.length === 0) {
      return res.json({
        success: true,
        transcript: '',
        confidence: 0,
        participantType,
        message: 'No speech detected'
      });
    }

    const transcription = response.results[0]?.alternatives[0];
    const result = {
      success: true,
      transcript: transcription?.transcript || '',
      confidence: transcription?.confidence || 0,
      participantType,
      callId,
      timestamp: new Date().toISOString()
    };

    console.log(`✅ STT result: "${result.transcript}" (confidence: ${result.confidence.toFixed(2)})`);
    res.json(result);
  } catch (error) {
    console.error('❌ STT error:', error?.message || error);
    res.status(500).json({
      success: false,
      error: error?.message || 'Transcription failed'
    });
  }
});

// Save flagged transcript for pattern detection
app.post('/api/flagged-transcript', async (req, res) => {
  console.log('⚠️ POST /api/flagged-transcript');

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const {
      callId,
      chunkId,
      teacherId,
      studentId,
      severity,
      reason,
      pattern,
      transcript,
      confidence,
      participantType
    } = req.body;

    // Validate required fields
    if (!callId || !transcript || !severity) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Save to Firestore
    const flaggedDoc = await firestore.collection('flagged_transcripts').add({
      callId,
      chunkId: chunkId || null,
      teacherId: teacherId || null,
      studentId: studentId || null,
      severity,
      reason: reason || 'Pattern detected',
      pattern: pattern || null,
      transcript,
      confidence: confidence || 0,
      participantType: participantType || 'unknown',
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      createdAt: new Date().toISOString()
    });

    console.log(`✅ Flagged transcript saved: ${flaggedDoc.id} (severity: ${severity})`);

    res.json({
      success: true,
      id: flaggedDoc.id,
      message: 'Flagged transcript saved successfully'
    });
  } catch (error) {
    console.error('Save flagged transcript error:', error);
    res.status(500).json({ error: 'Failed to save flagged transcript' });
  }
});

// Save safety alert (matching safety_alerts collection structure)
app.post('/api/safety-alert', async (req, res) => {
  console.log('🚨 POST /api/safety-alert');

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const {
      alertCategory,
      alertSource,
      callId,
      communicationType,
      contentType,
      createdAt,
      detectionSource,
      flagged,
      immediateAlert,
      reason,
      receiverId,
      resolved,
      senderId,
      sessionId,
      severity,
      source,
      studentId,
      teacherEmail,
      teacherId,
      teacherName,
      type,
      userRole,
      // Additional STT fields
      transcript,
      confidence,
      patternMatched,
      languageCode
    } = req.body;

    // Validate required fields
    if (!callId || !teacherId || !severity) {
      return res.status(400).json({ error: 'Missing required fields: callId, teacherId, severity' });
    }

    // Save to safety_alerts collection
    const alertDoc = await firestore.collection('safety_alerts').add({
      // Core fields matching existing structure
      alertCategory: alertCategory || 'teacher_monitoring',
      alertSource: alertSource || 'call',
      callId,
      communicationType: communicationType || 'call',
      contentType: contentType || 'speech_monitoring',
      createdAt: createdAt || new Date().toISOString(),
      detectionSource: detectionSource || 'live_transcription',
      flagged: flagged !== undefined ? flagged : true,
      immediateAlert: immediateAlert !== undefined ? immediateAlert : (severity === 'high'),
      reason: reason || 'Pattern detected in speech',
      receiverId: receiverId || studentId || 'unknown_student',
      resolved: resolved !== undefined ? resolved : false,
      senderId: senderId || teacherId,
      sessionId: sessionId || callId,
      severity,
      source: source || 'live_transcription',
      studentId: studentId || 'unknown_student',
      teacherEmail: teacherEmail || 'unknown@example.com',
      teacherId,
      teacherName: teacherName || 'Unknown Teacher',
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      type: type || 'inappropriate_content',
      userRole: userRole || 'teacher',

      // Additional STT-specific fields
      transcript: transcript || '',
      confidence: confidence || 0,
      patternMatched: patternMatched || null,
      languageCode: languageCode || 'en-US'
    });

    console.log(`✅ Safety alert saved: ${alertDoc.id}`);
    console.log(`   - Type: ${type}`);
    console.log(`   - Severity: ${severity}`);
    console.log(`   - Teacher: ${teacherName} (${teacherId})`);
    console.log(`   - Student: ${studentId}`);
    console.log(`   - Reason: ${reason}`);

    res.json({
      success: true,
      id: alertDoc.id,
      message: 'Safety alert saved successfully'
    });
  } catch (error) {
    console.error('❌ Error saving safety alert:', error);
    res.status(500).json({ error: 'Failed to save safety alert' });
  }
});

// Save pattern detection alert (from teacher desktop app)
app.post('/api/safety-alerts', async (req, res) => {
  console.log('🔍 POST /api/safety-alerts (Pattern Detection)');

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const {
      teacherId,
      teacherName,
      studentId,
      studentName,
      detectedPattern,
      matchedKeywords,
      confidenceScore,
      source,
      screenshot,
      timestamp,
      status,
      reviewed,
      alertType,
      severity,
      metadata
    } = req.body;

    // Validate required fields
    if (!teacherId || !teacherName || !detectedPattern) {
      return res.status(400).json({
        error: 'Missing required fields: teacherId, teacherName, detectedPattern'
      });
    }

    // Save to safety_alerts collection
    const alertDoc = await firestore.collection('safety_alerts').add({
      // Teacher info
      teacherId,
      teacherName,

      // Student info
      studentId: studentId || null,
      studentName: studentName || null,

      // Detection details
      detectedPattern,
      matchedKeywords: matchedKeywords || [],
      confidenceScore: confidenceScore || 0,
      source: source || 'camera',

      // Screenshot (base64)
      screenshot: screenshot || null,

      // Timestamps
      timestamp: timestamp || new Date().toISOString(),
      createdAt: admin.firestore.FieldValue.serverTimestamp(),

      // Alert status
      status: status || 'new',
      reviewed: reviewed !== undefined ? reviewed : false,
      reviewedBy: null,
      reviewedAt: null,
      notes: null,

      // Alert type
      alertType: alertType || 'pattern_detection',
      severity: severity || 'medium',

      // Metadata
      metadata: metadata || {
        appVersion: '1.0.0',
        platform: 'teacher-desktop-windows-client',
        ocrEngine: 'tesseract-client-side'
      }
    });

    console.log(`✅ Pattern detection alert saved: ${alertDoc.id}`);
    console.log(`   - Teacher: ${teacherName} (${teacherId})`);
    console.log(`   - Student: ${studentName || 'Unknown'} (${studentId || 'N/A'})`);
    console.log(`   - Pattern: ${detectedPattern}`);
    console.log(`   - Keywords: ${matchedKeywords?.join(', ') || 'None'}`);
    console.log(`   - Severity: ${severity}`);

    res.status(201).json({
      success: true,
      id: alertDoc.id,
      alertId: alertDoc.id,
      message: 'Pattern detection alert saved successfully'
    });
  } catch (error) {
    console.error('❌ Error saving pattern detection alert:', error);
    res.status(500).json({ error: 'Failed to save pattern detection alert' });
  }
});

// Get all admins
app.get('/api/admins', async (req, res) => {
  console.log('👮 GET /api/admins');

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const snapshot = await firestore.collection('users')
      .where('role', '==', 'admin')
      .get();

    const admins = [];
    snapshot.forEach(doc => {
      admins.push({
        id: doc.id,
        ...doc.data()
      });
    });

    console.log(`✅ Returning ${admins.length} admins`);
    res.json({ admins });
  } catch (error) {
    console.error('Get admins error:', error);
    res.status(500).json({ error: 'Failed to get admins' });
  }
});

// Get user by ID
app.get('/api/user/:userId', async (req, res) => {
  console.log(`👤 GET /api/user/${req.params.userId}`);

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const userDoc = await firestore.collection('users').doc(req.params.userId).get();

    if (!userDoc.exists) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      id: userDoc.id,
      ...userDoc.data()
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Failed to get user' });
  }
});

// Admin: update user active status
app.post('/api/admin/user-status', async (req, res) => {
  const { userId, isActive } = req.body || {};

  console.log('🛠️ POST /api/admin/user-status', { userId, isActive });

  if (!firestore || !admin) {
    return res.status(503).json({ success: false, error: 'Firestore not configured' });
  }

  if (!userId || typeof isActive !== 'boolean') {
    return res.status(400).json({ success: false, error: 'userId and boolean isActive are required' });
  }

  try {
    const userRef = firestore.collection('users').doc(userId);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    await userRef.update({
      isActive,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    emitAccountStatusChange(userId, isActive);

    res.json({ success: true });
  } catch (error) {
    console.error('Failed to update user status:', error);
    res.status(500).json({ success: false, error: 'Failed to update user status' });
  }
});

// Link student with parents
app.post('/api/admin/link-student-parents', async (req, res) => {
  const { studentId, studentName, parents = [] } = req.body || {};

  if (!firestore || !admin) {
    return res.status(503).json({ success: false, error: 'Firestore not configured' });
  }

  if (!studentId) {
    return res.status(400).json({ success: false, error: 'studentId is required' });
  }

  try {
    const studentRef = firestore.collection('users').doc(studentId);
    const studentDoc = await studentRef.get();

    if (!studentDoc.exists) {
      return res.status(404).json({ success: false, error: 'Student not found' });
    }

    const studentData = studentDoc.data();
    const priorParentIds = Array.isArray(studentData.parentIds) ? studentData.parentIds : [];
    const newParentIds = parents.map(p => p.parentId).filter(Boolean);

    await studentRef.update({
      parentIds: newParentIds,
      parents: parents,
      parentDetails: parents,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    const removedParentIds = priorParentIds.filter(id => !newParentIds.includes(id));

    // Remove student from parents that are no longer linked
    await Promise.all(removedParentIds.map(async (parentId) => {
      const parentRef = firestore.collection('users').doc(parentId);
      const parentDoc = await parentRef.get();
      if (!parentDoc.exists) return;

      const parentData = parentDoc.data();
      const currentChildren = Array.isArray(parentData.children) ? parentData.children : [];
      const updatedChildren = currentChildren.filter(child => child.childId !== studentId);
      await parentRef.update({ children: updatedChildren });
    }));

    // Add/update student entry in linked parents
    await Promise.all(parents.map(async (parent) => {
      if (!parent.parentId) return;
      const parentRef = firestore.collection('users').doc(parent.parentId);
      const parentDoc = await parentRef.get();
      if (!parentDoc.exists) {
        console.warn('Parent not found while linking:', parent.parentId);
        return;
      }

      const parentData = parentDoc.data();
      const currentChildren = Array.isArray(parentData.children) ? parentData.children : [];
      const filteredChildren = currentChildren.filter(child => child.childId !== studentId);
      filteredChildren.push({
        childId: studentId,
        childName: studentName || studentData.username || studentData.name || 'Student',
        relationshipType: parent.relationship || 'guardian'
      });

      await parentRef.update({ children: filteredChildren });
    }));

    res.json({ success: true });
  } catch (error) {
    console.error('Failed to link student parents:', error);
    res.status(500).json({ success: false, error: 'Failed to link parents' });
  }
});

// Get call logs for student with pagination
app.get('/api/student/:studentId/call-logs', async (req, res) => {
  console.log(`📞 GET /api/student/${req.params.studentId}/call-logs`);

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const limit = parseInt(req.query.limit) || 10;
    const offset = parseInt(req.query.offset) || 0;

    let query = firestore.collection('calls')
      .where('studentId', '==', req.params.studentId)
      .orderBy('startTime', 'desc')
      .limit(limit + offset);

    const snapshot = await query.get();

    // Skip offset documents
    const docs = offset > 0 ? snapshot.docs.slice(offset) : snapshot.docs;

    const callLogs = docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        createdAt: data.createdAt?.toDate?.()?.toISOString() || data.createdAt,
        startTime: data.startTime?.toDate?.()?.toISOString() || data.startTime,
        endTime: data.endTime?.toDate?.()?.toISOString() || data.endTime,
      };
    });

    console.log(`✅ Returning ${callLogs.length} call logs for student ${req.params.studentId}`);
    res.json({ callLogs });
  } catch (error) {
    console.error('Get call logs error:', error);
    res.status(500).json({ error: 'Failed to get call logs' });
  }
});

// Create call log when call starts
app.post('/api/call-logs/start', async (req, res) => {
  console.log('📞 POST /api/call-logs/start');

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const {
      callId,
      teacherId,
      teacherName,
      teacherEmail,
      studentId,
      studentName,
      studentEmail,
      direction,
      startTime
    } = req.body;

    // Validate required fields
    if (!callId || !teacherId || !studentId || !direction || !startTime) {
      return res.status(400).json({
        error: 'Missing required fields: callId, teacherId, studentId, direction, startTime'
      });
    }

    // Validate direction
    if (!['incoming', 'outgoing'].includes(direction)) {
      return res.status(400).json({
        error: 'Invalid direction. Must be "incoming" or "outgoing"'
      });
    }

    // Create call log document
    const callLogData = {
      callId,
      teacherId,
      teacherName: teacherName || 'Unknown',
      teacherEmail: teacherEmail || '',
      studentId,
      studentName: studentName || 'Unknown',
      studentEmail: studentEmail || '',
      direction,
      status: 'ongoing',
      startTime,
      createdAt: new Date().toISOString()
    };

    // Use callId as document ID for easy updates
    await firestore.collection('call_logs').doc(callId).set(callLogData);

    console.log(`✅ Call log created for call ${callId}`);
    res.json({
      success: true,
      message: 'Call log created',
      callId
    });
  } catch (error) {
    console.error('Create call log error:', error);
    res.status(500).json({ error: 'Failed to create call log' });
  }
});

// Update call log when call ends
app.post('/api/call-logs/end', async (req, res) => {
  console.log('📞 POST /api/call-logs/end');

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const {
      callId,
      endTime,
      duration,
      status,
      endReason,
      quality
    } = req.body;

    // Validate required fields
    if (!callId || !endTime) {
      return res.status(400).json({
        error: 'Missing required fields: callId, endTime'
      });
    }

    // Validate status if provided
    const validStatuses = ['completed', 'missed', 'rejected', 'failed'];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({
        error: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
      });
    }

    // Update call log document
    const updateData = {
      endTime,
      status: status || 'completed',
      updatedAt: new Date().toISOString()
    };

    if (duration !== undefined) {
      updateData.duration = duration;
    }

    if (endReason) {
      updateData.endReason = endReason;
    }

    if (quality) {
      updateData.quality = quality;
    }

    // Check if call log exists
    const callLogRef = firestore.collection('call_logs').doc(callId);
    const callLogDoc = await callLogRef.get();

    if (!callLogDoc.exists) {
      return res.status(404).json({
        error: 'Call log not found. Make sure to call /api/call-logs/start first'
      });
    }

    await callLogRef.update(updateData);

    console.log(`✅ Call log updated for call ${callId} - Status: ${updateData.status}`);
    res.json({
      success: true,
      message: 'Call log updated',
      callId
    });
  } catch (error) {
    console.error('Update call log error:', error);
    res.status(500).json({ error: 'Failed to update call log' });
  }
});

// Get messages for student
app.get('/api/student/:studentId/messages', async (req, res) => {
  console.log(`💬 GET /api/student/${req.params.studentId}/messages`);

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const limit = parseInt(req.query.limit) || 50;

    const snapshot = await firestore.collection('messages')
      .where('participants', 'array-contains', req.params.studentId)
      .orderBy('timestamp', 'desc')
      .limit(limit)
      .get();

    const messages = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      messages.push({
        id: doc.id,
        ...data,
        timestamp: data.timestamp?.toDate?.()?.toISOString() || data.timestamp,
      });
    });

    console.log(`✅ Returning ${messages.length} messages for student ${req.params.studentId}`);
    res.json({ messages });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ error: 'Failed to get messages' });
  }
});

// Get conversations for student
app.get('/api/student/:studentId/conversations', async (req, res) => {
  console.log(`💬 GET /api/student/${req.params.studentId}/conversations`);

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const snapshot = await firestore.collection('conversations')
      .where('participants', 'array-contains', req.params.studentId)
      .orderBy('lastMessageTime', 'desc')
      .get();

    const conversations = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      conversations.push({
        id: doc.id,
        ...data,
        lastMessageTime: data.lastMessageTime?.toDate?.()?.toISOString() || data.lastMessageTime,
      });
    });

    console.log(`✅ Returning ${conversations.length} conversations for student ${req.params.studentId}`);
    res.json({ conversations });
  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({ error: 'Failed to get conversations' });
  }
});

// Get messages for a conversation
app.get('/api/conversation/:conversationId/messages', async (req, res) => {
  console.log(`💬 GET /api/conversation/${req.params.conversationId}/messages`);

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const snapshot = await firestore.collection('messages')
      .where('conversationId', '==', req.params.conversationId)
      .orderBy('timestamp', 'asc')
      .get();

    const messages = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      messages.push({
        id: doc.id,
        ...data,
        timestamp: data.timestamp?.toDate?.()?.toISOString() || data.timestamp,
      });
    });

    console.log(`✅ Returning ${messages.length} messages for conversation ${req.params.conversationId}`);
    res.json({ messages });
  } catch (error) {
    console.error('Get conversation messages error:', error);
    res.status(500).json({ error: 'Failed to get conversation messages' });
  }
});

// Send a message
app.post('/api/messages/send', async (req, res) => {
  console.log('💬 POST /api/messages/send');

  if (!firestore || !admin) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  const {
    senderId,
    receiverId,
    content,
    senderName,
    receiverName,
    senderRole,
    receiverRole,
    type = 'text'
  } = req.body;

  if (!senderId || !receiverId || !content) {
    return res.status(400).json({ error: 'senderId, receiverId, and content are required' });
  }

  try {
    // Create conversation ID (sorted participant IDs joined with underscore)
    const participants = [senderId, receiverId].sort();
    const conversationId = participants.join('_');

    // Create or update conversation
    const conversationRef = firestore.collection('conversations').doc(conversationId);
    const conversationDoc = await conversationRef.get();

    // Normalize participant names/roles to match sorted participants order
    const roleById = { [senderId]: senderRole, [receiverId]: receiverRole };
    const nameById = { [senderId]: senderName, [receiverId]: receiverName };
    const participantRoles = participants.map(id => roleById[id] || 'user');
    const participantNames = participants.map(id => nameById[id] || id);

    if (conversationDoc.exists) {
      // Update existing conversation
      const data = conversationDoc.data();
      const unreadCount = data.unreadCount || {};

      // Increment unread count for receiver
      participants.forEach(participantId => {
        if (participantId !== senderId) {
          unreadCount[participantId] = (unreadCount[participantId] || 0) + 1;
        }
      });

      await conversationRef.update({
        lastMessage: content.substring(0, Math.min(content.length, 100)),
        lastMessageTime: admin.firestore.FieldValue.serverTimestamp(),
        unreadCount: unreadCount,
        participantNames,
        participantRoles,
      });
    } else {
      // Create new conversation
      await conversationRef.set({
        id: conversationId,
        participants: participants,
        participantRoles,
        participantNames,
        lastMessage: content.substring(0, Math.min(content.length, 100)),
        lastMessageTime: admin.firestore.FieldValue.serverTimestamp(),
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        unreadCount: {
          [senderId]: 0,
          [receiverId]: 1,
        },
      });
    }

    // Add message
    await firestore.collection('messages').add({
      senderId: senderId,
      receiverId: receiverId,
      content: content,
      type: type,
      conversationId: conversationId,
      senderRole: senderRole,
      receiverRole: receiverRole,
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      createdAt: new Date().toISOString(),
      isRead: false,
      // Set seenByAdmin: false for messages NOT sent by admin
      // This ensures new messages from users show up with badge in admin app
      seenByAdmin: senderRole === 'admin' ? true : false,
      metadata: {
        senderName: senderName,
        receiverName: receiverName,
      },
    });

    console.log(`✅ Message sent from ${senderId} to ${receiverId}`);
    // Emit socket event to both participants' rooms for real-time updates
    const payload = {
      senderId,
      receiverId,
      content,
      type,
      conversationId,
      senderRole,
      receiverRole,
      metadata: {
        senderName,
        receiverName,
      },
      timestamp: new Date().toISOString(),
    };
    io.to(senderId).emit('receive-message', payload);
    io.to(receiverId).emit('receive-message', payload);

    // Emit to UID rooms as well if doc IDs differ from auth UIDs
    try {
      const senderDoc = await firestore.collection('users').doc(senderId).get();
      const receiverDoc = await firestore.collection('users').doc(receiverId).get();
      const senderUid = senderDoc.exists ? (senderDoc.data()?.uid || null) : null;
      const receiverUid = receiverDoc.exists ? (receiverDoc.data()?.uid || null) : null;
      if (senderUid && senderUid !== senderId) {
        io.to(senderUid).emit('receive-message', payload);
      }
      if (receiverUid && receiverUid !== receiverId) {
        io.to(receiverUid).emit('receive-message', payload);
      }
    } catch (e) {
      console.warn('⚠️ Failed UID dual-emit:', e?.message || e);
    }

    sendMessagePush({
      recipientId,
      senderId,
      senderName,
      content,
      conversationId,
    });

    res.json({ success: true, conversationId });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

// Mark messages as read
app.post('/api/messages/mark-read', async (req, res) => {
  console.log('✓ POST /api/messages/mark-read');

  if (!firestore || !admin) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  const { conversationId, userId } = req.body;

  if (!conversationId || !userId) {
    return res.status(400).json({ error: 'conversationId and userId are required' });
  }

  try {
    // Get unread messages for this user in this conversation
    const unreadMessages = await firestore.collection('messages')
      .where('conversationId', '==', conversationId)
      .where('receiverId', '==', userId)
      .where('isRead', '==', false)
      .get();

    // Mark all as read
    const batch = firestore.batch();
    unreadMessages.docs.forEach(doc => {
      batch.update(doc.ref, { isRead: true });
    });
    await batch.commit();

    // Reset unread count in conversation
    const conversationRef = firestore.collection('conversations').doc(conversationId);
    const conversationDoc = await conversationRef.get();

    if (conversationDoc.exists) {
      const data = conversationDoc.data();
      const unreadCount = data.unreadCount || {};
      unreadCount[userId] = 0;

      await conversationRef.update({ unreadCount: unreadCount });
    }

    console.log(`✅ Marked ${unreadMessages.size} messages as read for user ${userId} in conversation ${conversationId}`);
    res.json({ success: true, markedCount: unreadMessages.size });
  } catch (error) {
    console.error('Mark messages as read error:', error);
    res.status(500).json({ error: 'Failed to mark messages as read' });
  }
});

// Get call statistics for student
app.get('/api/student/:studentId/statistics', async (req, res) => {
  console.log(`📊 GET /api/student/${req.params.studentId}/statistics`);

  if (!firestore) {
    return res.status(503).json({ error: 'Firestore not configured' });
  }

  try {
    const baseQuery = firestore.collection('calls')
      .where('studentId', '==', req.params.studentId);

    // Get count aggregations (doesn't read full documents)
    const totalCountPromise = baseQuery.count().get();
    const completedCountPromise = baseQuery
      .where('status', 'in', ['ended', 'completed'])
      .count().get();
    const rejectedCountPromise = baseQuery
      .where('status', '==', 'rejected')
      .count().get();
    const failedCountPromise = baseQuery
      .where('status', '==', 'failed')
      .count().get();

    const [totalResult, completedResult, rejectedResult, failedResult] = await Promise.all([
      totalCountPromise,
      completedCountPromise,
      rejectedCountPromise,
      failedCountPromise,
    ]);

    const totalCalls = totalResult.data().count || 0;
    const completedCalls = completedResult.data().count || 0;
    const rejectedCalls = rejectedResult.data().count || 0;
    const failedCalls = failedResult.data().count || 0;

    const successRate = totalCalls > 0 ? Math.round((completedCalls / totalCalls) * 100) : 0;

    // For duration stats, get recent calls only (last 100 for average)
    let totalDuration = 0;
    let averageDuration = 0;

    if (totalCalls > 0) {
      const recentCalls = await baseQuery
        .where('status', 'in', ['ended', 'completed'])
        .orderBy('startTime', 'desc')
        .limit(100)
        .get();

      recentCalls.forEach(doc => {
        const duration = doc.data().duration || 0;
        totalDuration += duration;
      });

      if (!recentCalls.empty) {
        averageDuration = Math.round(totalDuration / recentCalls.size);
      }
    }

    const statistics = {
      totalCalls,
      successfulCalls: completedCalls,
      rejectedCalls,
      failedCalls,
      successRate,
      totalDuration,
      averageDuration,
      totalRecordingSize: 0,
    };

    console.log(`✅ Returning statistics for student ${req.params.studentId}:`, statistics);
    res.json(statistics);
  } catch (error) {
    console.error('Get statistics error:', error);
    res.status(500).json({
      error: 'Failed to get statistics',
      // Return empty stats on error
      totalCalls: 0,
      successfulCalls: 0,
      rejectedCalls: 0,
      failedCalls: 0,
      successRate: 0,
      totalDuration: 0,
      averageDuration: 0,
      totalRecordingSize: 0,
    });
  }
});

// ============================================
// Helper Functions for Call Management
// ============================================

function removeConflictingCalls(callerId, recipientId, reason = 'conflict') {
  if (!callerId && !recipientId) {
    return;
  }

  const conflictingIds = [];
  activeCalls.forEach((call, callId) => {
    const sameTeacher = callerId && call.teacher?.id === callerId;
    const sameStudent = recipientId && call.student?.id === recipientId;

    if (sameTeacher || sameStudent) {
      conflictingIds.push(callId);

      // Send FCM push to student when teacher ends call (even with wrong callId)
      if (sameTeacher && call.student?.id && reason === 'force-ended') {
        console.log('📣 Sending FCM push for conflicting call:', callId);
        sendCallCancellationPush({
          recipientId: call.student.id,
          callId: callId,
          callerId: call.teacher.id,
          callerName: call.teacher.name || 'Teacher',
        });
      }
    }
  });

  if (conflictingIds.length > 0) {
    console.log(`♻️ Removing ${conflictingIds.length} conflicting call(s) before starting a new one`);
  }

  conflictingIds.forEach(callId => removeActiveCall(callId, reason));
}

function addActiveCall(callData) {
  removeConflictingCalls(callData.callerId, callData.recipientId, 'replaced');

  const call = {
    id: callData.callId,
    teacher: {
      id: callData.callerId,
      name: callData.callerName || 'Teacher',
      socketId: callData.callerSocketId
    },
    student: {
      id: callData.recipientId,
      name: callData.recipientName || 'Student',
      socketId: null
    },
    startTime: new Date().toISOString(),
    status: 'pending',
    adminParticipants: [],
    parentIds: callData.parentIds || [],
    hasCallSessionDoc: false,
    mediaMode: callData.mediaMode || callData.mode || 'video'
  };
  
  activeCalls.set(callData.callId, call);
  console.log(`📞 Call added: ${callData.callId}`);
  
  // Notify admins
  broadcastToAdmins('admin-call-pending', call);
  emitActiveCallsSnapshot();
  
  return call;
}

function updateCallStatus(callId, status, additionalData = {}) {
  const call = activeCalls.get(callId);
  if (!call) {
    return null;
  }

  call.status = status;

  const {
    teacherSocketId,
    studentSocketId,
    teacher: teacherUpdates,
    student: studentUpdates,
    ...rest
  } = additionalData;

  if (teacherSocketId) {
    call.teacher.socketId = teacherSocketId;
  }

  if (studentSocketId) {
    call.student.socketId = studentSocketId;
  }

  if (teacherUpdates && typeof teacherUpdates === 'object') {
    call.teacher = { ...call.teacher, ...teacherUpdates };
  }

  if (studentUpdates && typeof studentUpdates === 'object') {
    call.student = { ...call.student, ...studentUpdates };
  }

  Object.assign(call, rest);

  console.log(`📱 Call ${callId} status: ${status}`);

  if (status === 'connected') {
    broadcastToAdmins('admin-call-started', call);
  }

  return call;
}

function removeActiveCall(callId, endedBy = null) {
  const call = activeCalls.get(callId);
  if (call) {
    const duration = Date.now() - new Date(call.startTime).getTime();
    activeCalls.delete(callId);
    removePendingOfferByCallId(callId);

    console.log(`📴 Call ended: ${callId} (${Math.round(duration/1000)}s)`);

    const cancellationPayload = {
      callId,
      reason: endedBy === 'rejected' ? 'rejected' : 'ended',
      endedBy
    };

    if (Array.isArray(call.parentIds) && call.parentIds.length) {
      call.parentIds.forEach(parentId => {
        io.to(parentId).emit('incoming-call-cancelled', cancellationPayload);
      });
    }

    if (call.student?.id) {
      io.to(call.student.id).emit('incoming-call-cancelled', cancellationPayload);
    }

    if (call.teacher?.id && call.teacher.id !== endedBy) {
      io.to(call.teacher.id).emit('incoming-call-cancelled', cancellationPayload);
    }

    broadcastToAdmins('admin-call-ended', {
      callId: callId,
      endedBy: endedBy,
      duration: duration
    });

    emitActiveCallsSnapshot();

    if (call.hasCallSessionDoc) {
      deleteCallSessionDocument(callId);
      call.hasCallSessionDoc = false;
    }
  }
}

function broadcastToAdmins(event, data) {
  let adminCount = 0;
  connectedUsers.forEach((user, socketId) => {
    if (user.role === 'admin') {
      io.to(socketId).emit(event, data);
      adminCount++;
    }
  });
  console.log(`📢 Broadcast ${event} to ${adminCount} admin(s)`);
}

function isUserConnected(userId) {
  if (!userId) {
    return false;
  }
  const room = io.sockets.adapter.rooms.get(userId);
  return Boolean(room && room.size > 0);
}

function registerPushToken({ userId, token, platform, role, app, tokenType }) {
  if (!userId || !token) {
    return;
  }

  const entry = pushTokens.get(userId) || new Map();
  entry.set(token, {
    token,
    platform: platform || null,
    role: role || null,
    app: app || null,
    tokenType: tokenType || 'fcm',  // Default to 'fcm' if not specified
    updatedAt: Date.now()
  });
  pushTokens.set(userId, entry);
  console.log(`🔔 Registered ${tokenType || 'fcm'} token for ${userId}. Total tokens: ${entry.size}`);
}

function getPushTokens(userId) {
  const entry = pushTokens.get(userId);
  if (!entry) {
    return [];
  }
  return Array.from(entry.values());
}

function clearAllPendingOffers(userId) {
  if (!userId) {
    return;
  }

  if (pendingOffers.delete(userId)) {
    console.log(`🧹 Cleared pending offers queue for ${userId}`);
  }
}

function queuePendingOffer(userId, offer) {
  if (!userId || !offer?.callId) {
    return;
  }

  // Ensure old queued offers don't pile up
  clearAllPendingOffers(userId);

  const userPending = pendingOffers.get(userId) || new Map();
  userPending.set(offer.callId, {
    ...offer,
    queuedAt: Date.now()
  });
  pendingOffers.set(userId, userPending);
  console.log(`⏳ Queued call offer ${offer.callId} for ${userId}`);
}

function clearPendingOffer(userId, callId) {
  if (!userId || !callId) {
    return;
  }

  const userPending = pendingOffers.get(userId);
  if (!userPending) {
    return;
  }

  userPending.delete(callId);
  if (userPending.size === 0) {
    pendingOffers.delete(userId);
  }
}

function removePendingOfferByCallId(callId) {
  if (!callId) {
    return;
  }

  pendingOffers.forEach((offers, userId) => {
    if (offers.delete(callId) && offers.size === 0) {
      pendingOffers.delete(userId);
    }
  });
}

function cleanupStaleCalls() {
  const now = Date.now();
  const staleCallIds = [];

  activeCalls.forEach((call, callId) => {
    const callStartTime = new Date(call.startTime).getTime();
    const callAge = now - callStartTime;

    // Remove pending calls older than 90 seconds
    if (call.status === 'pending' && callAge > MAX_PENDING_CALL_AGE) {
      console.log(`⏰ Removing stale pending call ${callId} (age: ${Math.round(callAge/1000)}s)`);
      staleCallIds.push(callId);
    }
    // Remove connected calls older than 2 hours
    else if (call.status === 'connected' && callAge > MAX_CONNECTED_CALL_AGE) {
      console.log(`⏰ Removing long-running call ${callId} (age: ${Math.round(callAge/1000/60)}min)`);
      staleCallIds.push(callId);
    }
  });

  // Remove stale calls
  staleCallIds.forEach(callId => {
    removeActiveCall(callId, 'timeout');
  });

  if (staleCallIds.length > 0) {
    console.log(`🧹 Cleaned up ${staleCallIds.length} stale call(s)`);
  }
}

function deliverPendingOffers(userId, socketId) {
  const userPending = pendingOffers.get(userId);
  if (!userPending) {
    return;
  }

  userPending.forEach((offer, callId) => {
    if (Date.now() - (offer.queuedAt || 0) > MAX_PENDING_OFFER_AGE) {
      console.log(`⌛ Dropping stale pending offer ${callId} for ${userId}`);
      userPending.delete(callId);
      return;
    }

    io.to(socketId).emit('webrtc-offer', offer);
    console.log(`📨 Delivered pending call offer ${callId} to ${userId}`);
  });

  if (userPending.size === 0) {
    pendingOffers.delete(userId);
  }
}

async function getParentIdsForStudent(studentId) {
  if (!firestore) {
    return [];
  }

  try {
    const studentDoc = await firestore.collection('users').doc(studentId).get();
    if (!studentDoc.exists) {
      return [];
    }

    const studentData = studentDoc.data();
    const parentIds = studentData?.parentIds || [];

    console.log(`👨‍👩‍👧 Found ${parentIds.length} parent(s) for student ${studentId}`);
    return parentIds;
  } catch (error) {
    console.error('❌ Error fetching parent IDs from Firestore:', error);
    return [];
  }
}

/**
 * Create Firestore call_sessions document for parent app notifications
 */
async function createCallSessionDocument(callId, teacherId, teacherName, studentId, studentName, parentIds, status = 'ringing') {
  if (!firestore || !callId) {
    return;
  }

  try {
    const sessionData = {
      callId,
      teacherId,
      teacherName,
      studentId,
      studentName,
      parentIds: parentIds || [],
      status: status,
      startedAt: admin.firestore.FieldValue.serverTimestamp(),
      startTime: admin.firestore.FieldValue.serverTimestamp(),
      createdAt: new Date().toISOString()
    };

    await firestore.collection('call_sessions').doc(callId).set(sessionData);
    console.log(`✅ Created call_sessions document for call ${callId} with ${parentIds?.length || 0} parent(s)`);
  } catch (error) {
    console.error(`❌ Error creating call_sessions document:`, error?.message || error);
  }
}

/**
 * Update call_sessions document status
 */
async function updateCallSessionStatus(callId, status) {
  if (!firestore || !callId) {
    return;
  }

  try {
    await firestore.collection('call_sessions').doc(callId).update({
      status: status,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    console.log(`✅ Updated call_sessions status to '${status}' for call ${callId}`);
  } catch (error) {
    // Document might not exist if Firestore wasn't available when call started
    console.error(`❌ Error updating call_sessions status:`, error?.message || error);
  }
}

/**
 * Delete call_sessions document when call ends
 */
async function deleteCallSessionDocument(callId) {
  if (!firestore || !callId) {
    return;
  }

  try {
    await firestore.collection('call_sessions').doc(callId).delete();
    console.log(`✅ Deleted call_sessions document for call ${callId}`);
  } catch (error) {
    console.error(`❌ Error deleting call_sessions document:`, error?.message || error);
  }
}

async function sendCallInvitePush(offerData) {
  if (!messaging) {
    console.log('⚠️ FCM not initialized - cannot send push notification');
    return;
  }

  const allTokens = getPushTokens(offerData.recipientId);
  // Filter to only FCM tokens (exclude PushKit tokens which need VoIP push)
  const tokens = allTokens.filter(t => t.tokenType === 'fcm');

  if (!tokens.length) {
    console.log(`⚠️ No FCM tokens registered for ${offerData.recipientId} - cannot send push notification`);
    return;
  }

  const title = `${offerData.callerName || 'Teacher'} is calling you`;
  const body = 'Tap to join the live session.';

  await Promise.all(tokens.map(async (tokenMeta) => {
    try {
      const message = {
        token: tokenMeta.token,
        // CRITICAL: Send ONLY data payload (no notification payload)
        // This ensures onMessageReceived is called even when app is in background/killed
        data: {
          type: 'call_invite',
          callId: offerData.callId,
          callerId: offerData.callerId || '',
          callerName: offerData.callerName || 'Teacher',
          recipientId: offerData.recipientId || '',
          mode: offerData.mediaMode || offerData.mode || 'video',
          // Include title and body in data for custom notification
          title: title,
          body: body,
          // Android call-style metadata (handled by app)
          channelId: 'calls',
          clickAction: 'FLUTTER_NOTIFICATION_CLICK',
          fullScreen: 'true',
          importance: 'high',
          timestamp: new Date().toISOString()
        },
        android: {
          priority: 'high',
          ttl: '60s',
          directBootOk: true,
          // Do NOT include notification payload - this prevents FCM from auto-displaying
          // and ensures our CallFirebaseMessagingService.onMessageReceived is called
        },
        apns: {
          headers: {
            'apns-push-type': 'alert',
            'apns-priority': '10'
          },
          payload: {
            aps: {
              alert: {
                title,
                body
              },
              sound: 'default',
              badge: 1,
              'content-available': 1,
              category: 'CALL_INVITE'
            }
          }
        }
      };

      await messaging.send(message);
      console.log(`📣 Push call invite sent to ${offerData.recipientId} (data-only payload)`);
    } catch (error) {
      console.error(`❌ Failed to send call invite push to ${offerData.recipientId}:`, error?.message || error);
      if (error?.errorInfo?.code === 'messaging/registration-token-not-registered') {
        const userTokens = pushTokens.get(offerData.recipientId);
        if (userTokens) {
          userTokens.delete(tokenMeta.token);
          if (userTokens.size === 0) {
            pushTokens.delete(offerData.recipientId);
          }
        }
      }
    }
  }));
}

/**
 * Send FCM push notification when call is cancelled/ended by teacher
 */
async function sendCallCancellationPush(cancellationData) {
  if (!messaging) {
    console.log('⚠️ FCM not initialized - cannot send call cancellation push');
    return;
  }

  const tokens = getPushTokens(cancellationData.recipientId);
  if (!tokens.length) {
    console.log(`⚠️ No FCM tokens for ${cancellationData.recipientId} - cannot send call cancellation push`);
    return;
  }

  await Promise.all(tokens.map(async (tokenMeta) => {
    try {
      const message = {
        token: tokenMeta.token,
        // CRITICAL: Send ONLY data payload (no notification payload)
        // This ensures onMessageReceived is called even when app is in background/killed
        data: {
          type: 'call_cancel',
          callId: cancellationData.callId || '',
          callerId: cancellationData.callerId || '',
          callerName: cancellationData.callerName || 'Teacher',
          recipientId: cancellationData.recipientId || '',
        },
        android: {
          priority: 'high',
        },
        apns: {
          headers: {
            'apns-push-type': 'background',
            'apns-priority': '5',
          },
          payload: {
            aps: {
              'content-available': 1,
            }
          }
        }
      };

      await messaging.send(message);
      console.log(`📣 Push call cancellation sent to ${cancellationData.recipientId}`);
    } catch (error) {
      console.error(`❌ Failed to send call cancellation push to ${cancellationData.recipientId}:`, error?.message || error);
      if (error?.errorInfo?.code === 'messaging/registration-token-not-registered') {
        const userTokens = pushTokens.get(cancellationData.recipientId);
        if (userTokens) {
          userTokens.delete(tokenMeta.token);
          if (userTokens.size === 0) {
            pushTokens.delete(cancellationData.recipientId);
          }
        }
      }
    }
  }));
}

async function sendMessagePush(messageData) {
  if (!messaging) {
    return;
  }

  const tokens = getPushTokens(messageData.recipientId);
  if (!tokens.length) {
    return;
  }

  const safeContent = (messageData.content || '').toString();
  const truncated = safeContent.length > 120
      ? `${safeContent.substring(0, 117)}...`
      : safeContent;

  const title = messageData.senderName
      ? `${messageData.senderName} sent a message`
      : 'New message received';
  const body = truncated.isEmpty ? 'You have a new message.' : truncated;

  await Promise.all(tokens.map(async (tokenMeta) => {
    try {
      await messaging.send({
        token: tokenMeta.token,
        data: {
          type: 'chat_message',
          senderId: messageData.senderId || '',
          senderName: messageData.senderName || '',
          recipientId: messageData.recipientId || '',
          conversationId: messageData.conversationId || '',
          content: safeContent,
        },
        notification: {
          title,
          body
        },
        android: {
          priority: 'high',
          notification: {
            channelId: 'general-alerts',
            sound: 'default',
          }
        },
        apns: {
          headers: {
            'apns-push-type': 'alert'
          },
          payload: {
            aps: {
              alert: {
                title,
                body
              },
              sound: 'default'
            }
          }
        }
      });
    } catch (error) {
      console.error(`❌ Failed to send message push to ${messageData.recipientId}:`, error?.message || error);
      if (error?.errorInfo?.code === 'messaging/registration-token-not-registered') {
        const userTokens = pushTokens.get(messageData.recipientId);
        if (userTokens) {
          userTokens.delete(tokenMeta.token);
          if (userTokens.size === 0) {
            pushTokens.delete(messageData.recipientId);
          }
        }
      }
    }
  }));
}

// ============================================
// Socket.IO Connection Handling
// ============================================

io.on('connection', (socket) => {
  console.log('🔗 New connection:', socket.id);

  // User joins their room
  socket.on('join-room', (userData) => {
    socket.join(userData.userId);
    socket.userData = userData;
    connectedUsers.set(socket.id, userData);

    console.log(`👤 ${userData.username} (${userData.role}) joined`);

    // Send active calls to admin on connect
    if (userData.role === 'admin') {
      socket.emit('active-video-calls', Array.from(activeCalls.values()));
    }

    // Check if user was in any calls that are in reconnecting state
    activeCalls.forEach((call, callId) => {
      if (call.status === 'reconnecting') {
        const isTeacher = call.teacher.id === userData.userId;
        const isStudent = call.student.id === userData.userId;

        if (isTeacher || isStudent) {
          console.log(`✅ Call ${callId}: ${userData.role} reconnected, restoring call`);

          // Cancel grace period timer
          const timer = disconnectedCallTimers.get(callId);
          if (timer) {
            clearTimeout(timer);
            disconnectedCallTimers.delete(callId);
          }

          // Update socket ID and restore status to connected
          updateCallStatus(callId, 'connected',
            isTeacher ? { teacherSocketId: socket.id } : { studentSocketId: socket.id }
          );

          // Notify the other participant
          const otherSocketId = isTeacher ? call.student.socketId : call.teacher.socketId;
          if (otherSocketId) {
            io.to(otherSocketId).emit('peer-reconnected', {
              callId: callId,
              reconnectedUser: userData.role
            });
          }

          // Notify the reconnected user
          socket.emit('call-restored', {
            callId: callId,
            message: 'Your call has been restored'
          });
        }
      }
    });

    // Deliver any queued call offers once the user reconnects
    deliverPendingOffers(userData.userId, socket.id);
  });

  // ============================================
  // WebRTC Signaling Events (Teacher/Student)
  // ============================================

  socket.on('webrtc-offer', async (offerData) => {
    console.log('📞 Call offer from:', socket.userData?.username);

    if (offerData?.iceRestart) {
      const callId = offerData.callId;
      if (callId && activeCalls.has(callId)) {
        updateCallStatus(callId, 'reconnecting');
      }
      socket.to(offerData.recipientId).emit('webrtc-offer', offerData);
      return;
    }

    // Track the call
    if (!offerData.mediaMode && offerData.mode) {
      offerData.mediaMode = offerData.mode;
    }
    offerData.mediaMode = offerData.mediaMode || 'video';
    offerData.callerSocketId = socket.id;
    addActiveCall(offerData);

    const recipientOnline = isUserConnected(offerData.recipientId);

    if (!recipientOnline) {
      queuePendingOffer(offerData.recipientId, offerData);
    }

    sendCallInvitePush(offerData);

    // Forward to recipient (student) - will no-op if offline
    socket.to(offerData.recipientId).emit('webrtc-offer', offerData);

    // Also notify parent(s) if this is a student
    console.log('🔍 Starting parent lookup for student:', offerData.recipientId);
    try {
      const parentIds = await getParentIdsForStudent(offerData.recipientId);
      console.log('🔍 Parent IDs fetched:', parentIds);

      const call = activeCalls.get(offerData.callId);
      if (call) {
        call.parentIds = parentIds;
        if (offerData.recipientName) {
          call.student.name = offerData.recipientName;
        }
        if (offerData.callerName) {
          call.teacher.name = offerData.callerName;
        }
      }

      for (const parentId of parentIds) {
        const parentOnline = isUserConnected(parentId);
        const parentOfferData = {
          ...offerData,
          studentName: offerData.recipientName || 'Student',
          mediaMode: offerData.mediaMode
        };

        if (!parentOnline) {
          queuePendingOffer(parentId, parentOfferData);
          console.log(`📬 Queued call offer for parent ${parentId}`);
        } else {
          socket.to(parentId).emit('webrtc-offer', parentOfferData);
          console.log(`📞 Sent call offer to parent ${parentId}`);
        }

        // Also send push notification to parents
        sendCallInvitePush({ ...offerData, recipientId: parentId });
      }
    } catch (error) {
      console.error('❌ Error notifying parents:', error);
      console.error('❌ Error stack:', error.stack);
    }
    console.log('🔍 Parent notification process completed');
  });

  socket.on('webrtc-answer', async (answerData) => {
    console.log('📱 Call answer from:', socket.userData?.username);
    console.log('📱 Answer data:', { callId: answerData.callId, recipientId: answerData.recipientId });

    if (answerData?.iceRestart) {
      const callId = answerData.callId;
      if (callId && activeCalls.has(callId)) {
        updateCallStatus(callId, 'connected');
      }
      socket.to(answerData.recipientId).emit('webrtc-answer', answerData);
      return;
    }

    // Update call status
    const updatedCall = updateCallStatus(answerData.callId, 'connected', {
      studentSocketId: socket.id
    });
    console.log('📱 Call status updated:', updatedCall ? { id: updatedCall.id, status: updatedCall.status } : 'call not found');

    let createdCallSession = false;
    const answeredByStudent = socket.userData?.role === 'student';
    const activeCall = updatedCall || activeCalls.get(answerData.callId);

    if (answeredByStudent && activeCall) {
      const parentIds = (activeCall.parentIds && activeCall.parentIds.length > 0)
        ? activeCall.parentIds
        : await getParentIdsForStudent(activeCall.student?.id);

      activeCall.parentIds = parentIds || [];

      if ((parentIds || []).length > 0) {
        await createCallSessionDocument(
          answerData.callId,
          activeCall.teacher?.id,
          activeCall.teacher?.name || socket.userData?.callerName || 'Teacher',
          activeCall.student?.id,
          activeCall.student?.name || socket.userData?.username || 'Student',
          parentIds,
          'connected'
        );
        activeCall.hasCallSessionDoc = true;
        createdCallSession = true;
      }
    }

    // Update Firestore call_sessions status if document exists
    if (createdCallSession || activeCall?.hasCallSessionDoc) {
      await updateCallSessionStatus(answerData.callId, 'connected');
    }

    clearPendingOffer(socket.userData?.userId, answerData.callId);

    notifyParticipantsCallAnswered(activeCall, socket.userData?.userId);

    // Forward to caller
    socket.to(answerData.recipientId).emit('webrtc-answer', answerData);

    // Notify other devices of the answering participant to stop ringing
    if (socket.userData?.userId) {
      socket.to(socket.userData.userId).emit('incoming-call-cancelled', {
        callId: answerData.callId,
        answeredBy: socket.userData.userId,
        answeredAt: Date.now(),
        reason: 'answered-on-other-device'
      });
    }
  });

  socket.on('webrtc-ice-candidate', (iceData) => {
    // Forward ICE candidates
    socket.to(iceData.recipientId).emit('webrtc-ice-candidate', iceData);
  });

  socket.on('webrtc-ice-restart-request', (restartData = {}) => {
    console.log('♻️ ICE restart requested:', {
      callId: restartData.callId,
      from: socket.userData?.userId,
      to: restartData.recipientId
    });

    if (restartData.recipientId) {
      io.to(restartData.recipientId).emit('webrtc-ice-restart-request', {
        callId: restartData.callId,
        requesterId: socket.userData?.userId,
        requesterRole: socket.userData?.role,
        timestamp: Date.now()
      });
    }
  });

  socket.on('webrtc-grace-window', (graceData = {}) => {
    const durationMs = Number(graceData.durationMs) || 10000;
    const callId = graceData.callId;
    if (callId && activeCalls.has(callId)) {
      updateCallStatus(callId, 'reconnecting', {
        graceWindowUntil: Date.now() + durationMs
      });
    }
    if (graceData.recipientId) {
      io.to(graceData.recipientId).emit('webrtc-grace-window', {
        callId,
        durationMs,
        reason: graceData.reason || 'connection',
        from: socket.userData?.userId || socket.id
      });
    }
  });

  socket.on('webrtc-call-end', async (callData = {}) => {
    console.log('📴 Call end from:', socket.userData?.username);

    const actorId = socket.userData?.userId;
    const targetCallId = callData.callId;
    let removed = false;

    // Get call data before removing it so we can send FCM
    const call = targetCallId ? activeCalls.get(targetCallId) : null;

    if (targetCallId) {
      removed = activeCalls.has(targetCallId);
      removeActiveCall(targetCallId, actorId);
      removePendingOfferByCallId(targetCallId);
    }

    // If exact call ID not found, remove conflicting calls by participant IDs
    // This handles when teacher sends wrong call ID (FCM push sent inside removeConflictingCalls)
    if (!removed) {
      removeConflictingCalls(actorId, callData.recipientId, 'force-ended');
    }

    // Notify other participant via socket - use multiple methods for reliability
    const recipientIds = new Set();

    // Add recipientId from callData if provided
    if (callData.recipientId) {
      recipientIds.add(callData.recipientId);
    }

    // Add participants from call object if we found it
    if (call) {
      if (call.teacher?.id && call.teacher.id !== actorId) {
        recipientIds.add(call.teacher.id);
      }
      if (call.student?.id && call.student.id !== actorId) {
        recipientIds.add(call.student.id);
      }
      // Also notify parents
      if (Array.isArray(call.parentIds)) {
        call.parentIds.forEach(parentId => recipientIds.add(parentId));
      }
    }

    // Send call-end event to all identified recipients
    recipientIds.forEach(recipientId => {
      console.log(`📤 Notifying ${recipientId} that call ${targetCallId} ended`);
      io.to(recipientId).emit('webrtc-call-end', callData);
    });

    // Send FCM push notification if we found the exact call
    if (call && call.student?.id && actorId === call.teacher?.id) {
      sendCallCancellationPush({
        recipientId: call.student.id,
        callId: targetCallId,
        callerId: call.teacher.id,
        callerName: call.teacher.name || 'Teacher',
      });
    }
  });

  socket.on('webrtc-call-rejected', async (rejectData) => {
    const rejectingUser = socket.userData?.userId;
    const call = rejectData.callId ? activeCalls.get(rejectData.callId) : null;

    if (call && call.status === 'connected') {
      console.log('🚫 Ignoring call rejection after connection established:', {
        callId: rejectData.callId,
        rejectingUser,
        recipientId: rejectData.recipientId,
        reason: rejectData.reason || 'unspecified'
      });
      return;
    }

    console.log('❌ Call rejected:', {
      callId: rejectData.callId,
      from: rejectingUser,
      to: rejectData.recipientId,
      reason: rejectData.reason || 'unspecified'
    });

    removeActiveCall(rejectData.callId, 'rejected');
    removePendingOfferByCallId(rejectData.callId);

    // Delete Firestore call_sessions document
    await deleteCallSessionDocument(rejectData.callId);

    // Notify caller with extra metadata
    socket.to(rejectData.recipientId).emit('webrtc-call-rejected', {
      ...rejectData,
      rejectedBy: rejectingUser
    });
  });

  socket.on('webrtc-screen-share', (screenData = {}) => {
    console.log('🖥️ Screen share update:', {
      callId: screenData.callId,
      sender: socket.userData?.username,
      isSharing: screenData.isSharing,
      target: screenData.recipientId
    });

    if (screenData.recipientId) {
      socket.to(screenData.recipientId).emit('webrtc-screen-share', screenData);
    }

    const call = screenData.callId ? activeCalls.get(screenData.callId) : null;
    if (call) {
      call.isScreenSharing = screenData.isSharing;
      call.screenShareBy = socket.userData?.userId || socket.id;

      broadcastToAdmins('admin-screen-share-updated', {
        callId: screenData.callId,
        isSharing: screenData.isSharing,
        sharedBy: socket.userData?.userId || socket.id,
        sharedByName: socket.userData?.username || 'Unknown'
      });
    }
  });

  socket.on('video-upgrade-request', (upgradeData = {}) => {
    const targetId = upgradeData.recipientId;
    if (!targetId) {
      return;
    }

    io.to(targetId).emit('video-upgrade-request', {
      callId: upgradeData.callId,
      enable: upgradeData.enable,
      mediaMode: upgradeData.mediaMode,
      requesterId: socket.userData?.userId,
      requesterRole: socket.userData?.role,
      timestamp: Date.now()
    });
  });

  // ============================================
  // Live Transcription (STT) Events
  // ============================================

  // Transcribe audio chunk
  socket.on('stt:transcribe-audio', async (audioData, callback) => {
    if (!sttClient) {
      const error = { success: false, error: 'STT service not available' };
      if (callback) callback(error);
      return;
    }

    try {
      const {
        audioBase64,
        languageCode = 'en-US',
        callId,
        participantType = 'teacher'
      } = audioData;

      if (!audioBase64) {
        const error = { success: false, error: 'No audio data provided' };
        if (callback) callback(error);
        return;
      }

      console.log(`🎤 STT request from ${socket.userData?.username} (${participantType})`);

      // Google Cloud STT request
      const request = {
        audio: { content: audioBase64 },
        config: {
          encoding: 'WEBM_OPUS',
          sampleRateHertz: 48000,
          languageCode: languageCode,
          enableAutomaticPunctuation: true,
          model: 'latest_short',
          useEnhanced: true,
          maxAlternatives: 1
        }
      };

      const [response] = await sttClient.recognize(request);

      if (!response.results || response.results.length === 0) {
        const result = {
          success: true,
          transcript: '',
          confidence: 0,
          participantType,
          message: 'No speech detected'
        };
        if (callback) callback(result);
        return;
      }

      const transcription = response.results[0]?.alternatives[0];
      const result = {
        success: true,
        transcript: transcription?.transcript || '',
        confidence: transcription?.confidence || 0,
        participantType,
        callId,
        timestamp: new Date().toISOString()
      };

      console.log(`✅ STT result: "${result.transcript}" (confidence: ${result.confidence.toFixed(2)})`);

      if (callback) callback(result);
    } catch (error) {
      console.error('❌ STT error:', error?.message || error);
      const result = {
        success: false,
        error: error?.message || 'Transcription failed',
        participantType: audioData.participantType
      };
      if (callback) callback(result);
    }
  });

  // Get STT service status
  socket.on('stt:get-status', (data, callback) => {
    const status = {
      available: sttClient !== null,
      initialized: sttClient !== null,
      message: sttClient ? 'STT service ready' : 'STT service not configured'
    };
    if (callback) callback(status);
  });

  // ============================================
  // Classroom Interaction Events
  // ============================================

  socket.on('student-raise-hand', (handData = {}, callback) => {
    console.log('✋ Student raise hand event:', {
      student: socket.userData?.username,
      callId: handData.callId,
      isRaised: handData.isRaised
    });

    const call = handData.callId ? activeCalls.get(handData.callId) : null;
    if (!call) {
      console.warn('✋ No active call found for raise hand:', handData.callId);
      if (typeof callback === 'function') {
        callback({ error: 'call-not-found' });
      }
      return;
    }

    const payload = {
      callId: handData.callId,
      studentId: handData.studentId || socket.userData?.userId,
      studentName: handData.studentName || socket.userData?.username || 'Student',
      isRaised: handData.isRaised !== false,
      timestamp: handData.timestamp || Date.now()
    };

    io.to(call.teacher.id).emit('student-raise-hand', payload);
    broadcastToAdmins('admin-student-raise-hand', {
      callId: handData.callId,
      studentId: payload.studentId,
      studentName: payload.studentName,
      isRaised: payload.isRaised,
      timestamp: payload.timestamp
    });

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  socket.on('hand-acknowledged', (data = {}) => {
    console.log('✋ Hand acknowledged by teacher:', {
      teacher: socket.userData?.username,
      callId: data.callId,
      studentId: data.studentId
    });

    if (!data.studentId) {
      console.warn('✋ Hand acknowledgement missing studentId');
      return;
    }

    const payload = {
      callId: data.callId,
      studentId: data.studentId,
      acknowledgedBy: socket.userData?.userId || 'teacher',
      acknowledgedAt: Date.now()
    };

    io.to(data.studentId).emit('hand-acknowledged', payload);
    broadcastToAdmins('admin-hand-acknowledged', payload);
  });

  // ============================================
  // Admin Monitoring Events
  // ============================================

  socket.on('admin-get-active-calls', () => {
    console.log('📊 Admin requesting active calls');
    socket.emit('active-video-calls', Array.from(activeCalls.values()));
  });

  socket.on('admin-join-call', (joinRequest) => {
    console.log('👮 Admin join request:', joinRequest.callId, joinRequest.mode);
    
    const call = activeCalls.get(joinRequest.callId);
    if (!call) {
      socket.emit('admin-join-denied', {
        callId: joinRequest.callId,
        reason: 'Call not found'
      });
      return;
    }

    // Auto-approve admin joins
    socket.emit('admin-join-approved', {
      callId: joinRequest.callId,
      mode: joinRequest.mode,
      participants: {
        teacher: call.teacher,
        student: call.student
      },
      approved: true,
      timestamp: new Date().toISOString()
    });
    
    // Track admin in call
    call.adminParticipants.push({
      adminId: socket.userData?.userId || socket.id,
      mode: joinRequest.mode,
      joinedAt: new Date().toISOString()
    });
    
    console.log(`✅ Admin joined call ${joinRequest.callId}`);
  });

  socket.on('admin-terminate-call', (terminateData) => {
    console.log('🛑 Admin terminating call:', terminateData.callId);
    
    const call = activeCalls.get(terminateData.callId);
    if (call) {
      // Notify both participants
      [call.teacher.socketId, call.student.socketId].forEach(socketId => {
        if (socketId) {
          io.to(socketId).emit('webrtc-call-end', {
            callId: terminateData.callId,
            reason: terminateData.reason,
            terminatedByAdmin: true
          });
        }
      });
      
      removeActiveCall(terminateData.callId, 'admin');
      
      socket.emit('call-terminated', {
        callId: terminateData.callId,
        success: true
      });
    }
  });

  // Admin WebRTC signaling (for joining calls)
  socket.on('admin-webrtc-offer', (data) => {
    if (data.targetId) {
      socket.to(data.targetId).emit('admin-webrtc-offer', data);
    }
  });

  socket.on('admin-webrtc-answer', (data) => {
    if (data.targetId) {
      socket.to(data.targetId).emit('admin-webrtc-answer', data);
    }
  });

  socket.on('admin-ice-candidate', (data) => {
    if (data.targetId) {
      socket.to(data.targetId).emit('admin-ice-candidate', data);
    }
  });

  // ============================================
  // Disconnection Handling with Grace Period
  // ============================================

  socket.on('disconnect', () => {
    console.log('❌ Disconnected:', socket.id, socket.userData?.username);

    const user = connectedUsers.get(socket.id);
    connectedUsers.delete(socket.id);

    // Check if user was in any calls
    activeCalls.forEach((call, callId) => {
      if (call.teacher.socketId === socket.id || call.student.socketId === socket.id) {
        const isTeacherDisconnecting = call.teacher.socketId === socket.id;
        const participantRole = isTeacherDisconnecting ? 'teacher' : 'student';

        // Only apply grace period for connected calls (not pending)
        if (call.status === 'connected') {
          console.log(`⏳ Call ${callId}: ${participantRole} disconnected, starting ${RECONNECTION_GRACE_PERIOD/1000}s grace period`);

          // Mark call as reconnecting
          updateCallStatus(callId, 'reconnecting');

          // Notify the other participant that peer is reconnecting
          const otherSocketId = isTeacherDisconnecting
            ? call.student.socketId
            : call.teacher.socketId;

          if (otherSocketId) {
            io.to(otherSocketId).emit('webrtc-grace-window', {
              callId: callId,
              durationMs: RECONNECTION_GRACE_PERIOD,
              reason: 'peer_disconnected'
            });
          }

          // Set timer to end call if user doesn't reconnect
          const existingTimer = disconnectedCallTimers.get(callId);
          if (existingTimer) {
            clearTimeout(existingTimer);
          }

          const timer = setTimeout(() => {
            disconnectedCallTimers.delete(callId);
            const currentCall = activeCalls.get(callId);

            // Only end if still in reconnecting state (not reconnected)
            if (currentCall && currentCall.status === 'reconnecting') {
              console.log(`⏰ Call ${callId}: Grace period expired, ending call`);

              // Notify the other participant
              if (otherSocketId) {
                io.to(otherSocketId).emit('webrtc-call-end', {
                  callId: callId,
                  reason: 'Reconnection timeout'
                });
              }

              // Send FCM push to student when teacher doesn't reconnect
              if (isTeacherDisconnecting && call.student?.id) {
                sendCallCancellationPush({
                  recipientId: call.student.id,
                  callId: callId,
                  callerId: call.teacher.id,
                  callerName: call.teacher.name || 'Teacher',
                });
              }

              removeActiveCall(callId, user?.userId);
            } else if (currentCall) {
              console.log(`✅ Call ${callId}: User reconnected, grace period cancelled`);
            }
          }, RECONNECTION_GRACE_PERIOD);

          disconnectedCallTimers.set(callId, timer);
        } else {
          // For pending calls, end immediately (no grace period needed)
          console.log(`📴 Ending pending call ${callId} due to disconnect`);

          const otherSocketId = isTeacherDisconnecting
            ? call.student.socketId
            : call.teacher.socketId;

          if (otherSocketId) {
            io.to(otherSocketId).emit('webrtc-call-end', {
              callId: callId,
              reason: 'Participant disconnected'
            });
          }

          if (isTeacherDisconnecting && call.student?.id) {
            sendCallCancellationPush({
              recipientId: call.student.id,
              callId: callId,
              callerId: call.teacher.id,
              callerName: call.teacher.name || 'Teacher',
            });
          }

          removeActiveCall(callId, user?.userId);
        }
      }
    });
  });
});

// ============================================
// Periodic Cleanup
// ============================================

// Run cleanup every 30 seconds
setInterval(cleanupStaleCalls, 30 * 1000);

// ============================================
// Start Server
// ============================================

server.listen(PORT, () => {
  console.log(`✅ Server running on port ${PORT}`);
  console.log(`📡 WebRTC Signaling: READY`);
  console.log(`👮 Admin Monitoring: ENABLED`);
  console.log(`🏥 Health Check: http://localhost:${PORT}/health`);
  console.log(`🧹 Stale call cleanup: Every 30 seconds`);

  // Run initial cleanup on startup to remove any stale calls from previous run
  cleanupStaleCalls();
});
function notifyParticipantsCallAnswered(call, answeredBy) {
  if (!call) {
    return;
  }

  const payload = {
    callId: call.id,
    answeredBy,
    reason: 'answered-on-other-device'
  };

  const targetIds = new Set();

  if (call.student?.id && call.student.id !== answeredBy) {
    targetIds.add(call.student.id);
  }

  if (Array.isArray(call.parentIds)) {
    call.parentIds.forEach(parentId => {
      if (parentId && parentId !== answeredBy) {
        targetIds.add(parentId);
      }
    });
  }

  targetIds.forEach((targetId) => {
    io.to(targetId).emit('incoming-call-cancelled', payload);
  });
}
