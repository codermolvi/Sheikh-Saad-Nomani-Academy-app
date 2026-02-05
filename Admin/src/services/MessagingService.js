import { db, auth } from '../config/firebase';
import {
  collection,
  query,
  where,
  getDocs,
  orderBy,
  addDoc,
  onSnapshot,
  Timestamp,
  doc,
  updateDoc,
  getDoc,
  setDoc,
  serverTimestamp
} from 'firebase/firestore';

class MessagingService {
  constructor() {
    this.db = db;
    this.unsubscribers = new Map();
    this.messagesCollection = collection(db, 'messages');
    this.conversationsCollection = collection(db, 'conversations');
    this.usersCollection = collection(db, 'users');
  }

  // Get all users (teachers and students) for admin wildcard messaging
  async getAllUsers() {
    try {
      const usersRef = collection(this.db, 'users');
      const usersQuery = query(usersRef, orderBy('createdAt', 'desc'));
      
      const usersSnapshot = await getDocs(usersQuery);
      const users = [];
      
      usersSnapshot.forEach(doc => {
        const userData = doc.data();
        users.push({
          id: doc.id,
          ...userData,
          createdAt: userData.createdAt?.toDate(),
          lastActive: userData.lastActive?.toDate()
        });
      });

      return {
        success: true,
        users
      };
    } catch (error) {
      console.error('Error getting users:', error);
      return {
        success: false,
        error: error.message,
        users: []
      };
    }
  }

  // Get all conversations from messages collection
  async getConversations() {
    try {
      const messagesRef = collection(this.db, 'messages');
      const messagesQuery = query(messagesRef, orderBy('timestamp', 'desc'));
      
      const messagesSnapshot = await getDocs(messagesQuery);
      const conversationMap = new Map();
      
      messagesSnapshot.forEach(doc => {
        const messageData = {
          id: doc.id,
          ...doc.data(),
          timestamp: doc.data().timestamp?.toDate()
        };
        
        // Create conversation key from participants
        const participants = [messageData.senderId, messageData.receiverId].sort();
        const conversationKey = participants.join('-');
        
        if (!conversationMap.has(conversationKey)) {
          conversationMap.set(conversationKey, {
            id: conversationKey,
            participants,
            messages: [],
            lastMessage: null,
            lastMessageTime: null
          });
        }
        
        const conversation = conversationMap.get(conversationKey);
        conversation.messages.push(messageData);
        
        // Update last message if this is newer
        if (!conversation.lastMessageTime || messageData.timestamp > conversation.lastMessageTime) {
          conversation.lastMessage = messageData;
          conversation.lastMessageTime = messageData.timestamp;
        }
      });

      // Convert to array and sort by last message time
      const conversations = Array.from(conversationMap.values())
        .sort((a, b) => (b.lastMessageTime || 0) - (a.lastMessageTime || 0));

      return {
        success: true,
        conversations
      };
    } catch (error) {
      console.error('Error getting conversations:', error);
      return {
        success: false,
        error: error.message,
        conversations: []
      };
    }
  }

  // Get messages for a specific conversation
  async getConversationMessages(participantId1, participantId2) {
    try {
      const messagesRef = collection(this.db, 'messages');
      
      // Query for messages between these two participants (both directions)
      const messagesQuery1 = query(
        messagesRef,
        where('senderId', '==', participantId1),
        where('receiverId', '==', participantId2),
        orderBy('timestamp', 'asc')
      );
      
      const messagesQuery2 = query(
        messagesRef,
        where('senderId', '==', participantId2),
        where('receiverId', '==', participantId1),
        orderBy('timestamp', 'asc')
      );

      const [snapshot1, snapshot2] = await Promise.all([
        getDocs(messagesQuery1),
        getDocs(messagesQuery2)
      ]);

      const messages = [];
      
      snapshot1.forEach(doc => {
        const messageData = doc.data();
        messages.push({
          id: doc.id,
          ...messageData,
          timestamp: messageData.timestamp?.toDate()
        });
      });
      
      snapshot2.forEach(doc => {
        const messageData = doc.data();
        messages.push({
          id: doc.id,
          ...messageData,
          timestamp: messageData.timestamp?.toDate()
        });
      });

      // Sort all messages by timestamp
      messages.sort((a, b) => a.timestamp - b.timestamp);

      return {
        success: true,
        messages
      };
    } catch (error) {
      console.error('Error getting conversation messages:', error);
      return {
        success: false,
        error: error.message,
        messages: []
      };
    }
  }

