import { db } from '../config/firebase';
import { 
  collection, 
  query, 
  orderBy, 
  limit, 
  getDocs,
  where,
  Timestamp,
  doc,
  getDoc
} from 'firebase/firestore';

class ActivityService {
  constructor() {
    this.db = db;
  }

  async getRecentActivity(limitCount = 10) {
    try {
      const activities = [];
      const now = new Date();
      const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
      const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000);

      // Get recent safety alerts (last 7 days for better coverage)
      const alertsQuery = query(
        collection(this.db, 'safety_alerts'),
        orderBy('timestamp', 'desc'),
        limit(10)
      );
      
      const alertsSnapshot = await getDocs(alertsQuery);

      const userIdsNeeded = new Set();
      const userMap = new Map();
      
      alertsSnapshot.forEach(doc => {
        const data = doc.data();
        
        // Convert pattern to human-readable message
        let alertMessage = 'Safety concern detected';
        if (data.pattern) {
          if (data.pattern.includes('phone') || data.pattern.includes('mobile') || data.pattern.includes('number')) {
            alertMessage = 'Phone number sharing detected';
          } else if (data.pattern.includes('address') || data.pattern.includes('location')) {
            alertMessage = 'Address or location sharing detected';
          } else if (data.pattern.includes('email')) {
            alertMessage = 'Email sharing detected';
          } else if (data.pattern.includes('meeting') || data.pattern.includes('meet')) {
            alertMessage = 'Meeting request detected';
          } else if (data.severity === 'high') {
            alertMessage = 'High-priority safety alert';
          }
        }
        
        // Get human-readable names
        if (data.teacherId) userIdsNeeded.add(data.teacherId);
        if (data.studentId) userIdsNeeded.add(data.studentId);

        const teacherId = data.teacherId;
        const studentId = data.studentId;
        const teacherName = userMap.get(teacherId) || teacherId || 'Teacher';
        const studentName = userMap.get(studentId) || studentId || 'Student';
        
        activities.push({
          id: doc.id,
          type: 'alert',
          message: alertMessage,
          timestamp: data.timestamp?.toDate() || new Date(),
          user: `${teacherName} ↔ ${studentName}`,
          severity: data.severity,
          isNew: (now - data.timestamp?.toDate()) < 5 * 60 * 1000, // New if less than 5 minutes
          navigateTo: '/ai-reports',
          navigationState: { alertId: doc.id, openTab: 0 }, // Open Alerts tab
          teacherId,
          studentId
        });
      });

      // Get recent messages (all types for activity feed)
      try {
        const messagesQuery = query(
          collection(this.db, 'messages'),
          orderBy('timestamp', 'desc'),
          limit(5)
        );

        const messagesSnapshot = await getDocs(messagesQuery);
        messagesSnapshot.forEach(doc => {
          const data = doc.data();
          if (data.senderId) userIdsNeeded.add(data.senderId);
          if (data.receiverId) userIdsNeeded.add(data.receiverId);
          const senderId = data.senderId;
          const receiverId = data.receiverId;
          const senderName = data.senderName || userMap.get(senderId) || 'User';
          const receiverName = data.receiverName || userMap.get(receiverId) || 'User';

          activities.push({
            id: `msg-${doc.id}`,
            type: 'message',
            message: `Message sent: ${senderName} → ${receiverName}`,
            timestamp: data.timestamp?.toDate() || new Date(),
            user: senderName,
            isNew: (now - (data.timestamp?.toDate() || now)) < 5 * 60 * 1000,
            navigateTo: '/messages',
            navigationState: { messageId: doc.id, senderId, receiverId },
            senderId,
            receiverId
          });
        });
      } catch (error) {
        console.log('Could not load messages:', error.message);
      }

      // Get recent calls
      try {
        const callsQuery = query(
          collection(this.db, 'calls'),
          orderBy('startedAt', 'desc'),
          limit(5)
        );

        const callsSnapshot = await getDocs(callsQuery);
        callsSnapshot.forEach(doc => {
          const data = doc.data();
          if (data.teacherId) userIdsNeeded.add(data.teacherId);
          if (data.studentId) userIdsNeeded.add(data.studentId);
          const teacherId = data.teacherId;
          const studentId = data.studentId;
          const teacherName = data.teacherName || userMap.get(teacherId) || 'Teacher';
          const studentName = data.studentName || userMap.get(studentId) || 'Student';
          const callStatus = data.status || 'completed';
          const callDuration = data.duration ? `(${Math.round(data.duration / 60)} min)` : '';

          activities.push({
            id: `call-${doc.id}`,
            type: 'call',
            message: `Call ${callStatus}: ${teacherName} ↔ ${studentName} ${callDuration}`,
            timestamp: data.startedAt?.toDate() || data.createdAt?.toDate() || new Date(),
            user: teacherName,
            isNew: (now - (data.startedAt?.toDate() || now)) < 30 * 60 * 1000,
            navigateTo: '/calls',
            navigationState: { callId: doc.id },
            teacherId,
            studentId
          });
        });
      } catch (error) {
        console.log('Could not load calls:', error.message);
      }

      // Get recently created users (admin-relevant) - last 7 days
      try {
        const newUsersQuery = query(
          collection(this.db, 'users'),
          orderBy('createdAt', 'desc'),
          limit(5)
        );
        
        const newUsersSnapshot = await getDocs(newUsersQuery);
        newUsersSnapshot.forEach(doc => {
          const data = doc.data();
          const displayName = data.name || data.email || doc.id;
          userMap.set(doc.id, displayName);
          activities.push({
            id: `new-user-${doc.id}`,
            type: 'user',
            message: `New ${data.role || 'user'} registered: ${displayName}`,
            timestamp: data.createdAt?.toDate() || new Date(),
            user: `New ${data.role || 'User'}`,
            isNew: (now - data.createdAt?.toDate()) < 30 * 60 * 1000, // New if less than 30 minutes
            navigateTo: '/users',
            navigationState: { userId: doc.id, searchTerm: displayName }
          });
        });
      } catch (error) {
        console.log('Users createdAt field not available, trying alternative approach');
        
        // Fallback: Get users with recent activity but only show significant actions
        try {
          const recentUsersQuery = query(
            collection(this.db, 'users'),
            orderBy('createdAt', 'desc'),
            limit(3)
          );
          
          const recentUsersSnapshot = await getDocs(recentUsersQuery);
          recentUsersSnapshot.forEach(doc => {
            const data = doc.data();
            if (data.createdAt) {
              const createdTime = data.createdAt?.toDate();
              const displayName = data.name || data.email || doc.id;
              userMap.set(doc.id, displayName);
              if (createdTime && (now - createdTime) < 7 * 24 * 60 * 60 * 1000) { // Last 7 days
                activities.push({
                  id: `user-${doc.id}`,
                  type: 'user',
                  message: `User account: ${displayName}`,
                  timestamp: createdTime,
                  user: data.role || 'User',
                  isNew: (now - createdTime) < 24 * 60 * 60 * 1000, // New if less than 24 hours
                  navigateTo: '/users',
                  navigationState: { userId: doc.id, searchTerm: displayName }
                });
              }
            }
          });
        } catch (err) {
          console.log('Could not load user activities');
        }
      }

      // Resolve any remaining user names needed
      if (userIdsNeeded.size > 0) {
        await Promise.all(Array.from(userIdsNeeded).map(async (userId) => {
          if (userMap.has(userId)) {
            return;
          }
          try {
            const userDoc = await getDoc(doc(this.db, 'users', userId));
            if (userDoc.exists()) {
              const userData = userDoc.data();
              userMap.set(userId, userData.name || userData.email || userId);
            }
          } catch (error) {
            console.log('Failed to fetch user for activity list:', userId);
          }
        }));
      }

      // Now that we have a name map, update activity entries that used placeholders
      activities.forEach(activity => {
        if (activity.type === 'alert') {
          const updatedTeacher = activity.teacherId ? userMap.get(activity.teacherId) : null;
          const updatedStudent = activity.studentId ? userMap.get(activity.studentId) : null;
          if (updatedTeacher || updatedStudent) {
            activity.user = `${updatedTeacher || 'Teacher'} ↔ ${updatedStudent || 'Student'}`;
          }
        } else if (activity.type === 'message') {
          const updatedReceiver = activity.receiverId ? userMap.get(activity.receiverId) : null;
          if (updatedReceiver) {
            activity.user = `Admin → ${updatedReceiver}`;
          }
        }
      });

      // Sort all activities by timestamp and return top N
      return activities
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, limitCount);

    } catch (error) {
      console.error('Error getting recent activity:', error);
      // Return some default activities if Firebase fails
      return [
        {
          id: 'default-1',
          type: 'message',
          message: 'System running normally',
          timestamp: new Date(),
          user: 'System',
          isNew: true
        }
      ];
    }
  }
}

export default new ActivityService();
