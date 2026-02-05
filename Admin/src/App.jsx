import React, { useState, useEffect, useCallback } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Box, ThemeProvider, CssBaseline, Button, Typography } from '@mui/material';
import WifiOffIcon from '@mui/icons-material/WifiOff';
import { modernTheme } from './theme/modernTheme.js';
import ModernLogin from './pages/ModernLogin.jsx';
import ModernDashboard from './pages/ModernDashboard.jsx';
import ModernUsers from './pages/ModernUsers.jsx';
import ModernMessages from './pages/ModernMessages.jsx';
import ModernPatternReports from './pages/ModernPatternReports.jsx';
import ModernSettings from './pages/ModernSettings.jsx';
import Monitoring from './pages/Monitoring.jsx';
import PatternAlerts from './pages/PatternAlerts.jsx';
import CallLogs from './pages/CallLogs.jsx';
import ModernLayout from './components/ModernLayout.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import TitleBar from './components/TitleBar.jsx';
import { API_BASE_URL, SOCKET_URL } from './config/environment.js';
import {
  initializeAppConfig,
  getAppConfig,
  onAppConfigChange,
  disposeAppConfig
} from './services/AppConfigService.js';
import { CacheProvider } from './contexts/CacheContext.jsx';
import { SettingsProvider, useSettings } from './contexts/SettingsContext.jsx';
import { CallProvider } from './contexts/CallContext.jsx';
import IncomingCallModal from './components/calls/IncomingCallModal.jsx';
import ActiveCallInterface from './components/calls/ActiveCallInterface.jsx';
import CallWaitingNotification from './components/calls/CallWaitingNotification.jsx';
import { io } from 'socket.io-client';
import { signInAnonymously, signInWithEmailAndPassword, signOut, onAuthStateChanged } from 'firebase/auth';
import { auth } from './config/firebase';
// Legacy inline ApiClient class - should be removed and replaced with service
class LegacyApiClient {
  constructor(baseURL = API_BASE_URL) {
    this.baseURL = baseURL;
    this.token = null;
    this.loadToken();
  }

  setBaseURL(baseURL) {
    if (!baseURL) {
      return;
    }
    this.baseURL = baseURL;
  }

  // Token management
  loadToken() {
    this.token = localStorage.getItem('auth_token');
  }

  saveToken(token) {
    this.token = token;
    localStorage.setItem('auth_token', token);
  }

  clearToken() {
    this.token = null;
    localStorage.removeItem('auth_token');
  }

