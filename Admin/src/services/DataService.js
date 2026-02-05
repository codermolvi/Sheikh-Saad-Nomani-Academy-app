import { db } from '../config/firebase';
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  orderBy, 
  limit, 
  startAfter,
  getDoc, 
  doc, 
  updateDoc,
  deleteDoc,
  addDoc,
  Timestamp,
  getCountFromServer
} from 'firebase/firestore';

class DataService {
  constructor() {
    this.db = db;
  }

  async getUsers(page = 1, pageSize = 10, filters = {}) {
    try {
      const usersRef = collection(this.db, 'users');
      const effectivePageSize = Math.min(pageSize, 100);

      const filterConstraints = [];
      if (filters.role) {
        filterConstraints.push(where('role', '==', filters.role));
      }
      if (filters.isActive !== undefined) {
        filterConstraints.push(where('isActive', '==', filters.isActive));
      }

      const baseQuery = query(usersRef, ...filterConstraints, orderBy('createdAt', 'desc'));
      const countQuery = query(usersRef, ...filterConstraints);

      const skip = Math.max(page - 1, 0) * effectivePageSize;
      let pageQuery = query(baseQuery, limit(effectivePageSize));

      if (skip > 0) {
        const skipSnapshot = await getDocs(query(baseQuery, limit(skip)));
        const lastVisible = skipSnapshot.docs[skipSnapshot.docs.length - 1];
        if (lastVisible) {
          pageQuery = query(baseQuery, startAfter(lastVisible), limit(effectivePageSize));
        }
      }

      const [countSnapshot, pageSnapshot] = await Promise.all([
        getCountFromServer(countQuery),
        getDocs(pageQuery)
      ]);

      const total = countSnapshot.data().count;

      const users = pageSnapshot.docs.map(docSnap => {
        const userData = docSnap.data();
        return {
          id: docSnap.id,
          ...userData,
          createdAt: userData.createdAt?.toDate(),
          updatedAt: userData.updatedAt?.toDate()
        };
      });

      return {
        success: true,
        users,
        total,
        page,
        totalPages: Math.max(1, Math.ceil(total / effectivePageSize))
      };
    } catch (error) {
      console.error('Error getting users:', error);
      return {
        success: false,
        error: error.message,
        users: [],
        total: 0
      };
    }
  }

  async getMessages(page = 1, pageSize = 20, filters = {}) {
    try {
      const messagesRef = collection(this.db, 'messages');
      const effectivePageSize = Math.min(pageSize, 100);

      // If userId filter is provided, we need to get messages where user is EITHER sender OR recipient
      // Firestore doesn't support OR, so we make two queries and merge
      if (filters.userId) {
        const userId = filters.userId;

        // Query 1: Messages sent BY this user
        const sentQuery = query(
          messagesRef,
          where('senderId', '==', userId),
          orderBy('timestamp', 'desc'),
          limit(effectivePageSize)
        );

        // Query 2: Messages sent TO this user
        const receivedQuery = query(
          messagesRef,
          where('recipientId', '==', userId),
          orderBy('timestamp', 'desc'),
          limit(effectivePageSize)
        );

        const [sentSnapshot, receivedSnapshot] = await Promise.all([
          getDocs(sentQuery),
          getDocs(receivedQuery)
        ]);

        // Merge and deduplicate
        const messagesMap = new Map();

        sentSnapshot.docs.forEach(docSnap => {
          const messageData = docSnap.data();
          messagesMap.set(docSnap.id, {
            id: docSnap.id,
            ...messageData,
            timestamp: messageData.timestamp?.toDate()
          });
        });

        receivedSnapshot.docs.forEach(docSnap => {
          const messageData = docSnap.data();
          if (!messagesMap.has(docSnap.id)) {
            messagesMap.set(docSnap.id, {
              id: docSnap.id,
              ...messageData,
              timestamp: messageData.timestamp?.toDate()
            });
          }
        });

        // Convert to array and sort by timestamp
        const messages = Array.from(messagesMap.values()).sort((a, b) => {
          const aTime = a.timestamp || new Date(0);
          const bTime = b.timestamp || new Date(0);
          return bTime - aTime;
        });

        return {
          success: true,
          messages,
          total: messages.length,
          page: 1,
          totalPages: 1
        };
      }

      // Original query logic for other filters
      const filterConstraints = [];
      if (filters.flagged !== undefined) {
        filterConstraints.push(where('flagged', '==', filters.flagged));
      }
      if (filters.senderId) {
        filterConstraints.push(where('senderId', '==', filters.senderId));
      }

      const baseQuery = query(messagesRef, ...filterConstraints, orderBy('timestamp', 'desc'));
      const countQuery = query(messagesRef, ...filterConstraints);

      const skip = Math.max(page - 1, 0) * effectivePageSize;
      let pageQuery = query(baseQuery, limit(effectivePageSize));

      if (skip > 0) {
        const skipSnapshot = await getDocs(query(baseQuery, limit(skip)));
        const lastVisible = skipSnapshot.docs[skipSnapshot.docs.length - 1];
        if (lastVisible) {
          pageQuery = query(baseQuery, startAfter(lastVisible), limit(effectivePageSize));
        }
      }

      const [countSnapshot, pageSnapshot] = await Promise.all([
        getCountFromServer(countQuery),
        getDocs(pageQuery)
      ]);

      const total = countSnapshot.data().count;

      const messages = pageSnapshot.docs.map(docSnap => {
        const messageData = docSnap.data();
        return {
          id: docSnap.id,
          ...messageData,
          timestamp: messageData.timestamp?.toDate()
        };
      });

      return {
        success: true,
        messages,
        total,
        page,
        totalPages: Math.max(1, Math.ceil(total / effectivePageSize))
      };
    } catch (error) {
      console.error('Error getting messages:', error);
      return {
        success: false,
        error: error.message,
        messages: [],
        total: 0
      };
    }
  }

