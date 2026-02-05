import { db } from '../config/firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';

/**
 * ComplaintService - Manages teacher complaints and integrates with safety alerts
 *
 * This service handles:
 * - Creating manual complaints against teachers
 * - Fetching complaints for a specific teacher
 * - Resolving/unresolving complaints
 * - Integrating safety alerts as complaints
 */
class ComplaintService {
  constructor() {
    this.complaintsCollection = collection(db, 'teacher_complaints');
    this.alertsCollection = collection(db, 'safety_alerts');
  }

  /**
   * Create a new complaint against a teacher
   * @param {Object} complaintData - Complaint details
   * @returns {Promise<Object>} Result with complaint ID
   */
  async createComplaint(complaintData) {
    try {
      const {
        teacherId,
        teacherName,
        title,
        description,
        severity = 'medium',
        category = 'general',
        reportedBy,
        reporterName,
        studentId = null,
        studentName = null,
        sessionId = null,
        evidence = []
      } = complaintData;

      // Validate required fields
      if (!teacherId || !title || !description) {
        return {
          success: false,
          error: 'Teacher ID, title, and description are required'
        };
      }

      const complaint = {
        teacherId,
        teacherName: teacherName || 'Unknown Teacher',
        title,
        description,
        severity, // 'low', 'medium', 'high', 'critical'
        category, // 'general', 'behavior', 'performance', 'attendance', 'conduct', 'student_complaint', 'parent_complaint'
        status: 'pending', // 'pending', 'under_review', 'resolved', 'dismissed'
        resolved: false,
        reportedBy: reportedBy || 'admin',
        reporterName: reporterName || 'Admin',
        studentId,
        studentName,
        sessionId,
        evidence, // Array of URLs or file references
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        resolvedAt: null,
        resolvedBy: null,
        resolutionNotes: null,
        reviewedBy: null,
        reviewedAt: null
      };

      const docRef = await addDoc(this.complaintsCollection, complaint);

      console.log(`✅ Complaint created: ${docRef.id} for teacher ${teacherId}`);

      return {
        success: true,
        complaintId: docRef.id,
        message: 'Complaint created successfully'
      };
    } catch (error) {
      console.error('❌ Error creating complaint:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get all complaints for a specific teacher
   * @param {string} teacherId - Teacher's UID
   * @param {Object} options - Query options
   * @returns {Promise<Object>} Complaints data
   */
  async getTeacherComplaints(teacherId, options = {}) {
    try {
      const {
        includeAlerts = true,
        status = null,
        limitCount = 100
      } = options;

      // Fetch manual complaints
      let complaintsQuery = query(
        this.complaintsCollection,
        where('teacherId', '==', teacherId),
        orderBy('createdAt', 'desc'),
        limit(limitCount)
      );

      if (status) {
        complaintsQuery = query(
          this.complaintsCollection,
          where('teacherId', '==', teacherId),
          where('status', '==', status),
          orderBy('createdAt', 'desc'),
          limit(limitCount)
        );
      }

      const complaintsSnapshot = await getDocs(complaintsQuery);
      const complaints = complaintsSnapshot.docs.map(doc => ({
        id: doc.id,
        type: 'complaint',
        ...doc.data(),
        createdAt: doc.data().createdAt?.toDate?.() || doc.data().createdAt,
        updatedAt: doc.data().updatedAt?.toDate?.() || doc.data().updatedAt,
        resolvedAt: doc.data().resolvedAt?.toDate?.() || doc.data().resolvedAt,
        reviewedAt: doc.data().reviewedAt?.toDate?.() || doc.data().reviewedAt
      }));

      let allComplaints = [...complaints];

      // Include safety alerts as complaints if requested
      if (includeAlerts) {
        const alertsQuery = query(
          this.alertsCollection,
          where('teacherId', '==', teacherId),
          orderBy('timestamp', 'desc'),
          limit(limitCount)
        );

        const alertsSnapshot = await getDocs(alertsQuery);
        const alerts = alertsSnapshot.docs.map(doc => ({
          id: doc.id,
          type: 'alert',
          ...doc.data(),
          title: this.getAlertTitle(doc.data()),
          description: doc.data().reason || doc.data().description || 'Safety alert triggered',
          status: doc.data().resolved ? 'resolved' : 'pending',
          createdAt: doc.data().timestamp?.toDate?.() || doc.data().timestamp,
          updatedAt: doc.data().reviewedAt?.toDate?.() || doc.data().timestamp?.toDate?.() || doc.data().timestamp,
          resolvedAt: doc.data().resolvedAt?.toDate?.() || null,
          reviewedAt: doc.data().reviewedAt?.toDate?.() || null,
          category: 'alert',
          reportedBy: 'system',
          reporterName: 'Automated System'
        }));

        allComplaints = [...allComplaints, ...alerts];
      }

      // Sort by creation date (newest first)
      allComplaints.sort((a, b) => {
        const dateA = a.createdAt || new Date(0);
        const dateB = b.createdAt || new Date(0);
        return dateB - dateA;
      });

      // Calculate statistics
      const stats = {
        total: allComplaints.length,
        complaints: complaints.length,
        alerts: includeAlerts ? allComplaints.length - complaints.length : 0,
        pending: allComplaints.filter(c => c.status === 'pending' || !c.resolved).length,
        underReview: allComplaints.filter(c => c.status === 'under_review').length,
        resolved: allComplaints.filter(c => c.status === 'resolved' || c.resolved).length,
        dismissed: allComplaints.filter(c => c.status === 'dismissed').length,
        high: allComplaints.filter(c => c.severity === 'high').length,
        medium: allComplaints.filter(c => c.severity === 'medium').length,
        low: allComplaints.filter(c => c.severity === 'low').length
      };

      return {
        success: true,
        complaints: allComplaints,
        stats
      };
    } catch (error) {
      console.error('❌ Error fetching teacher complaints:', error);
      return {
        success: false,
        error: error.message,
        complaints: [],
        stats: {}
      };
    }
  }

  /**
   * Generate a descriptive title for alerts
   * @param {Object} alertData - Alert data
   * @returns {string} Alert title
   */
  getAlertTitle(alertData) {
    switch (alertData.type) {
      case 'mic_muted':
        return alertData.immediateAlert ? 'Microphone Muted - Immediate Alert' : 'Microphone Muted During Class';
      case 'mic_unmuted':
        return 'Microphone Unmuted';
      case 'mic_mute_duration_update':
        return 'Extended Microphone Mute';
      case 'teacher_unresponsive':
        return 'Teacher Unresponsive During Class';
      case 'inappropriate_content':
        return 'Inappropriate Content Detected';
      default:
        return alertData.pattern || alertData.reason || 'Safety Alert';
    }
  }

  /**
   * Update complaint status
   * @param {string} complaintId - Complaint document ID
   * @param {string} status - New status
   * @param {Object} additionalData - Additional fields to update
   * @returns {Promise<Object>} Update result
   */
  async updateComplaintStatus(complaintId, status, additionalData = {}) {
    try {
      const complaintRef = doc(this.complaintsCollection, complaintId);

      const updateData = {
        status,
        updatedAt: serverTimestamp(),
        ...additionalData
      };

      // If resolving, mark as resolved
      if (status === 'resolved') {
        updateData.resolved = true;
        updateData.resolvedAt = serverTimestamp();
      }

      await updateDoc(complaintRef, updateData);

      console.log(`✅ Complaint ${complaintId} status updated to: ${status}`);

      return {
        success: true,
        message: 'Complaint status updated successfully'
      };
    } catch (error) {
      console.error('❌ Error updating complaint status:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Resolve a complaint
   * @param {string} complaintId - Complaint document ID
   * @param {string} resolvedBy - User ID who resolved it
   * @param {string} resolutionNotes - Notes about the resolution
   * @returns {Promise<Object>} Resolution result
   */
  async resolveComplaint(complaintId, resolvedBy, resolutionNotes) {
    return this.updateComplaintStatus(complaintId, 'resolved', {
      resolved: true,
      resolvedAt: serverTimestamp(),
      resolvedBy,
      resolutionNotes
    });
  }

  /**
   * Resolve an alert (safety_alerts collection)
   * @param {string} alertId - Alert document ID
   * @param {string} resolvedBy - User ID who resolved it
   * @param {string} resolutionNotes - Notes about the resolution
   * @returns {Promise<Object>} Resolution result
   */
  async resolveAlert(alertId, resolvedBy, resolutionNotes) {
    try {
      const alertRef = doc(this.alertsCollection, alertId);

      await updateDoc(alertRef, {
        resolved: true,
        resolvedAt: serverTimestamp(),
        resolvedBy,
        resolutionNotes,
        reviewedAt: serverTimestamp()
      });

      console.log(`✅ Alert ${alertId} marked as resolved`);

      return {
        success: true,
        message: 'Alert resolved successfully'
      };
    } catch (error) {
      console.error('❌ Error resolving alert:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Mark alert or complaint as reviewed
   * @param {string} id - Document ID
   * @param {string} type - 'complaint' or 'alert'
   * @param {string} reviewedBy - User ID who reviewed it
   * @returns {Promise<Object>} Review result
   */
  async markAsReviewed(id, type, reviewedBy) {
    try {
      const collectionRef = type === 'alert' ? this.alertsCollection : this.complaintsCollection;
      const docRef = doc(collectionRef, id);

      await updateDoc(docRef, {
        reviewedBy,
        reviewedAt: serverTimestamp(),
        status: type === 'complaint' ? 'under_review' : undefined
      });

      console.log(`✅ ${type} ${id} marked as reviewed`);

      return {
        success: true,
        message: `${type} marked as reviewed`
      };
    } catch (error) {
      console.error(`❌ Error marking ${type} as reviewed:`, error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Add a note/comment to a complaint
   * @param {string} complaintId - Complaint document ID
   * @param {string} note - Note content
   * @param {string} addedBy - User ID who added the note
   * @returns {Promise<Object>} Result
   */
  async addComplaintNote(complaintId, note, addedBy) {
    try {
      const complaintRef = doc(this.complaintsCollection, complaintId);
      const complaintDoc = await getDoc(complaintRef);

      if (!complaintDoc.exists()) {
        return {
          success: false,
          error: 'Complaint not found'
        };
      }

      const currentNotes = complaintDoc.data().notes || [];
      const newNote = {
        content: note,
        addedBy,
        addedAt: new Date().toISOString()
      };

      await updateDoc(complaintRef, {
        notes: [...currentNotes, newNote],
        updatedAt: serverTimestamp()
      });

      return {
        success: true,
        message: 'Note added successfully'
      };
    } catch (error) {
      console.error('❌ Error adding complaint note:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }
}

export default new ComplaintService();