  // Send a message (admin can message anyone)
  async sendMessage(senderId, receiverId, content, senderName = 'Admin') {
    try {
      if (!senderId || !receiverId) {
        throw new Error('Sender and receiver are required');
      }

      const participants = [senderId, receiverId].sort();
      const conversationId = participants.join('_');

      const [senderDoc, receiverDoc] = await Promise.all([
        getDoc(doc(this.db, 'users', senderId)),
        getDoc(doc(this.db, 'users', receiverId))
      ]);

      const senderData = senderDoc.exists() ? senderDoc.data() : {};
      const receiverData = receiverDoc.exists() ? receiverDoc.data() : {};

      const senderRole = senderData.role || 'admin';
      const receiverRole = receiverData.role || 'user';
      const receiverName = receiverData.name || receiverData.username || receiverData.email || 'User';
      const resolvedSenderName = senderName || senderData.name || senderData.username || 'Admin';

      await this.ensureConversation(conversationId, participants, senderData, receiverData, senderId, receiverId);

      const messageData = {
        senderId,
        receiverId,
        senderName: resolvedSenderName,
        receiverName,
        content,
        conversationId,
        senderRole,
        receiverRole,
        timestamp: serverTimestamp(),
        createdAt: new Date().toISOString(),
        type: 'text',
        read: false,
        isRead: false,
        adminMessage: senderRole === 'admin',
        // Set seenByAdmin to false for messages NOT sent by admin
        // This ensures new messages from users show up with badge
        seenByAdmin: senderRole === 'admin' ? true : false,
        metadata: {
          senderName: resolvedSenderName,
          receiverName
        }
      };

      const docRef = await addDoc(this.messagesCollection, messageData);
      console.log('💬 [sendMessage] Message saved with seenByAdmin:', messageData.seenByAdmin, 'senderRole:', senderRole);

      await this.updateConversationMetadata(conversationId, content, senderId, receiverId);

      return {
        success: true,
        messageId: docRef.id,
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

  async ensureConversation(conversationId, participants, senderData, receiverData, senderId, receiverId) {
    const conversationRef = doc(this.db, 'conversations', conversationId);
    const conversationSnapshot = await getDoc(conversationRef);

    if (!conversationSnapshot.exists()) {
      const participantRoles = [];
      const participantNames = [];

      const senderIndexRaw = participants.indexOf(senderId);
      const receiverIndexRaw = participants.indexOf(receiverId);
      const senderIndex = senderIndexRaw >= 0 ? senderIndexRaw : 0;
      const receiverIndex = receiverIndexRaw >= 0
        ? receiverIndexRaw
        : senderIndex === 0 ? 1 : 0;

      participantRoles[senderIndex] = senderData.role || 'admin';
      participantRoles[receiverIndex] = receiverData.role || 'user';
      participantNames[senderIndex] = senderData.name || senderData.username || senderData.email || 'Admin';
      participantNames[receiverIndex] = receiverData.name || receiverData.username || receiverData.email || 'User';

      await setDoc(conversationRef, {
        id: conversationId,
        participants,
        participantRoles,
        participantNames,
        lastMessage: '',
        lastMessageTime: serverTimestamp(),
        createdAt: serverTimestamp(),
        unreadCount: {
          [participants[0]]: 0,
          [participants[1]]: 0
        }
      });
    }
  }

  async updateConversationMetadata(conversationId, lastMessage, senderId, receiverId) {
    const conversationRef = doc(this.db, 'conversations', conversationId);
    const conversationSnapshot = await getDoc(conversationRef);

    if (!conversationSnapshot.exists()) {
      return;
    }

    const data = conversationSnapshot.data() || {};
    const unreadCount = { ...(data.unreadCount || {}) };
    unreadCount[receiverId] = (unreadCount[receiverId] || 0) + 1;

    await updateDoc(conversationRef, {
      lastMessage,
      lastMessageTime: serverTimestamp(),
      unreadCount
    });
  }

  // Subscribe to real-time messages for a conversation
  subscribeToConversation(arg1, arg2, arg3) {
    let conversationId;
    let callback;

    if (typeof arg3 === 'function') {
      conversationId = [arg1, arg2].sort().join('_');
      callback = arg3;
    } else {
      conversationId = arg1;
      callback = arg2;
    }

    if (!conversationId || typeof callback !== 'function') {
      console.warn('subscribeToConversation called without proper arguments');
      return () => {};
    }

    if (this.unsubscribers.has(conversationId)) {
      this.unsubscribers.get(conversationId)();
    }

    const q = query(
      this.messagesCollection,
      where('conversationId', '==', conversationId),
      orderBy('timestamp', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const messages = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        timestamp: doc.data().timestamp?.toDate?.() || (doc.data().createdAt ? new Date(doc.data().createdAt) : new Date())
      }));

      callback({ success: true, messages });
    }, (error) => {
      console.error('Error subscribing to conversation:', error);
      callback({ success: false, error: error.message, messages: [] });
    });

    this.unsubscribers.set(conversationId, unsubscribe);
    return unsubscribe;
  }

