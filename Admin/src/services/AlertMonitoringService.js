/**
 * AlertMonitoringService - Real-time monitoring of safety alerts from Firestore
 * Listens to safety_alerts collection and enriches data with teacher/student/session details
 */

import { 
  collection, 
  onSnapshot, 
  query, 
  orderBy, 
  limit, 
  doc, 
  getDoc,
  where,
  getDocs
} from 'firebase/firestore';
import { db } from '../config/firebase';

class AlertMonitoringService extends EventTarget {
  constructor() {
    super();
    this.isListening = false;
    this.unsubscribe = null;
    this.alertHistory = [];
    this.activeAlerts = [];
  }

  /**
   * Start listening to real-time safety alerts
   */
  startMonitoring() {
    if (this.isListening) {
      console.warn('🔍 Alert monitoring already active');
      return;
    }

    console.log('🚨 Starting real-time alert monitoring...');
    
    try {
      // Query safety_alerts collection, ordered by timestamp (newest first)
      const alertsQuery = query(
        collection(db, 'safety_alerts'),
        orderBy('timestamp', 'desc'),
        limit(100) // Limit to last 100 alerts for performance
      );

      this.unsubscribe = onSnapshot(alertsQuery, 
        (snapshot) => this.handleAlertSnapshot(snapshot),
        (error) => this.handleError(error)
      );

      this.isListening = true;
      this.dispatchEvent(new CustomEvent('monitoringStarted'));
      console.log('✅ Alert monitoring started successfully');
      
    } catch (error) {
      console.error('❌ Failed to start alert monitoring:', error);
      this.dispatchEvent(new CustomEvent('monitoringError', { detail: error }));
    }
  }

  /**
   * Stop listening to alerts
   */
  stopMonitoring() {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    
    this.isListening = false;
    console.log('🛑 Alert monitoring stopped');
    this.dispatchEvent(new CustomEvent('monitoringStopped'));
  }

  /**
   * Handle Firestore snapshot changes
   */
  async handleAlertSnapshot(snapshot) {
    console.log(`📊 Processing ${snapshot.docChanges().length} alert changes`);
    
    for (const change of snapshot.docChanges()) {
      if (change.type === 'added') {
        await this.processNewAlert(change.doc);
      } else if (change.type === 'modified') {
        await this.processUpdatedAlert(change.doc);
      }
    }
  }

  /**
   * Process a new safety alert with complete context
   */
  async processNewAlert(docSnapshot) {
    const alertData = docSnapshot.data();
    const alertId = docSnapshot.id;
    
    console.log(`🚨 New safety alert: ${alertId}`);
    console.log('🔍 Alert data:', alertData);

    try {
      // Enrich alert with complete context
      const enrichedAlert = await this.enrichAlertData(alertId, alertData);
      
      // Add to active alerts
      this.activeAlerts.unshift(enrichedAlert);
      this.alertHistory.unshift(enrichedAlert);
      
      // Dispatch event for UI components
      this.dispatchEvent(new CustomEvent('newAlert', { 
        detail: enrichedAlert 
      }));
      
      console.log('✅ Alert processed and enriched:', enrichedAlert);
      
    } catch (error) {
      console.error('❌ Failed to process alert:', error);
      
      // Even if enrichment fails, dispatch basic alert
      const basicAlert = { id: alertId, ...alertData, enriched: false };
      this.dispatchEvent(new CustomEvent('newAlert', { 
        detail: basicAlert 
      }));
    }
  }

  /**
   * Enrich alert data with teacher, student, and session details
   */
  async enrichAlertData(alertId, alertData) {
    const enrichedAlert = {
      id: alertId,
      ...alertData,
      enriched: true,
      processedAt: new Date().toISOString()
    };

    // Create basic teacher/student/session info from alert data
    // TODO: Replace with actual user/session collections when available
    if (alertData.teacherId) {
      enrichedAlert.teacher = {
        id: alertData.teacherId,
        name: `Teacher ${alertData.teacherId.substring(0, 8)}`,
        email: 'teacher@school.edu',
        role: 'teacher'
      };
    }

    if (alertData.studentId) {
      enrichedAlert.student = {
        id: alertData.studentId,
        name: `Student ${alertData.studentId.substring(0, 8)}`,
        email: 'student@school.edu',
        role: 'student'
      };
    }

    if (alertData.sessionId || alertData.callId) {
      enrichedAlert.session = {
        id: alertData.sessionId || alertData.callId,
        startTime: alertData.timestamp || new Date().toISOString(),
        duration: 'Active',
        status: 'in-progress'
      };
    }

    return enrichedAlert;
  }