  // Get authorization headers
  getAuthHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    return headers;
  }

  // Handle API responses
  async handleResponse(response) {
    const responseText = await response.text();
    console.log('📡 Raw response:', responseText);
    
    let data;
    try {
      data = JSON.parse(responseText);
    } catch (parseError) {
      console.error('Failed to parse response as JSON:', parseError);
      throw new Error(`Invalid JSON response: ${responseText.substring(0, 200)}`);
    }
    
    if (!response.ok) {
      if (response.status === 401) {
        this.clearToken();
        throw new Error('Authentication failed');
      }
      throw new Error(data.message || `HTTP ${response.status}: ${response.statusText}`);
    }
    
    return data;
  }

  // Authentication with hybrid system
  async login(email, password) {
    try {
      console.log('🔐 Attempting login with:', email);
      console.log('🔗 Login URL:', `${this.baseURL}/auth/login`);
      
      const response = await fetch(`${this.baseURL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      
      console.log('📡 Login response status:', response.status);
      console.log('📡 Login response headers:', Object.fromEntries(response.headers.entries()));
      
      const data = await this.handleResponse(response);
      console.log('📊 Login response data:', data);
      
      if (data && data.success && data.token) {
        this.saveToken(data.token);
        return data;
      }
      
      throw new Error(data?.message || 'Login failed - no token received');
    } catch (error) {
      console.error('❌ Login error:', error);
      throw error;
    }
  }

  async getCurrentUser() {
    try {
      const response = await fetch(`${this.baseURL}/auth/me`, {
        headers: this.getAuthHeaders()
      });
      return await this.handleResponse(response);
    } catch (error) {
      console.error('Get current user error:', error);
      throw error;
    }
  }

  // User management
  async getUsers() {
    try {
      const response = await fetch(`${this.baseURL}/users`, {
        headers: this.getAuthHeaders()
      });
      return await this.handleResponse(response);
    } catch (error) {
      console.error('Get users error:', error);
      throw error;
    }
  }

  async createUser(userData) {
    try {
      console.log('📡 Creating user with data:', userData);
      console.log('📡 API endpoint:', `${this.baseURL}/users`);
      console.log('📡 Headers:', this.getAuthHeaders());
      
      const response = await fetch(`${this.baseURL}/users`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(userData)
      });
      
      console.log('📡 Response status:', response.status);
      console.log('📡 Response headers:', Object.fromEntries(response.headers.entries()));
      
      // Log response text for debugging before parsing
      const responseText = await response.text();
      console.log('📡 Response text:', responseText);
      
      let responseData;
      try {
        responseData = JSON.parse(responseText);
      } catch (parseError) {
        console.error('Failed to parse response as JSON:', parseError);
        throw new Error(`Invalid JSON response: ${responseText.substring(0, 200)}`);
      }
      
      if (!response.ok) {
        if (response.status === 401) {
          this.clearToken();
          throw new Error('Authentication failed');
        }
        throw new Error(responseData.message || `HTTP ${response.status}: ${response.statusText}`);
      }
      
      return responseData;
    } catch (error) {
      console.error('Create user error:', error);
      throw error;
    }
  }

  async updateUser(userId, updates) {
    try {
      const response = await fetch(`${this.baseURL}/users/${userId}`, {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(updates)
      });
      return await this.handleResponse(response);
    } catch (error) {
      console.error('Update user error:', error);
      throw error;
    }
  }

  async deleteUser(userId) {
    try {
      const response = await fetch(`${this.baseURL}/users/${userId}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      });
      return await this.handleResponse(response);
    } catch (error) {
      console.error('Delete user error:', error);
      throw error;
    }
  }

  async assignStudent(teacherId, studentId) {
    try {
      const response = await fetch(`${this.baseURL}/users/assign`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ teacherId, studentId })
      });
      return await this.handleResponse(response);
    } catch (error) {
      console.error('Assign student error:', error);
      throw error;
    }
  }

  async unassignStudent(teacherId, studentId) {
    try {
      const response = await fetch(`${this.baseURL}/users/unassign`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ teacherId, studentId })
      });
      return await this.handleResponse(response);
    } catch (error) {
      console.error('Unassign student error:', error);
      throw error;
    }
  }

  // Messages
  async getMessages() {
    try {
      const response = await fetch(`${this.baseURL}/messages`, {
        headers: this.getAuthHeaders()
      });
      return await this.handleResponse(response);
    } catch (error) {
      console.error('Get messages error:', error);
      throw error;
    }
  }

  async getFlaggedMessages() {
    try {
      const response = await fetch(`${this.baseURL}/messages/flagged`, {
        headers: this.getAuthHeaders()
      });
      return await this.handleResponse(response);
    } catch (error) {
      console.error('Get flagged messages error:', error);
      throw error;
    }
  }


  // Statistics
  async getUserStats() {
    try {
      const response = await fetch(`${this.baseURL}/users/stats/overview`, {
        headers: this.getAuthHeaders()
      });
      return await this.handleResponse(response);
    } catch (error) {
      console.error('Get user stats error:', error);
      throw error;
    }
  }

  async getMessageStats() {
    try {
      const response = await fetch(`${this.baseURL}/messages/stats/overview`, {
        headers: this.getAuthHeaders()
      });
      return await this.handleResponse(response);
    } catch (error) {
      console.error('Get message stats error:', error);
      throw error;
    }
  }


  // Activity
  async getRecentActivity(limit = 10) {
    try {
      const response = await fetch(`${this.baseURL}/activity/recent?limit=${limit}`, {
        headers: this.getAuthHeaders()
      });
      return await this.handleResponse(response);
    } catch (error) {
      console.error('Get recent activity error:', error);
      throw error;
    }
  }

  // Student Activity Tracking
  async getStudentActivity(studentId, days = 7) {
    try {
      const response = await fetch(`${this.baseURL}/activity/student/${studentId}?days=${days}`, {
        headers: this.getAuthHeaders()
      });
      return await this.handleResponse(response);
    } catch (error) {
      console.error('Get student activity error:', error);
      throw error;
    }
  }

  async getStudentsOverview(days = 7) {
    try {
      const response = await fetch(`${this.baseURL}/activity/students/overview?days=${days}`, {
        headers: this.getAuthHeaders()
      });
      return await this.handleResponse(response);
    } catch (error) {
      console.error('Get students overview error:', error);
      throw error;
    }
  }

  // Call statistics
  async getCallStats() {
    try {
      const response = await fetch(`${this.baseURL}/calls/stats/overview`, {
        headers: this.getAuthHeaders()
      });
      return await this.handleResponse(response);
    } catch (error) {
      console.error('Get call stats error:', error);
      return {
        totalCalls: 0,
        activeCalls: 0,
        callsToday: 0,
        averageCallDuration: '0 min'
      };
    }
  }
}