  async getCalls(page = 1, pageSize = 20, filters = {}) {
    try {
      const callsRef = collection(this.db, 'calls');
      const effectivePageSize = Math.min(pageSize, 100);

      const filterConstraints = [];
      if (filters.status) {
        filterConstraints.push(where('status', '==', filters.status));
      }
      if (filters.teacherId) {
        filterConstraints.push(where('teacherId', '==', filters.teacherId));
      }

      const baseQuery = query(callsRef, ...filterConstraints, orderBy('createdAt', 'desc'));
      const countQuery = query(callsRef, ...filterConstraints);

      const skip = Math.max(page - 1, 0) * effectivePageSize;
      let pageQuery = query(baseQuery, limit(effectivePageSize));

      if (skip > 0) {
        const skipSnapshot = await getDocs(query(baseQuery, limit(skip)));
        const lastVisible = skipSnapshot.docs[skipSnapshot.docs.length - 1];
        if (lastVisible) {
          pageQuery = query(baseQuery, startAfter(lastVisible), limit(effectivePageSize));
        }
      }

      const [countSnapshot, pageSnapshot] = await Promise.all([
        getCountFromServer(countQuery),
        getDocs(pageQuery)
      ]);

      const total = countSnapshot.data().count;

      const calls = pageSnapshot.docs.map(docSnap => {
        const callData = docSnap.data();
        return {
          id: docSnap.id,
          ...callData,
          createdAt: callData.createdAt?.toDate(),
          endedAt: callData.endedAt?.toDate()
        };
      });

      return {
        success: true,
        calls,
        total,
        page,
        totalPages: Math.max(1, Math.ceil(total / effectivePageSize))
      };
    } catch (error) {
      console.error('Error getting calls:', error);
      return {
        success: false,
        error: error.message,
        calls: [],
        total: 0
      };
    }
  }

  async updateUser(userId, updateData) {
    try {
      const userRef = doc(this.db, 'users', userId);
      await updateDoc(userRef, {
        ...updateData,
        updatedAt: Timestamp.now()
      });

      return {
        success: true,
        message: 'User updated successfully'
      };
    } catch (error) {
      console.error('Error updating user:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  async deleteUser(userId) {
    try {
      const userRef = doc(this.db, 'users', userId);
      await deleteDoc(userRef);

      return {
        success: true,
        message: 'User deleted successfully'
      };
    } catch (error) {
      console.error('Error deleting user:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  async createUser(userData) {
    try {
      const usersRef = collection(this.db, 'users');
      const docRef = await addDoc(usersRef, {
        ...userData,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      });

      return {
        success: true,
        id: docRef.id,
        message: 'User created successfully'
      };
    } catch (error) {
      console.error('Error creating user:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  async flagMessage(messageId, reason = 'Admin flagged') {
    try {
      const messageRef = doc(this.db, 'messages', messageId);
      await updateDoc(messageRef, {
        flagged: true,
        flagReason: reason,
        flaggedAt: Timestamp.now(),
        flaggedBy: 'admin'
      });

      return {
        success: true,
        message: 'Message flagged successfully'
      };
    } catch (error) {
      console.error('Error flagging message:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  async unflagMessage(messageId) {
    try {
      const messageRef = doc(this.db, 'messages', messageId);
      await updateDoc(messageRef, {
        flagged: false,
        flagReason: null,
        flaggedAt: null,
        flaggedBy: null
      });

      return {
        success: true,
        message: 'Message unflagged successfully'
      };
    } catch (error) {
      console.error('Error unflagging message:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  async deleteMessage(messageId) {
    try {
      const messageRef = doc(this.db, 'messages', messageId);
      await deleteDoc(messageRef);

      return {
        success: true,
        message: 'Message deleted successfully'
      };
    } catch (error) {
      console.error('Error deleting message:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Send message via REST API (compatible with Student/Teacher apps)
  async sendMessage({ senderId, recipientId, content, senderName, receiverName, senderRole, receiverRole, type = 'text' }) {
    try {
      const { API_BASE_URL } = await import('../config/environment.js');

      const response = await fetch(`${API_BASE_URL}/messages/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          senderId,
          receiverId: recipientId,
          content,
          senderName,
          receiverName,
          senderRole,
          receiverRole,
          type
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to send message');
      }

      return {
        success: true,
        data: data,
        message: 'Message sent successfully'
      };
    } catch (error) {
      console.error('Error sending message:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Legacy Firestore-only method (kept for compatibility)
  async sendMessageFirestore({ senderId, recipientId, content, type = 'text' }) {
    try {
      const messagesRef = collection(this.db, 'messages');
      const docRef = await addDoc(messagesRef, {
        senderId,
        recipientId,
        content,
        type,
        timestamp: Timestamp.now(),
        read: false,
        flagged: false,
        createdAt: new Date().toISOString()
      });

      return {
        success: true,
        data: {
          id: docRef.id
        },
        message: 'Message sent successfully'
      };
    } catch (error) {
      console.error('Error sending message:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }
}

export default new DataService();
