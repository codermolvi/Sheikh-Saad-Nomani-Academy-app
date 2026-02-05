import { db } from '../config/firebase';
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  orderBy, 
  limit, 
  getDoc, 
  doc, 
  Timestamp,
  getCountFromServer
} from 'firebase/firestore';

class StatsService {
  constructor() {
    this.db = db;
  }

  async getUserStats() {
    try {
      const usersRef = collection(this.db, 'users');

      const [
        totalSnap,
        activeSnap,
        studentsSnap,
        teachersSnap,
        parentsSnap,
        adminsSnap,
        onlineSnap,
        teachersOnlineSnap,
        studentsOnlineSnap
      ] = await Promise.all([
        getCountFromServer(usersRef),
        getCountFromServer(query(usersRef, where('isActive', '==', true))),
        getCountFromServer(query(usersRef, where('role', '==', 'student'))),
        getCountFromServer(query(usersRef, where('role', '==', 'teacher'))),
        getCountFromServer(query(usersRef, where('role', '==', 'parent'))),
        getCountFromServer(query(usersRef, where('role', '==', 'admin'))),
        getCountFromServer(query(usersRef, where('isOnline', '==', true))),
        getCountFromServer(query(usersRef, where('role', '==', 'teacher'), where('isOnline', '==', true))),
        getCountFromServer(query(usersRef, where('role', '==', 'student'), where('isOnline', '==', true)))
      ]);

      const totalUsers = totalSnap.data().count;
      const activeUsers = activeSnap.data().count;
      const students = studentsSnap.data().count;
      const teachers = teachersSnap.data().count;
      const onlineUsers = onlineSnap.data().count;
      const admins = adminsSnap.data().count;
      const parents = parentsSnap.data().count;
      const onlineTeachers = teachersOnlineSnap.data().count;
      const onlineStudents = studentsOnlineSnap.data().count;

      return {
        success: true,
        stats: {
          // legacy fields used by multiple dashboards
          totalUsers,
          activeUsers,
          students,
          teachers,
          onlineUsers,
          // normalized aliases expected by ModernDashboard/Cache
          total: totalUsers,
          active: activeUsers,
          online: onlineUsers,
          breakdown: {
            students,
            teachers,
            admins,
            parents
          },
          onlineBreakdown: {
            teachers: onlineTeachers,
            students: onlineStudents
          }
        }
      };
    } catch (error) {
      console.error('Error getting user stats:', error);
      return {
        success: false,
        error: error.message,
        stats: {
          totalUsers: 0,
          activeUsers: 0,
          students: 0,
          teachers: 0,
          onlineUsers: 0
        }
      };
    }
  }

  async getMessageStats() {
    try {
      const messagesRef = collection(this.db, 'messages');

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayTimestamp = Timestamp.fromDate(today);

      const [
        totalSnap,
        flaggedSnap,
        todaySnap
      ] = await Promise.all([
        getCountFromServer(messagesRef),
        getCountFromServer(query(messagesRef, where('flagged', '==', true))),
        getCountFromServer(query(messagesRef, where('timestamp', '>=', todayTimestamp)))
      ]);

      const totalMessages = totalSnap.data().count;
      const flaggedMessages = flaggedSnap.data().count;
      const messagesToday = todaySnap.data().count;

      return {
        success: true,
        stats: {
          totalMessages,
          flaggedMessages,
          messagesToday,
          blockedMessages: flaggedMessages,
          // normalized aliases
          total: totalMessages,
          flagged: flaggedMessages,
          today: messagesToday,
          blocked: flaggedMessages
        }
      };
    } catch (error) {
      console.error('Error getting call stats:', error);
      return {
        success: false,
        error: error.message,
        stats: {
          totalCalls: 0,
          activeCalls: 0,
          callsToday: 0,
          averageCallDuration: '0:00 min'
        }
      };
    }
  }