class SocketManager {
  constructor() {
    this.socket = null;
    this.eventHandlers = new Map();
    this.connected = false;
    this.userId = null;
  }

  connect(baseUrl, userData) {
    if (this.socket) {
      this.disconnect();
    }

    try {
      this.socket = io(baseUrl, {
        transports: ['websocket', 'polling'],
        autoConnect: true,
        forceNew: true
      });

      // Remember the logical user id so other modules can reference it later
      this.userId = userData?.userId || null;

      this.socket.on('connect', () => {
        console.log('✅ Admin Socket connected:', this.socket.id);
        this.connected = true;
        
        // Join user's room
        this.socket.emit('join-room', userData);
        
        this.emit('connected');
      });

      this.socket.on('disconnect', () => {
        console.log('❌ Admin Socket disconnected');
        this.connected = false;
        this.emit('disconnected');
      });

      // Listen for incoming messages
      this.socket.on('receive-message', (messageData) => {
        console.log('📨 Admin received message:', messageData);
        this.emit('message-received', messageData);
      });

      // Listen for AI alerts
      this.socket.on('ai-alert', (alertData) => {
        console.log('🚨 Admin AI Alert:', alertData);
        this.emit('ai-alert', alertData);
      });

      // Video call monitoring events
      this.socket.on('admin-call-started', (callData) => {
        console.log('📺 Admin: Call started notification:', callData);
        this.emit('admin-call-started', callData);
      });

      this.socket.on('admin-call-ended', (callData) => {
        console.log('📺 Admin: Call ended notification:', callData);
        this.emit('admin-call-ended', callData);
      });

      this.socket.on('admin-call-pending', (callData) => {
        console.log('📺 Admin: Call pending notification:', callData);
        this.emit('admin-call-pending', callData);
      });

      this.socket.on('active-video-calls', (calls) => {
        console.log('📺 Admin: Active calls list received:', calls);
        this.emit('active-video-calls', calls);
      });

      // Admin intervention responses
      this.socket.on('admin-join-approved', (joinData) => {
        console.log('✅ Admin: Join request approved:', joinData);
        this.emit('admin-join-approved', joinData);
      });

      this.socket.on('admin-join-denied', (denyData) => {
        console.log('❌ Admin: Join request denied:', denyData);
        this.emit('admin-join-denied', denyData);
      });

      this.socket.on('call-terminated', (terminationData) => {
        console.log('🚫 Admin: Call terminated:', terminationData);
        this.emit('call-terminated', terminationData);
      });

      // WebRTC signaling for admin intervention
      this.socket.on('admin-webrtc-offer', (offerData) => {
        console.log('📞 Admin: WebRTC offer received:', offerData);
        this.emit('admin-webrtc-offer', offerData);
      });

      this.socket.on('admin-webrtc-answer', (answerData) => {
        console.log('📞 Admin: WebRTC answer received:', answerData);
        this.emit('admin-webrtc-answer', answerData);
      });

      this.socket.on('admin-ice-candidate', (candidateData) => {
        console.log('🧊 Admin: ICE candidate received:', candidateData);
        this.emit('admin-ice-candidate', candidateData);
      });

      this.socket.on('connect_error', (error) => {
        console.error('Admin Socket connection error:', error);
        this.emit('connection-error', error);
      });

    } catch (error) {
      console.error('Failed to initialize admin socket:', error);
    }
  }