  // Load all conversations for admin monitoring (one-time load)
  subscribeToAllConversations(callback) {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      callback({ success: false, error: 'Not authenticated', conversations: [] });
      return () => {};
    }

    const q = query(
      this.conversationsCollection,
      where('participants', 'array-contains', currentUser.uid),
      orderBy('lastMessageTime', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const conversations = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          lastMessageTime: data.lastMessageTime?.toDate?.() || data.lastMessageTime || null
        };
      });

      callback({ success: true, conversations });
    }, (error) => {
      console.error('Failed to subscribe to conversations:', error);
      callback({ success: false, error: error.message, conversations: [] });
    });

    return unsubscribe;
  }

  // Mark message as read
  async markMessageAsRead(messageId) {
    try {
      const messageRef = doc(this.db, 'messages', messageId);
      await updateDoc(messageRef, {
        read: true,
        readAt: Timestamp.now()
      });

      return {
        success: true,
        message: 'Message marked as read'
      };
    } catch (error) {
      console.error('Error marking message as read:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Mark conversation as seen by admin
  async markConversationAsSeenByAdmin(conversationId, adminUserId) {
    try {
      console.log(`🔍 [markConversationAsSeenByAdmin] Starting for conversation: ${conversationId}, admin: ${adminUserId}`);

      // Store the timestamp when admin viewed this conversation
      const viewTimestamp = Timestamp.now();

      // Get all messages in the conversation that are not already marked as seen
      const messagesQuery = query(
        this.messagesCollection,
        where('conversationId', '==', conversationId)
      );

      const messagesSnapshot = await getDocs(messagesQuery);
      const batch = [];
      let totalMessages = 0;
      let adminOwnMessages = 0;
      let alreadySeenMessages = 0;
      let toBeMarked = 0;

      // Mark all messages in the conversation as seen by admin
      messagesSnapshot.forEach((docSnapshot) => {
        totalMessages++;
        const messageData = docSnapshot.data();

        console.log(`   📧 Message ${docSnapshot.id}:`, {
          senderId: messageData.senderId,
          seenByAdmin: messageData.seenByAdmin,
          hasField: messageData.hasOwnProperty('seenByAdmin'),
          content: (messageData.content || '').substring(0, 30) + '...'
        });

        // Only update messages that:
        // 1. Were not sent by admin AND
        // 2. Are not already marked as seen
        if (messageData.senderId === adminUserId) {
          adminOwnMessages++;
        } else if (messageData.seenByAdmin === true) {
          alreadySeenMessages++;
        } else {
          toBeMarked++;
          const messageRef = doc(this.db, 'messages', docSnapshot.id);
          batch.push(
            updateDoc(messageRef, {
              seenByAdmin: true,
              seenByAdminAt: viewTimestamp
            })
          );
        }
      });

      console.log(`   📊 Summary: Total=${totalMessages}, AdminOwn=${adminOwnMessages}, AlreadySeen=${alreadySeenMessages}, ToMark=${toBeMarked}`);

      // Execute all updates
      if (batch.length > 0) {
        console.log(`   ⏳ Updating ${batch.length} messages...`);
        await Promise.all(batch);
        console.log(`   ✅ Successfully marked ${batch.length} messages as seen`);
      } else {
        console.log(`   ℹ️ No messages to mark as seen`);
      }

      // Also update the conversation document to track last admin view time
      try {
        const conversationRef = doc(this.conversationsCollection, conversationId);
        await updateDoc(conversationRef, {
          lastAdminViewedAt: viewTimestamp
        });
      } catch (convError) {
        console.log('   ⚠️ Could not update conversation lastAdminViewedAt:', convError.message);
      }

      return {
        success: true,
        markedCount: batch.length,
        message: `${batch.length} message(s) marked as seen by admin`
      };
    } catch (error) {
      console.error('❌ [markConversationAsSeenByAdmin] Error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Get unseen flagged messages count for admin
  async getUnseenFlaggedMessagesCount() {
    try {
      const messagesQuery = query(
        this.messagesCollection,
        where('flagged', '==', true),
        where('seenByAdmin', '!=', true)
      );

      const snapshot = await getDocs(messagesQuery);

      return {
        success: true,
        count: snapshot.size
      };
    } catch (error) {
      console.error('Error getting unseen flagged messages count:', error);
      return {
        success: false,
        count: 0,
        error: error.message
      };
    }
  }

  // Get unseen message count for a specific conversation (for admin)
  async getUnseenMessageCountForConversation(conversationId, adminUserId) {
    try {
      // Get all messages in the conversation
      const allMessagesQuery = query(
        this.messagesCollection,
        where('conversationId', '==', conversationId)
      );

      const allSnapshot = await getDocs(allMessagesQuery);
      let unseenCount = 0;

      allSnapshot.forEach(doc => {
        const data = doc.data();

        // IMPORTANT: Only count messages where seenByAdmin is explicitly set to false
        // If seenByAdmin field doesn't exist (undefined), we assume it's an OLD message
        // that existed before this feature was added, so we treat it as already seen.
        //
        // This prevents showing badges for all historical messages.
        //
        // Count a message as unseen ONLY if:
        // 1. It was NOT sent by admin AND
        // 2. seenByAdmin field EXISTS and is explicitly FALSE
        const hasSeenField = data.hasOwnProperty('seenByAdmin');
        const isExplicitlyUnseen = hasSeenField && data.seenByAdmin === false;

        if (data.senderId !== adminUserId && isExplicitlyUnseen) {
          unseenCount++;
        }
      });

      return {
        success: true,
        count: unseenCount
      };
    } catch (error) {
      console.error('Error getting unseen message count for conversation:', error);
      return {
        success: false,
        count: 0,
        error: error.message
      };
    }
  }

  // Cleanup all subscriptions
  cleanup() {
    this.unsubscribers.forEach(unsubscribe => unsubscribe());
    this.unsubscribers.clear();
  }
}

export default new MessagingService();
