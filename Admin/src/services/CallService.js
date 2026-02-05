import { db } from '../config/firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  updateDoc,
  Timestamp
} from 'firebase/firestore';

class CallService {
  constructor() {
    this.db = db;
  }

  /**
   * Get call logs for admin
   * @param {string} adminId - Admin user ID
   * @param {Object} filters - Filter options
   * @param {number} filters.limit - Max number of calls to return
   * @param {number} filters.offset - Offset for pagination
   * @param {string} filters.participantRole - Filter by participant role (teacher/student/parent)
   * @param {string} filters.status - Filter by status (completed/rejected/failed)
   * @param {string} filters.direction - Filter by direction (incoming/outgoing)
   */
  async getCallLogs(adminId, filters = {}) {
    try {
      const {
        limit: maxLimit = 50,
        offset = 0,
        participantRole,
        status,
        direction
      } = filters;

      const callsRef = collection(this.db, 'calls');

      // Build query constraints
      const constraints = [];

      // Get calls where admin is either caller or recipient
      // Note: Firestore doesn't support OR queries directly, so we'll need to make two queries
      const asCallerQuery = query(
        callsRef,
        where('callerId', '==', adminId),
        orderBy('startTime', 'desc'),
        limit(maxLimit)
      );

      const asRecipientQuery = query(
        callsRef,
        where('recipientId', '==', adminId),
        orderBy('startTime', 'desc'),
        limit(maxLimit)
      );

      const [callerSnapshot, recipientSnapshot] = await Promise.all([
        getDocs(asCallerQuery),
        getDocs(asRecipientQuery)
      ]);

      // Merge and deduplicate
      const callsMap = new Map();

      callerSnapshot.docs.forEach(docSnap => {
        const callData = docSnap.data();
        callsMap.set(docSnap.id, {
          id: docSnap.id,
          ...callData,
          direction: 'outgoing',
          startTime: callData.startTime?.toDate?.() || callData.startTime,
          endTime: callData.endTime?.toDate?.() || callData.endTime,
          createdAt: callData.createdAt?.toDate?.() || callData.createdAt
        });
      });

      recipientSnapshot.docs.forEach(docSnap => {
        if (!callsMap.has(docSnap.id)) {
          const callData = docSnap.data();
          callsMap.set(docSnap.id, {
            id: docSnap.id,
            ...callData,
            direction: 'incoming',
            startTime: callData.startTime?.toDate?.() || callData.startTime,
            endTime: callData.endTime?.toDate?.() || callData.endTime,
            createdAt: callData.createdAt?.toDate?.() || callData.createdAt
          });
        }
      });

      // Convert to array and sort by startTime
      let calls = Array.from(callsMap.values()).sort((a, b) => {
        const aTime = a.startTime || new Date(0);
        const bTime = b.startTime || new Date(0);
        return bTime - aTime;
      });

      // Apply filters
      if (participantRole) {
        calls = calls.filter(call => {
          const otherRole = call.direction === 'outgoing' ? call.recipientRole : call.callerRole;
          return otherRole === participantRole;
        });
      }

      if (status) {
        calls = calls.filter(call => call.status === status);
      }

      if (direction) {
        calls = calls.filter(call => call.direction === direction);
      }

      // Apply offset and limit
      const paginatedCalls = calls.slice(offset, offset + maxLimit);

      return {
        success: true,
        calls: paginatedCalls,
        total: calls.length
      };
    } catch (error) {
      console.error('❌ CallService: Error getting call logs:', error);
      return {
        success: false,
        error: error.message,
        calls: [],
        total: 0
      };
    }
  }