  /**
   * Get teacher details from users collection
   */
  async getTeacherDetails(teacherId) {
    try {
      const teacherDoc = await getDoc(doc(db, 'users', teacherId));
      
      if (teacherDoc.exists()) {
        const data = teacherDoc.data();
        return {
          id: teacherId,
          name: data.name || data.displayName || 'Unknown Teacher',
          email: data.email || 'Unknown Email',
          role: data.role || 'teacher',
          status: data.status || 'active',
          lastActive: data.lastActive,
          profileImage: data.profileImage
        };
      }
    } catch (error) {
      console.error('❌ Failed to fetch teacher details:', error);
    }
    
    return {
      id: teacherId,
      name: 'Unknown Teacher',
      email: 'Unknown Email',
      role: 'teacher'
    };
  }

  /**
   * Get student details from users collection
   */
  async getStudentDetails(studentId) {
    try {
      const studentDoc = await getDoc(doc(db, 'users', studentId));
      
      if (studentDoc.exists()) {
        const data = studentDoc.data();
        return {
          id: studentId,
          name: data.name || data.displayName || 'Unknown Student',
          email: data.email || 'Unknown Email',
          role: data.role || 'student',
          status: data.status || 'active',
          lastActive: data.lastActive,
          profileImage: data.profileImage,
          grade: data.grade,
          parentContact: data.parentContact
        };
      }
    } catch (error) {
      console.error('❌ Failed to fetch student details:', error);
    }
    
    return {
      id: studentId,
      name: 'Unknown Student',
      email: 'Unknown Email',
      role: 'student'
    };
  }

  /**
   * Get session details from calls or sessions collection
   */
  async getSessionDetails(sessionId) {
    try {
      // Try calls collection first
      let sessionDoc = await getDoc(doc(db, 'calls', sessionId));
      
      if (!sessionDoc.exists()) {
        // Try sessions collection as fallback
        sessionDoc = await getDoc(doc(db, 'sessions', sessionId));
      }
      
      if (sessionDoc.exists()) {
        const data = sessionDoc.data();
        return {
          id: sessionId,
          startTime: data.startTime || data.createdAt,
          endTime: data.endTime,
          duration: data.duration,
          language: data.language || 'en-US',
          callType: data.callType || 'video',
          status: data.status || 'active',
          teacherId: data.teacherId,
          studentId: data.studentId
        };
      }
    } catch (error) {
      console.error('❌ Failed to fetch session details:', error);
    }
    
    return {
      id: sessionId,
      startTime: new Date().toISOString(),
      status: 'unknown'
    };
  }

  /**
   * Handle monitoring errors
   */
  handleError(error) {
    console.error('❌ Alert monitoring error:', error);
    this.dispatchEvent(new CustomEvent('monitoringError', { detail: error }));
  }

  /**
   * Get current active alerts
   */
  getActiveAlerts() {
    return this.activeAlerts;
  }

  /**
   * Get alert history
   */
  getAlertHistory() {
    return this.alertHistory;
  }

  /**
   * Clear old alerts (keep last 50)
   */
  clearOldAlerts() {
    this.activeAlerts = this.activeAlerts.slice(0, 50);
    this.alertHistory = this.alertHistory.slice(0, 200);
  }

  /**
   * Get monitoring status
   */
  getStatus() {
    return {
      isListening: this.isListening,
      activeAlertsCount: this.activeAlerts.length,
      totalAlertsCount: this.alertHistory.length
    };
  }
}

export default AlertMonitoringService;