  on(event, handler) {
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, []);
    }
    this.eventHandlers.get(event).push(handler);
  }

  off(event, handler) {
    if (this.eventHandlers.has(event)) {
      const handlers = this.eventHandlers.get(event);
      const index = handlers.indexOf(handler);
      if (index > -1) {
        handlers.splice(index, 1);
      }
    }
  }

  // Emit event to handlers
  emit(event, data) {
    if (this.eventHandlers.has(event)) {
      this.eventHandlers.get(event).forEach(handler => {
        try {
          handler(data);
        } catch (error) {
          console.error(`Error in ${event} handler:`, error);
        }
      });
    }
  }

  // Admin video call intervention methods
  requestActiveCalls() {
    if (this.socket && this.connected) {
      console.log('📺 Admin: Requesting active calls list');
      this.socket.emit('admin-get-active-calls');
    }
  }

  joinCall(callId, mode = 'observer') {
    if (this.socket && this.connected) {
      console.log(`📺 Admin: Requesting to join call ${callId} in ${mode} mode`);
      this.socket.emit('admin-join-call', {
        callId,
        mode,
        timestamp: new Date().toISOString()
      });
    }
  }

  terminateCall(callId, reason = 'Admin intervention') {
    if (this.socket && this.connected) {
      console.log(`🚫 Admin: Terminating call ${callId} - Reason: ${reason}`);
      this.socket.emit('admin-terminate-call', {
        callId,
        reason,
        timestamp: new Date().toISOString()
      });
    }
  }

  // WebRTC signaling methods for admin intervention
  sendWebRTCOffer(callId, offer, targetId) {
    if (this.socket && this.connected) {
      console.log(`📞 Admin: Sending WebRTC offer for call ${callId}`);
      this.socket.emit('admin-webrtc-offer', {
        callId,
        offer,
        targetId,
        from: 'admin'
      });
    }
  }

  sendWebRTCAnswer(callId, answer, targetId) {
    if (this.socket && this.connected) {
      console.log(`📞 Admin: Sending WebRTC answer for call ${callId}`);
      this.socket.emit('admin-webrtc-answer', {
        callId,
        answer,
        targetId,
        from: 'admin'
      });
    }
  }

  sendICECandidate(callId, candidate, targetId) {
    if (this.socket && this.connected) {
      this.socket.emit('admin-ice-candidate', {
        callId,
        candidate,
        targetId,
        from: 'admin'
      });
    }
  }

  sendMessage(messageData) {
    if (this.socket && this.connected) {
      this.socket.emit('send-message', messageData);
      console.log('📤 Admin sent message via socket:', messageData);
    } else {
      console.error('Admin Socket not connected, cannot send message');
    }
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.connected = false;
    this.userId = null;
    this.eventHandlers.clear();
    console.log('Admin Socket disconnected');
  }
}

const apiClient = new LegacyApiClient();
const socketManager = new SocketManager();