  async getCallStats() {
    try {
      const callsRef = collection(this.db, 'calls');
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayTimestamp = Timestamp.fromDate(today);
      
      const [
        totalSnap,
        activeSnap,
        ongoingSnap,
        todaySnap
      ] = await Promise.all([
        getCountFromServer(callsRef),
        getCountFromServer(query(callsRef, where('status', '==', 'active'))),
        getCountFromServer(query(callsRef, where('status', '==', 'ongoing'))),
        getCountFromServer(query(callsRef, where('createdAt', '>=', todayTimestamp)))
      ]);

      const totalCalls = totalSnap.data().count;
      const activeCalls = activeSnap.data().count + ongoingSnap.data().count;
      const callsToday = todaySnap.data().count;

      // Approximate average duration using recent 50 calls
      const recentCallsSnapshot = await getDocs(
        query(callsRef, orderBy('createdAt', 'desc'), limit(50))
      );

      let durationSum = 0;
      let durationSamples = 0;
      recentCallsSnapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (typeof data.duration === 'number') {
          durationSum += data.duration;
          durationSamples++;
        }
      });

      const averageSeconds = durationSamples > 0 ? Math.round(durationSum / durationSamples) : 0;
      const averageCallDuration = averageSeconds
        ? `${Math.floor(averageSeconds / 60)}:${(averageSeconds % 60).toString().padStart(2, '0')} min`
        : '0:00 min';

      return {
        success: true,
        stats: {
          totalCalls,
          activeCalls,
          callsToday,
          averageCallDuration,
          // normalized aliases
          total: totalCalls,
          active: activeCalls,
          today: callsToday,
          averageDuration: averageCallDuration
        }
      };
    } catch (error) {
      console.error('Error getting message stats:', error);
      return {
        success: false,
        error: error.message,
        stats: {
          totalMessages: 0,
          flaggedMessages: 0,
          messagesToday: 0,
          blockedMessages: 0
        }
      };
    }
  }

  async getRecentActivity(limitCount = 10) {
    try {
      const activities = [];
      
      // Get recent safety alerts
      const alertsRef = collection(this.db, 'safety_alerts');
      const alertsQuery = query(
        alertsRef,
        orderBy('timestamp', 'desc'),
        limit(Math.ceil(limitCount / 2))
      );
      const alertsSnapshot = await getDocs(alertsQuery);
      
      alertsSnapshot.forEach(doc => {
        const alertData = doc.data();
        activities.push({
          id: doc.id,
          type: 'alert',
          description: `Pattern detected: ${alertData.pattern || 'Unknown pattern'}`,
          timestamp: alertData.timestamp,
          user: alertData.teacherId || alertData.studentId || 'Unknown',
          severity: alertData.severity || 'medium'
        });
      });

      // Get recent user registrations
      const usersRef = collection(this.db, 'users');
      const usersQuery = query(
        usersRef,
        orderBy('createdAt', 'desc'),
        limit(Math.ceil(limitCount / 2))
      );
      const usersSnapshot = await getDocs(usersQuery);
      
      usersSnapshot.forEach(doc => {
        const userData = doc.data();
        const displayName = userData.name || userData.email || 'Unknown user';
        activities.push({
          id: doc.id,
          type: 'user_registration',
          description: `New ${userData.role} registered: ${displayName}`,
          timestamp: userData.createdAt,
          user: displayName,
          severity: 'low'
        });
      });

      // Sort by timestamp and limit
      activities.sort((a, b) => {
        const timeA = a.timestamp?.toDate() || new Date(0);
        const timeB = b.timestamp?.toDate() || new Date(0);
        return timeB - timeA;
      });

      return {
        success: true,
        activities: activities.slice(0, limitCount)
      };
    } catch (error) {
      console.error('Error getting recent activity:', error);
      return {
        success: false,
        error: error.message,
        activities: []
      };
    }
  }

  async getFlaggedMessages() {
    try {
      const messagesRef = collection(this.db, 'messages');
      const flaggedQuery = query(
        messagesRef,
        where('flagged', '==', true),
        orderBy('timestamp', 'desc')
      );
      
      const flaggedSnapshot = await getDocs(flaggedQuery);
      const flaggedMessages = [];
      
      flaggedSnapshot.forEach(doc => {
        const messageData = doc.data();
        flaggedMessages.push({
          id: doc.id,
          ...messageData
        });
      });

      return {
        success: true,
        messages: flaggedMessages
      };
    } catch (error) {
      console.error('Error getting flagged messages:', error);
      return {
        success: false,
        error: error.message,
        messages: []
      };
    }
  }
}

export default new StatsService();
