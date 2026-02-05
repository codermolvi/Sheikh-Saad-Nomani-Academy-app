/**
 * MessageMonitoringService - Real-time monitoring of messages from Firestore
 * Listens to messages and conversations collections for admin oversight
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

class MessageMonitoringService extends EventTarget {
  constructor() {
    super();
    this.isListening = false;
    this.messagesUnsubscribe = null;
    this.conversationsUnsubscribe = null;
    this.messageHistory = [];
    this.activeConversations = [];
    this.isInitialLoad = true;
    this.lastProcessedTimestamp = null;
    
    // Load last processed timestamp from localStorage
    const stored = localStorage.getItem('messageMonitoring_lastProcessed');
    if (stored) {
      this.lastProcessedTimestamp = new Date(stored);
    }
  }

  /**
   * Start listening to real-time messages and conversations
   */
  startMonitoring() {
    if (this.isListening) {
      console.warn('🔍 Message monitoring already active');
      return;
    }

    console.log('💬 Starting real-time message monitoring...');
    
    try {
      // Monitor recent messages
      this.startMessagesMonitoring();
      
      // Monitor active conversations
      this.startConversationsMonitoring();

      this.isListening = true;
      this.dispatchEvent(new CustomEvent('monitoringStarted'));
      console.log('✅ Message monitoring started successfully');
      
    } catch (error) {
      console.error('❌ Failed to start message monitoring:', error);
      this.dispatchEvent(new CustomEvent('monitoringError', { detail: error }));
    }
  }

  /**
   * Start monitoring messages collection
   */
  startMessagesMonitoring() {
    // Query messages collection, ordered by timestamp (newest first)
    const messagesQuery = query(
      collection(db, 'messages'),
      orderBy('timestamp', 'desc'),
      limit(50) // Limit to last 50 messages for performance
    );

    this.messagesUnsubscribe = onSnapshot(messagesQuery, 
      (snapshot) => this.handleMessagesSnapshot(snapshot),
      (error) => this.handleError('messages', error)
    );
  }

  /**
   * Start monitoring conversations collection
   */
  startConversationsMonitoring() {
    // Query conversations collection, ordered by last message time
    const conversationsQuery = query(
      collection(db, 'conversations'),
      orderBy('lastMessageTime', 'desc'),
      limit(20) // Limit to last 20 conversations
    );

    this.conversationsUnsubscribe = onSnapshot(conversationsQuery, 
      (snapshot) => this.handleConversationsSnapshot(snapshot),
      (error) => this.handleError('conversations', error)
    );
  }

  /**
   * Stop listening to messages and conversations
   */
  stopMonitoring() {
    if (this.messagesUnsubscribe) {
      this.messagesUnsubscribe();
      this.messagesUnsubscribe = null;
    }
    
    if (this.conversationsUnsubscribe) {
      this.conversationsUnsubscribe();
      this.conversationsUnsubscribe = null;
    }
    
    this.isListening = false;
    console.log('🛑 Message monitoring stopped');
    this.dispatchEvent(new CustomEvent('monitoringStopped'));
  }

  /**
   * Handle messages snapshot changes
   */
  async handleMessagesSnapshot(snapshot) {
    const changes = snapshot.docChanges();
    let processedCount = 0;
    let skippedCount = 0;
    
    for (const change of changes) {
      if (change.type === 'added') {
        const messageData = change.doc.data();
        const messageTimestamp = messageData.timestamp?.toDate() || new Date();
        
        // Skip historical messages on initial load
        if (this.isInitialLoad) {
          // Only process messages from the last 5 minutes on initial load
          const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
          if (messageTimestamp < fiveMinutesAgo) {
            skippedCount++;
            continue;
          }
        }
        
        // Skip if we've already processed this message before
        if (this.lastProcessedTimestamp && messageTimestamp <= this.lastProcessedTimestamp) {
          skippedCount++;
          continue;
        }
        
        await this.processNewMessage(change.doc);
        processedCount++;
        
        // Update last processed timestamp
        if (!this.lastProcessedTimestamp || messageTimestamp > this.lastProcessedTimestamp) {
          this.lastProcessedTimestamp = messageTimestamp;
          localStorage.setItem('messageMonitoring_lastProcessed', messageTimestamp.toISOString());
        }
      } else if (change.type === 'modified') {
        await this.processUpdatedMessage(change.doc);
        processedCount++;
      }
    }
    
    // After initial load, mark it as complete
    if (this.isInitialLoad) {
      this.isInitialLoad = false;
      console.log(`📊 Initial load complete. Processed ${processedCount} recent messages, skipped ${skippedCount} historical messages`);
    } else if (processedCount > 0) {
      console.log(`📊 Processed ${processedCount} message changes`);
    }
  }

  /**
   * Handle conversations snapshot changes
   */
  async handleConversationsSnapshot(snapshot) {
    // Only log if there are actual changes (not initial load)
    const changes = snapshot.docChanges();
    if (!this.isInitialLoad && changes.length > 0) {
      console.log(`📊 Processing ${changes.length} conversation changes`);
    }
    
    const conversations = [];
    for (const doc of snapshot.docs) {
      const enrichedConversation = await this.enrichConversationData(doc.id, doc.data());
      conversations.push(enrichedConversation);
    }
    
    this.activeConversations = conversations;
    this.dispatchEvent(new CustomEvent('conversationsUpdated', { 
      detail: conversations 
    }));
  }

  /**
   * Process a new message with complete context
   */
  async processNewMessage(docSnapshot) {
    const messageData = docSnapshot.data();
    const messageId = docSnapshot.id;

    try {
      // Enrich message with complete context
      const enrichedMessage = await this.enrichMessageData(messageId, messageData);
      
      // Add to message history
      this.messageHistory.unshift(enrichedMessage);
      
      // Keep only last 200 messages in memory
      if (this.messageHistory.length > 200) {
        this.messageHistory = this.messageHistory.slice(0, 200);
      }
      
      // Dispatch event for UI components
      this.dispatchEvent(new CustomEvent('newMessage', { 
        detail: enrichedMessage 
      }));
      
      // Only log if it's a flagged or high-severity message
      if (enrichedMessage.flagged || enrichedMessage.aiFlag || enrichedMessage.severity === 'high') {
        console.log(`⚠️ High-priority message detected: ${messageId}`, {
          sender: enrichedMessage.senderId,
          content: enrichedMessage.content?.substring(0, 50) + '...',
          severity: enrichedMessage.severity
        });
      }
      
    } catch (error) {
      console.error('❌ Failed to process message:', error);
      
      // Even if enrichment fails, dispatch basic message
      const basicMessage = { id: messageId, ...messageData, enriched: false };
      this.dispatchEvent(new CustomEvent('newMessage', { 
        detail: basicMessage 
      }));
    }
  }

  /**
   * Process updated message
   */
  async processUpdatedMessage(docSnapshot) {
    const messageData = docSnapshot.data();
    const messageId = docSnapshot.id;
    
    console.log(`💬 Updated message: ${messageId}`);
    
    // Update message in history if it exists
    const messageIndex = this.messageHistory.findIndex(msg => msg.id === messageId);
    if (messageIndex !== -1) {
      const enrichedMessage = await this.enrichMessageData(messageId, messageData);
      this.messageHistory[messageIndex] = enrichedMessage;
      
      this.dispatchEvent(new CustomEvent('messageUpdated', { 
        detail: enrichedMessage 
      }));
    }
  }

  /**
   * Enrich message data with sender, receiver, and conversation details
   */
  async enrichMessageData(messageId, messageData) {
    const enrichedMessage = {
      id: messageId,
      ...messageData,
      enriched: true,
      processedAt: new Date().toISOString()
    };

    try {
      // Get sender details
      if (messageData.senderId) {
        enrichedMessage.sender = await this.getUserDetails(messageData.senderId);
      }

      // Get receiver details
      if (messageData.receiverId) {
        enrichedMessage.receiver = await this.getUserDetails(messageData.receiverId);
      }

      // Get conversation details
      if (messageData.conversationId) {
        enrichedMessage.conversation = await this.getConversationDetails(messageData.conversationId);
      }

      // Add message analysis
      enrichedMessage.analysis = this.analyzeMessage(messageData);

    } catch (error) {
      console.error('❌ Error enriching message data:', error);
      enrichedMessage.enriched = false;
    }

    return enrichedMessage;
  }

  /**
   * Enrich conversation data with participant details
   */
  async enrichConversationData(conversationId, conversationData) {
    const enrichedConversation = {
      id: conversationId,
      ...conversationData,
      enriched: true,
      processedAt: new Date().toISOString()
    };

    try {
      // Get participant details
      if (conversationData.participants && Array.isArray(conversationData.participants)) {
        enrichedConversation.participantDetails = await Promise.all(
          conversationData.participants.map(participantId => 
            this.getUserDetails(participantId)
          )
        );
      }

      // Calculate conversation stats
      enrichedConversation.stats = await this.getConversationStats(conversationId);

    } catch (error) {
      console.error('❌ Error enriching conversation data:', error);
      enrichedConversation.enriched = false;
    }

    return enrichedConversation;
  }

  /**
   * Get user details from users collection
   */
  async getUserDetails(userId) {
    try {
      const userDoc = await getDoc(doc(db, 'users', userId));
      
      if (userDoc.exists()) {
        const data = userDoc.data();
        return {
          id: userId,
          name: data.name || data.displayName || 'Unknown User',
          email: data.email || 'Unknown Email',
          role: data.role || 'unknown',
          status: data.status || 'active',
          lastActive: data.lastActive,
          profileImage: data.profileImage
        };
      }
    } catch (error) {
      console.error('❌ Failed to fetch user details:', error);
    }
    
    return {
      id: userId,
      name: 'Unknown User',
      email: 'Unknown Email',
      role: 'unknown'
    };
  }

  /**
   * Get conversation details
   */
  async getConversationDetails(conversationId) {
    try {
      const conversationDoc = await getDoc(doc(db, 'conversations', conversationId));
      
      if (conversationDoc.exists()) {
        const data = conversationDoc.data();
        return {
          id: conversationId,
          participants: data.participants || [],
          participantRoles: data.participantRoles || [],
          participantNames: data.participantNames || [],
          createdAt: data.createdAt,
          lastMessageTime: data.lastMessageTime,
          totalUnreadCount: Object.values(data.unreadCount || {}).reduce((sum, count) => sum + count, 0)
        };
      }
    } catch (error) {
      console.error('❌ Failed to fetch conversation details:', error);
    }
    
    return {
      id: conversationId,
      participants: [],
      status: 'unknown'
    };
  }

  /**
   * Get conversation statistics
   */
  async getConversationStats(conversationId) {
    try {
      const q = query(
        collection(db, 'messages'),
        where('conversationId', '==', conversationId)
      );

      const snapshot = await getDocs(q);
      const messages = snapshot.docs.map(doc => doc.data());

      return {
        totalMessages: messages.length,
        unreadMessages: messages.filter(msg => !msg.isRead).length,
        lastActivity: messages.length > 0 ? 
          Math.max(...messages.map(msg => 
            msg.timestamp?.toDate?.()?.getTime?.() || 
            new Date(msg.createdAt).getTime() || 0
          )) : 0
      };
    } catch (error) {
      console.error('❌ Error getting conversation stats:', error);
      return {
        totalMessages: 0,
        unreadMessages: 0,
        lastActivity: 0
      };
    }
  }

  /**
   * Analyze message content for admin insights
   */
  analyzeMessage(messageData) {
    const analysis = {
      contentLength: messageData.content?.length || 0,
      wordCount: messageData.content?.split(/\s+/).length || 0,
      hasAttachments: messageData.type !== 'text',
      timestamp: messageData.timestamp?.toDate?.() || new Date(messageData.createdAt),
      isRecent: false
    };

    // Check if message is recent (last 24 hours)
    const now = new Date();
    const messageTime = analysis.timestamp;
    analysis.isRecent = (now - messageTime) < (24 * 60 * 60 * 1000);

    return analysis;
  }

  /**
   * Handle monitoring errors
   */
  handleError(source, error) {
    console.error(`❌ Message monitoring error (${source}):`, error);
    this.dispatchEvent(new CustomEvent('monitoringError', { 
      detail: { source, error } 
    }));
  }

  /**
   * Get current message history
   */
  getMessageHistory() {
    return this.messageHistory;
  }

  /**
   * Get active conversations
   */
  getActiveConversations() {
    return this.activeConversations;
  }

  /**
   * Get messaging statistics
   */
  getMessagingStats() {
    const recentMessages = this.messageHistory.filter(msg => 
      msg.analysis?.isRecent
    );

    const conversationStats = this.activeConversations.reduce((acc, conv) => {
      acc.totalUnread += conv.stats?.unreadMessages || 0;
      acc.totalMessages += conv.stats?.totalMessages || 0;
      return acc;
    }, { totalUnread: 0, totalMessages: 0 });

    return {
      recentMessagesCount: recentMessages.length,
      totalActiveConversations: this.activeConversations.length,
      ...conversationStats,
      lastUpdate: new Date().toISOString()
    };
  }

  /**
   * Get monitoring status
   */
  getStatus() {
    return {
      isListening: this.isListening,
      messageHistoryCount: this.messageHistory.length,
      activeConversationsCount: this.activeConversations.length
    };
  }
}

export default MessageMonitoringService;