  /**
   * Get call statistics for admin
   * @param {string} adminId - Admin user ID
   */
  async getCallStatistics(adminId) {
    try {
      // Get all calls involving admin
      const callsRef = collection(this.db, 'calls');

      const [asCallerSnapshot, asRecipientSnapshot] = await Promise.all([
        getDocs(query(callsRef, where('callerId', '==', adminId))),
        getDocs(query(callsRef, where('recipientId', '==', adminId)))
      ]);

      // Merge calls
      const allCalls = [];
      const callIds = new Set();

      asCallerSnapshot.docs.forEach(doc => {
        callIds.add(doc.id);
        allCalls.push({ id: doc.id, ...doc.data(), direction: 'outgoing' });
      });

      asRecipientSnapshot.docs.forEach(doc => {
        if (!callIds.has(doc.id)) {
          allCalls.push({ id: doc.id, ...doc.data(), direction: 'incoming' });
        }
      });

      // Calculate statistics
      const totalCalls = allCalls.length;
      const incomingCalls = allCalls.filter(c => c.direction === 'incoming').length;
      const outgoingCalls = allCalls.filter(c => c.direction === 'outgoing').length;

      const completedCalls = allCalls.filter(c => c.status === 'completed' || c.status === 'ended').length;
      const rejectedCalls = allCalls.filter(c => c.status === 'rejected').length;
      const failedCalls = allCalls.filter(c => c.status === 'failed').length;
      const missedCalls = allCalls.filter(c => c.status === 'missed').length;

      const successRate = totalCalls > 0 ? Math.round((completedCalls / totalCalls) * 100) : 0;

      // Calculate duration stats
      let totalDuration = 0;
      allCalls.forEach(call => {
        if (call.duration) {
          totalDuration += call.duration;
        }
      });

      const averageDuration = totalCalls > 0 ? Math.round(totalDuration / totalCalls) : 0;

      // Calls by role
      const callsByRole = {
        teacher: 0,
        student: 0,
        parent: 0
      };

      allCalls.forEach(call => {
        const otherRole = call.direction === 'outgoing' ? call.recipientRole : call.callerRole;
        if (otherRole && callsByRole.hasOwnProperty(otherRole)) {
          callsByRole[otherRole]++;
        }
      });

      return {
        success: true,
        statistics: {
          totalCalls,
          incomingCalls,
          outgoingCalls,
          completedCalls,
          rejectedCalls,
          failedCalls,
          missedCalls,
          successRate,
          totalDuration,
          averageDuration,
          callsByRole
        }
      };
    } catch (error) {
      console.error('❌ CallService: Error getting call statistics:', error);
      return {
        success: false,
        error: error.message,
        statistics: {
          totalCalls: 0,
          incomingCalls: 0,
          outgoingCalls: 0,
          completedCalls: 0,
          rejectedCalls: 0,
          failedCalls: 0,
          missedCalls: 0,
          successRate: 0,
          totalDuration: 0,
          averageDuration: 0,
          callsByRole: {
            teacher: 0,
            student: 0,
            parent: 0
          }
        }
      };
    }
  }

  /**
   * Update call duration
   * @param {string} callId - Call ID
   * @param {number} duration - Call duration in seconds
   */
  async updateCallDuration(callId, duration) {
    try {
      // Validate callId
      if (!callId || callId === 'null' || callId === 'undefined') {
        console.warn('⚠️ CallService: Invalid callId provided:', callId);
        return {
          success: false,
          error: 'Invalid call ID'
        };
      }

      const callRef = doc(this.db, 'calls', callId);

      // Check if document exists before updating
      const callDoc = await getDoc(callRef);
      if (!callDoc.exists()) {
        console.warn(`⚠️ CallService: Call document ${callId} not found - backend may not have created it yet. Skipping duration update.`);
        return {
          success: false,
          error: 'Call document not found',
          silent: true // Indicate this is expected and should not be logged as error
        };
      }

      await updateDoc(callRef, {
        duration: duration,
        endTime: Timestamp.now(),
        status: 'completed',
        updatedAt: Timestamp.now()
      });

      return {
        success: true,
        message: 'Call duration updated successfully'
      };
    } catch (error) {
      console.error('❌ CallService: Error updating call duration:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get specific call by ID
   * @param {string} callId - Call ID
   */
  async getCallById(callId) {
    try {
      const callRef = doc(this.db, 'calls', callId);
      const callDoc = await getDoc(callRef);

      if (!callDoc.exists()) {
        return {
          success: false,
          error: 'Call not found'
        };
      }

      const callData = callDoc.data();

      return {
        success: true,
        call: {
          id: callDoc.id,
          ...callData,
          startTime: callData.startTime?.toDate?.() || callData.startTime,
          endTime: callData.endTime?.toDate?.() || callData.endTime,
          createdAt: callData.createdAt?.toDate?.() || callData.createdAt
        }
      };
    } catch (error) {
      console.error('❌ CallService: Error getting call:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }
}

export default new CallService();