function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [configReady, setConfigReady] = useState(false);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  // Network connectivity check function - can be called from Retry button
  const checkConnectivity = useCallback(async () => {
    // First check browser's online status
    if (!navigator.onLine) {
      console.log('🌐 Network: Offline (navigator.onLine = false)');
      setIsOffline(true);
      return;
    }

    try {
      // Try to fetch a small resource to verify actual internet connectivity
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);

      // Use a timestamp to prevent caching
      await fetch(`https://www.gstatic.com/generate_204?_=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal
      });

      clearTimeout(timeoutId);
      console.log('🌐 Network: Online (connectivity check passed)');
      setIsOffline(false);
    } catch (error) {
      console.log('🌐 Network: Offline (connectivity check failed):', error.message);
      setIsOffline(true);
    }
  }, []);

  // Network connectivity detection - checks actual internet connectivity
  useEffect(() => {
    let checkInterval = null;

    // Check immediately on mount
    checkConnectivity();

    // Listen for browser online/offline events
    const handleOnline = () => {
      console.log('🌐 Network: Browser online event');
      checkConnectivity();
    };

    const handleOffline = () => {
      console.log('🌐 Network: Browser offline event');
      setIsOffline(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Check connectivity every 3 seconds for faster detection
    checkInterval = setInterval(checkConnectivity, 3000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (checkInterval) {
        clearInterval(checkInterval);
      }
    };
  }, [checkConnectivity]);

  // Debug routing
  console.log('🚀 App component rendered, isAuthenticated:', isAuthenticated);

  const AUTH_TIMEOUT_MS = 5000; // 5 second timeout for auth verification

  const withTimeout = (promise, ms) => {
    return Promise.race([
      promise,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Network request timed out')), ms)
      )
    ]);
  };

  async function verifyToken() {
    try {
      // Check if Firebase user is already authenticated
      return new Promise((resolve) => {
        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
          unsubscribe(); // Clean up listener

          if (firebaseUser) {
            try {
              // User is signed in, verify they're an admin with timeout
              console.log('🔍 Verifying existing Firebase user:', firebaseUser.uid);
              const UserService = (await import('./services/UserService.js')).default;
              const userDoc = await withTimeout(
                UserService.getUserById(firebaseUser.uid),
                AUTH_TIMEOUT_MS
              );
              console.log('📄 Verification result:', userDoc);

              if (userDoc.success && userDoc.user && userDoc.user.role === 'admin') {
                const adminUser = {
                  id: firebaseUser.uid,
                  email: firebaseUser.email,
                  name: userDoc.user.name || firebaseUser.displayName || firebaseUser.email?.split('@')[0],
                  role: userDoc.user.role
                };

                console.log('✅ Admin user verified on startup:', adminUser);

                // Cache user data for offline use
                try {
                  localStorage.setItem('cached_admin_user', JSON.stringify(adminUser));
                } catch (e) {
                  console.warn('Failed to cache admin user data:', e);
                }

                // Get and save current ID token
                const idToken = await firebaseUser.getIdToken();
                localStorage.setItem('auth_token', idToken);
                apiClient.saveToken(idToken);
                console.log('🔑 Auth token restored on startup');

                setUser(adminUser);
                setIsAuthenticated(true);

                // Set admin online status (non-blocking)
                UserService.setUserOnlineStatus(firebaseUser.uid, true).catch((err) => {
                  console.warn('Failed to set online status (offline?):', err.message);
                });

                connectSocket(adminUser);

                // Set up token refresh
                setupTokenRefresh(firebaseUser);

                // Expand window since user is already logged in
                if (window.electronAPI && window.electronAPI.expandWindowForLoggedInUser) {
                  await window.electronAPI.expandWindowForLoggedInUser();
                }
              } else {
                console.warn('User not admin or not found in database:', userDoc);
                await signOut(auth);
              }
            } catch (error) {
              // If we timeout or fail to verify, check for cached user data
              console.warn('Error verifying user role (offline?):', error.message);

              // Try to use cached user data from localStorage
              const cachedUser = localStorage.getItem('cached_admin_user');
              if (cachedUser) {
                try {
                  const userData = JSON.parse(cachedUser);
                  if (userData.role === 'admin' && userData.id === firebaseUser.uid) {
                    console.log('Using cached admin user data for offline mode');
                    setUser(userData);
                    setIsAuthenticated(true);
                    // Don't connect socket when offline
                  } else {
                    await signOut(auth);
                  }
                } catch (parseError) {
                  console.warn('Failed to parse cached user:', parseError);
                  await signOut(auth);
                }
              } else {
                // No cached data, can't verify - sign out
                await signOut(auth);
              }
            }
          } else {
            console.log('No Firebase user found');
          }

          setLoading(false);
          resolve();
        });
      });
    } catch (error) {
      console.error('Token verification failed:', error);
      setLoading(false);
    }
  }

  useEffect(() => {
    let isMounted = true;
    let unsubscribeConfig = null;

    const applyConfig = (config) => {
      if (!isMounted) {
        return;
      }

      if (config?.apiBaseUrl) {
        apiClient.setBaseURL(config.apiBaseUrl);
      }
    };

    const initializeApp = async () => {
      try {
        const config = await initializeAppConfig();
        if (!isMounted) {
          return;
        }

        applyConfig(config);
        unsubscribeConfig = onAppConfigChange(applyConfig);
      } catch (error) {
        console.error('Failed to initialise admin app config:', error);
      } finally {
        if (isMounted) {
          setConfigReady(true);
          await verifyToken();
        }
      }
    };

    initializeApp();

    return () => {
      isMounted = false;
      if (unsubscribeConfig) {
        unsubscribeConfig();
      }
      disposeAppConfig();
    };
  }, []);

  const connectSocket = (userData) => {
    const { socketUrl } = getAppConfig();
    const resolvedSocketUrl = socketUrl || SOCKET_URL;

    // Connect real Socket.IO
    socketManager.connect(resolvedSocketUrl, {
      userId: userData.id,
      name: userData.name,
      role: userData.role,
      email: userData.email
    });
    
    console.log('Socket connected for admin user:', userData.name, 'via', resolvedSocketUrl);
    
    // Set up real socket event listeners
    socketManager.on('message-received', (messageData) => {
      console.log('Admin received message:', messageData);
      // Trigger message refresh in UI
      window.dispatchEvent(new CustomEvent('message-received', { detail: messageData }));
    });
    
    socketManager.on('ai-alert', (alertData) => {
      console.log('🚨 AI Alert received:', alertData);
      
      // Show notification to admin
      if (window.electronAPI && window.electronAPI.showNotification) {
        window.electronAPI.showNotification({
          title: 'Inappropriate Content Detected',
          body: `${alertData.message.senderName}: ${alertData.detectedPatterns.map(p => p.type).join(', ')}`,
          urgent: alertData.severity === 'high'
        });
      }
      
      // Trigger a custom event for components to handle
      window.dispatchEvent(new CustomEvent('ai-alert', { detail: alertData }));
    });
    
    
    socketManager.on('connected', () => {
      console.log('✅ Admin Socket.IO connected successfully');
    });

    socketManager.on('connection-error', (error) => {
      console.error('❌ Admin Socket.IO connection error:', error);
    });
  };

  // Token refresh mechanism
  const setupTokenRefresh = (firebaseUser) => {
    // Refresh token every 30 minutes (Firebase tokens expire after 1 hour)
    const refreshInterval = setInterval(async () => {
      try {
        if (firebaseUser) {
          const newToken = await firebaseUser.getIdToken(true); // Force refresh
          localStorage.setItem('auth_token', newToken);
          apiClient.saveToken(newToken);
          console.log('🔄 Auth token refreshed');
        }
      } catch (error) {
        console.error('❌ Token refresh failed:', error);
        // If token refresh fails, logout user
        handleLogout();
      }
    }, 30 * 60 * 1000); // 30 minutes

    // Store interval ID to clear on logout
    window.tokenRefreshInterval = refreshInterval;
  };

  const handleLogin = async (email, password) => {
    try {
      // Authenticate with Firebase for Firestore access
      const firebaseUser = await signInWithEmailAndPassword(auth, email, password);
      console.log('✅ Firebase authentication successful for admin');

      // Get Firebase ID token for API authentication
      const idToken = await firebaseUser.user.getIdToken();
      console.log('🔑 Firebase ID token obtained');
      
      // Save token for API calls
      localStorage.setItem('auth_token', idToken);
      apiClient.saveToken(idToken);

      // Check if user is admin by checking their role in Firestore
      try {
        const UserService = (await import('./services/UserService.js')).default;
        console.log('🔍 Looking up user with ID:', firebaseUser.user.uid);
        
        const userDoc = await UserService.getUserById(firebaseUser.user.uid);
        console.log('📄 User lookup result:', userDoc);
        
        if (!userDoc.success) {
          // If user not found in Firestore, create admin user document
          if (userDoc.error === 'User not found') {
            console.log('🔧 User not found in Firestore, creating admin user document...');
            
            try {
              const { setDoc, doc, serverTimestamp } = await import('firebase/firestore');
              const { db } = await import('./config/firebase');
              
              const adminData = {
                uid: firebaseUser.user.uid,
                email: firebaseUser.user.email,
                name: firebaseUser.user.displayName || firebaseUser.user.email.split('@')[0],
                role: 'admin',
                isActive: true,
                isOnline: false,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
              };

              await setDoc(doc(db, 'users', firebaseUser.user.uid), adminData);
              console.log('✅ Admin user document created in Firestore');
              
              const adminUser = {
                id: firebaseUser.user.uid,
                email: firebaseUser.user.email,
                name: adminData.name,
                role: 'admin'
              };

              // Cache user data for offline use
              try {
                localStorage.setItem('cached_admin_user', JSON.stringify(adminUser));
              } catch (e) {
                console.warn('Failed to cache admin user data:', e);
              }

              setUser(adminUser);
              setIsAuthenticated(true);

              // Set admin online status (non-blocking)
              UserService.setUserOnlineStatus(firebaseUser.user.uid, true).catch((err) => {
                console.warn('Failed to set online status:', err.message);
              });
              console.log('✅ Admin online status set to true (new user)');

              connectSocket(adminUser);

              // Set up token refresh
              setupTokenRefresh(firebaseUser.user);

              return { success: true };
            } catch (createError) {
              console.error('❌ Failed to create admin user document:', createError);
              throw new Error('Failed to setup admin user');
            }
          } else {
            throw new Error(userDoc.error || 'Database error');
          }
        } else {
          // User found, check if admin
          if (!userDoc.user) {
            throw new Error('User not found in database');
          }
          
          if (userDoc.user.role !== 'admin') {
            await signOut(auth); // Sign out if not admin
            throw new Error('Admin access required');
          }

          const adminUser = {
            id: firebaseUser.user.uid,
            email: firebaseUser.user.email,
            name: userDoc.user.name || firebaseUser.user.displayName || firebaseUser.user.email?.split('@')[0],
            role: userDoc.user.role
          };

          // Cache user data for offline use
          try {
            localStorage.setItem('cached_admin_user', JSON.stringify(adminUser));
          } catch (e) {
            console.warn('Failed to cache admin user data:', e);
          }

          console.log('✅ Admin user verified:', adminUser);
          setUser(adminUser);
          setIsAuthenticated(true);

          // Set admin online status (non-blocking)
          UserService.setUserOnlineStatus(firebaseUser.user.uid, true).catch((err) => {
            console.warn('Failed to set online status:', err.message);
          });
          console.log('✅ Admin online status set to true (existing user)');

          connectSocket(adminUser);

          // Set up token refresh
          setupTokenRefresh(firebaseUser.user);

          return { success: true };
        }
      } catch (dbError) {
        console.error('❌ Database error during login:', dbError);
        await signOut(auth); // Clean up on error
        throw dbError;
      }
    } catch (error) {
      return { 
        success: false, 
        error: error.message || 'Login failed'
      };
    }
  };

  const handleLogout = async () => {
    try {
      // Set admin offline status before logging out
      if (user?.id) {
        const UserService = (await import('./services/UserService.js')).default;
        try {
          await UserService.setUserOnlineStatus(user.id, false);
          console.log('✅ Admin online status set to false');
        } catch (err) {
          console.warn('Failed to set offline status:', err.message);
        }
      }

      // Sign out from Firebase
      await signOut(auth);
      console.log('✅ Firebase sign out successful');
    } catch (error) {
      console.error('Firebase sign out error:', error);
    }

    // Clear token refresh interval
    if (window.tokenRefreshInterval) {
      clearInterval(window.tokenRefreshInterval);
      window.tokenRefreshInterval = null;
    }

    // Clear auth token
    apiClient.clearToken();

    // Clear cached admin user data
    try {
      localStorage.removeItem('cached_admin_user');
    } catch (e) {
      console.warn('Failed to clear cached admin user:', e);
    }

    // Clear local state
    socketManager.disconnect();
    setUser(null);
    setIsAuthenticated(false);
  };


  // Offline Banner component - shows below title bar
  const OfflineBanner = () => {
    if (!isOffline) return null;

    return (
      <Box
        sx={{
          position: 'fixed',
          top: 64, // Below the 64px title bar
          left: 0,
          right: 0,
          zIndex: 10001, // Just below title bar's 10002
          backgroundColor: '#f44336',
          color: 'white',
          py: 1,
          px: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
          boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
        }}
      >
        <WifiOffIcon sx={{ fontSize: 20 }} />
        <Typography variant="body2" fontWeight="medium">
          No Internet Connection - Some features may not be available
        </Typography>
        <Button
          size="small"
          variant="contained"
          onClick={checkConnectivity}
          sx={{
            backgroundColor: 'white',
            color: '#f44336',
            fontWeight: 'bold',
            '&:hover': {
              backgroundColor: 'rgba(255,255,255,0.9)'
            },
            minWidth: 70,
            py: 0.5,
            px: 2
          }}
        >
          Retry
        </Button>
      </Box>
    );
  };

  if (!configReady || loading) {
    return (
      <ThemeProvider theme={modernTheme}>
        <CssBaseline />
        <Box
          display="flex"
          justifyContent="center"
          alignItems="center"
          height="100vh"
        >
          Loading...
        </Box>
        <OfflineBanner />
      </ThemeProvider>
    );
  }

  if (!isAuthenticated) {
    return (
      <ThemeProvider theme={modernTheme}>
        <CssBaseline />
        <ModernLogin onLogin={handleLogin} />
        <OfflineBanner />
      </ThemeProvider>
    );
  }

  console.log('🔗 Rendering authenticated app with Routes');
  
  return (
    <ThemeProvider theme={modernTheme}>
      <CssBaseline />
      <SettingsProvider>
        <CacheProvider>
          <CallProvider socketManager={socketManager} user={user} turnConfig={getAppConfig().turn}>
            <TitleBar />
            <ModernLayout user={user} onLogout={handleLogout} socketManager={socketManager}>
              <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route
          path="/dashboard"
          element={
            <ErrorBoundary>
              <ModernDashboard user={user} socketManager={socketManager} apiClient={apiClient} />
            </ErrorBoundary>
          }
        />
        <Route
          path="/users"
          element={
            <ErrorBoundary>
              <ModernUsers apiClient={apiClient} />
            </ErrorBoundary>
          }
        />
        <Route
          path="/messages"
          element={
            <ErrorBoundary>
              <ModernMessages socketManager={socketManager} user={user} />
            </ErrorBoundary>
          }
        />
        <Route
          path="/monitoring"
          element={
            <ErrorBoundary>
              <Monitoring socketManager={socketManager} user={user} turnConfig={getAppConfig().turn} />
            </ErrorBoundary>
          }
        />
        <Route
          path="/ai-reports"
          element={
            <ErrorBoundary>
              <ModernPatternReports />
            </ErrorBoundary>
          }
        />
        <Route
          path="/pattern-alerts"
          element={
            <ErrorBoundary>
              <PatternAlerts />
            </ErrorBoundary>
          }
        />
        <Route
          path="/call-logs"
          element={
            <ErrorBoundary>
              <CallLogs />
            </ErrorBoundary>
          }
        />
        <Route
          path="/settings"
          element={
            <ErrorBoundary>
              <ModernSettings apiClient={apiClient} />
            </ErrorBoundary>
          }
        />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>

            {/* Global call UI components */}
            <IncomingCallModal />
            <CallWaitingNotification />
            <ActiveCallInterface />
          </ModernLayout>
        </CallProvider>
      </CacheProvider>

      {/* Offline Dialog */}
      <OfflineBanner />
    </SettingsProvider>
  </ThemeProvider>
  );
}

export default App;
