import { db } from '../config/firebase';
import { 
  collection, 
  query, 
  orderBy, 
  limit, 
  onSnapshot,
  where,
  Timestamp
} from 'firebase/firestore';

class RealTimeAlertsService {
  constructor() {
    this.db = db;
    this.listeners = new Map();
    this.alertCache = new Map();
    this.callbacks = new Set();
  }

  // Subscribe to real-time safety alerts
  subscribeToAlerts(callback, options = {}) {
    const {
      limit: alertLimit = 50,
      severity = null,
      since = null
    } = options;

    // Create query
    const alertsRef = collection(this.db, 'safety_alerts');
    let alertsQuery = query(
      alertsRef,
      orderBy('timestamp', 'desc'),
      limit(alertLimit)
    );

    // Add severity filter if specified
    if (severity) {
      alertsQuery = query(
        alertsRef,
        where('severity', '==', severity),
        orderBy('timestamp', 'desc'),
        limit(alertLimit)
      );
    }

    // Add timestamp filter if specified
    if (since) {
      alertsQuery = query(
        alertsRef,
        where('timestamp', '>=', Timestamp.fromDate(since)),
        orderBy('timestamp', 'desc'),
        limit(alertLimit)
      );
    }

    // Set up real-time listener
    const unsubscribe = onSnapshot(alertsQuery, (snapshot) => {
      const alerts = [];
      const changes = {
        added: [],
        modified: [],
        removed: []
      };

      snapshot.docChanges().forEach((change) => {
        const docData = change.doc.data();
        const alertData = {
          id: change.doc.id,
          ...docData,
          timestamp: docData.timestamp?.toDate?.() || docData.timestamp,
          reviewedAt: docData.reviewedAt?.toDate?.() || docData.reviewedAt
        };

        switch (change.type) {
          case 'added':
            changes.added.push(alertData);
            this.alertCache.set(change.doc.id, alertData);
            break;
          case 'modified':
            changes.modified.push(alertData);
            this.alertCache.set(change.doc.id, alertData);
            break;
          case 'removed':
            changes.removed.push(alertData);
            this.alertCache.delete(change.doc.id);
            break;
        }
      });

      // Get all current alerts
      snapshot.forEach((doc) => {
        const docData = doc.data();
        const alertData = {
          id: doc.id,
          ...docData,
          timestamp: docData.timestamp?.toDate?.() || docData.timestamp,
          reviewedAt: docData.reviewedAt?.toDate?.() || docData.reviewedAt
        };
        alerts.push(alertData);
        this.alertCache.set(doc.id, alertData);
      });

      // Sort alerts by timestamp (newest first)
      alerts.sort((a, b) => {
        const timeA = a.timestamp || new Date(0);
        const timeB = b.timestamp || new Date(0);
        return timeB - timeA;
      });

      // Call the callback with structured data
      callback({
        alerts,
        changes,
        totalCount: alerts.length,
        timestamp: new Date()
      });
    }, (error) => {
      console.error('Real-time alerts listener error:', error);
      callback({
        alerts: [],
        changes: { added: [], modified: [], removed: [] },
        totalCount: 0,
        error: error.message,
        timestamp: new Date()
      });
    });

    // Store the unsubscribe function
    const listenerId = `alerts_${Date.now()}_${Math.random()}`;
    this.listeners.set(listenerId, unsubscribe);
    this.callbacks.add(callback);

    return {
      listenerId,
      unsubscribe: () => {
        unsubscribe();
        this.listeners.delete(listenerId);
        this.callbacks.delete(callback);
      }
    };
  }

  // Subscribe to alerts for a specific user
  subscribeToUserAlerts(userId, callback, options = {}) {
    const alertsRef = collection(this.db, 'safety_alerts');
    const userAlertsQuery = query(
      alertsRef,
      where('teacherId', '==', userId),
      orderBy('timestamp', 'desc'),
      limit(options.limit || 20)
    );

    const unsubscribe = onSnapshot(userAlertsQuery, (snapshot) => {
      const alerts = [];
      snapshot.forEach((doc) => {
        const alertData = {
          id: doc.id,
          ...doc.data(),
          timestamp: doc.data().timestamp?.toDate()
        };
        alerts.push(alertData);
      });

      callback({
        userId,
        alerts,
        totalCount: alerts.length,
        timestamp: new Date()
      });
    });

    const listenerId = `user_alerts_${userId}_${Date.now()}`;
    this.listeners.set(listenerId, unsubscribe);

    return {
      listenerId,
      unsubscribe: () => {
        unsubscribe();
        this.listeners.delete(listenerId);
      }
    };
  }

  // Get cached alert by ID (no Firestore call)
  getCachedAlert(alertId) {
    return this.alertCache.get(alertId) || null;
  }

  // Get all cached alerts (no Firestore call)
  getAllCachedAlerts() {
    return Array.from(this.alertCache.values())
      .sort((a, b) => {
        const timeA = a.timestamp || new Date(0);
        const timeB = b.timestamp || new Date(0);
        return timeB - timeA;
      });
  }

  // Get cached alerts by severity (no Firestore call)
  getCachedAlertsBySeverity(severity) {
    return Array.from(this.alertCache.values())
      .filter(alert => alert.severity === severity)
      .sort((a, b) => {
        const timeA = a.timestamp || new Date(0);
        const timeB = b.timestamp || new Date(0);
        return timeB - timeA;
      });
  }

  // Get cache statistics
  getCacheStats() {
    const alerts = Array.from(this.alertCache.values());
    const severityCount = alerts.reduce((acc, alert) => {
      acc[alert.severity] = (acc[alert.severity] || 0) + 1;
      return acc;
    }, {});

    return {
      totalCached: alerts.length,
      severityBreakdown: severityCount,
      oldestAlert: alerts.length > 0 ? Math.min(...alerts.map(a => a.timestamp?.getTime() || 0)) : null,
      newestAlert: alerts.length > 0 ? Math.max(...alerts.map(a => a.timestamp?.getTime() || 0)) : null,
      activeListeners: this.listeners.size
    };
  }

  // Clean up all listeners
  cleanup() {
    this.listeners.forEach((unsubscribe) => {
      unsubscribe();
    });
    this.listeners.clear();
    this.callbacks.clear();
    this.alertCache.clear();
  }

  // Clear cache (but keep listeners)
  clearCache() {
    this.alertCache.clear();
  }
}

export default new RealTimeAlertsService();