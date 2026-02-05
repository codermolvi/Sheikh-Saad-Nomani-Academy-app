import React, { useState, useEffect, useRef } from 'react';
import {
  Box,
  Typography,
  Paper,
  List,
  ListItem,
  ListItemText,
  ListItemAvatar,
  Avatar,
  TextField,
  Button,
  Divider,
  Chip,
  Alert,
  Grid,
  Tabs,
  Tab,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  IconButton,
  InputAdornment,
  Container,
  CircularProgress,
  Badge
} from '@mui/material';
import {
  Send as SendIcon,
  Warning as WarningIcon,
  Person as PersonIcon,
  Add as AddIcon,
  Search as SearchIcon,
  Chat as ChatIcon,
  Shield as ShieldIcon,
  School as TeacherIcon,
  Groups as StudentsIcon,
  AdminPanelSettings as AdminIcon
} from '@mui/icons-material';
import MessagingService from '../services/MessagingService';
import { useCache } from '../contexts/CacheContext';

function Messages({ user }) {
  console.log('🚀🚀🚀 Messages component loaded - LATEST VERSION - TIMESTAMP:', new Date().toISOString());

  const [activeTab, setActiveTab] = useState(0); // 0 = admin messaging, 1 = monitoring
  const [adminConversations, setAdminConversations] = useState([]); // Admin's own conversations
  const [allConversations, setAllConversations] = useState([]); // All teacher-student conversations for monitoring
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState([]);
  const [newChatDialogOpen, setNewChatDialogOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [usernameLookup, setUsernameLookup] = useState(new Map());
  const [sendingMessage, setSendingMessage] = useState(false);
  const [conversationSubscription, setConversationSubscription] = useState(null);
  const [messageSubscription, setMessageSubscription] = useState(null);
  const messagesEndRef = useRef(null);
  const cache = useCache();

  useEffect(() => {
    const initializeData = async () => {
      setLoading(true);
      try {
        // Load users first and wait for completion
        await loadUsers();
        // Load conversations after users are loaded
        loadConversations();
      } catch (error) {
        console.error('Failed to initialize messaging data:', error);
        setLoading(false);
      }
    };

    initializeData();
    
    return () => {
      // Cleanup subscriptions
      if (conversationSubscription) {
        conversationSubscription();
      }
      if (messageSubscription) {
        messageSubscription();
      }
      MessagingService.cleanup();
    };
  }, []);

  // Load conversations only once when users are ready (prevent infinite loop)
  const conversationsLoadedRef = useRef(false);
  useEffect(() => {
    if (usernameLookup.size > 0 && users.length > 0 && !conversationsLoadedRef.current) {
      conversationsLoadedRef.current = true;
      loadConversations();
    }
  }, [usernameLookup.size, users.length]); // Use .size and .length to avoid dependency issues

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Subscribe to real-time messages for selected conversation
  useEffect(() => {
    if (!selectedConversation || !selectedConversation.participants || selectedConversation.participants.length < 2) {
      return;
    }

    console.log('🔔 Setting up real-time message listener for:', selectedConversation.id);

    const [participant1, participant2] = selectedConversation.participants;

    // Subscribe to real-time messages
    const unsubscribe = MessagingService.subscribeToConversation(
      participant1,
      participant2,
      (result) => {
        if (result.success && result.messages) {

          // Format messages for display
          const formattedMessages = result.messages.map(message => {
            let senderName = message.senderName || message.senderId;
            const senderFromLookup = usernameLookup.get(message.senderId);

            if (senderFromLookup) {
              senderName = senderFromLookup;
            } else if (message.senderId && message.senderId.includes('_gmail_com_')) {
              senderName = message.senderId.replace(/_gmail_com_.*/, '').replace(/_/g, '');
            }

            return {
              id: message.id,
              sender: {
                name: senderName,
                role: message.adminMessage || message.senderRole === 'admin' ? 'admin' : 'user'
              },
              content: message.content,
              timestamp: message.timestamp,
              aiAnalysis: {
                flagged: message.flagged || false,
                reason: message.flagReason || null
              }
            };
          });

          setMessages(formattedMessages);
        }
      }
    );

    setMessageSubscription(() => unsubscribe);

    // Cleanup subscription when conversation changes or component unmounts
    return () => {
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [selectedConversation, usernameLookup]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadConversations = async () => {
    try {
      const adminUserId = user?.id || user?.uid;

      // Clean up existing subscription before creating new one
      if (conversationSubscription) {
        conversationSubscription();
        setConversationSubscription(null);
      }

      // Subscribe to real-time conversations from Firebase
      const unsubscribe = MessagingService.subscribeToAllConversations(async (result) => {

        if (result.success && result.conversations && result.conversations.length > 0) {
          const adminConvs = []; // Conversations where admin is a participant
          const monitorConvs = []; // All other teacher-student conversations

          // Process conversations sequentially to calculate unseen counts
          for (const conv of result.conversations) {
            // Get participant names and roles (optimized lookup)
            const participantDetails = conv.participants.map(participantId => {
              const userFromLookup = usernameLookup.get(participantId);

              // Use cached lookup data instead of searching arrays
              if (userFromLookup) {
                const userData = users.find(u => u.id === participantId);
                return {
                  id: participantId,
                  name: userFromLookup,
                  role: userData?.role || 'user'
                };
              }

              // Fallback for IDs not in lookup
              let name = 'Unknown';
              if (participantId && participantId.includes('_gmail_com_')) {
                name = participantId.replace(/_gmail_com_.*/, '').replace(/_/g, '');
              } else {
                name = participantId || 'Unknown';
              }

              return { id: participantId, name, role: 'user' };
            });

            const participantNames = participantDetails.map(p => p.name);

            // Check if admin is a participant (by ID or by role)
            const isAdminConversation = conv.participants.includes(adminUserId) ||
                                       participantDetails.some(p => p.role === 'admin');

            // For admin conversations, show only the other person's name
            // For monitoring conversations, show both participants
            let displayName;
            if (isAdminConversation) {
              // Filter out admin's name and show only the other person
              const otherParticipants = participantDetails.filter(p => p.id !== adminUserId && p.role !== 'admin');
              displayName = otherParticipants.map(p => p.name).join(', ');
            } else {
              // For monitoring, show both participants
              displayName = participantNames.join(' ↔ ');
            }

            // Calculate unseen message count for this conversation
            let unseenCount = 0;
            try {
              const unseenResult = await MessagingService.getUnseenMessageCountForConversation(conv.id, adminUserId);
              unseenCount = unseenResult.success ? unseenResult.count : 0;
            } catch (error) {
              console.error('Failed to get unseen count for conversation:', conv.id, error);
            }

            const formattedConv = {
              ...conv,
              user: {
                name: displayName,
                role: 'conversation'
              },
              participantNames,
              participantDetails,
              lastMessage: {
                content: conv.lastMessage?.content || 'No messages yet',
                timestamp: conv.lastMessage?.timestamp || new Date()
              },
              unreadCount: unseenCount
            };

            // Separate admin conversations from monitoring conversations
            // ONLY show conversations WITHOUT admin in the monitoring tab
            if (isAdminConversation) {
              adminConvs.push(formattedConv);
            } else {
              monitorConvs.push(formattedConv);
            }
          }

          setAdminConversations(adminConvs);
          setAllConversations(monitorConvs);
        } else {
          setAdminConversations([]);
          setAllConversations([]);
        }

        // Set loading to false after first data load
        setLoading(false);
      });

      setConversationSubscription(unsubscribe);

      // Also set loading to false after a timeout in case no data comes
      setTimeout(() => {
        setLoading(false);
      }, 5000);

    } catch (error) {
      console.error('❌ Failed to load conversations:', error);
      setLoading(false);
    }
  };




  const loadUsers = async () => {
    try {
      const result = await MessagingService.getAllUsers();

      if (result.success) {
        // Filter out system admin accounts (keep only real users)
        const filteredUsers = result.users.filter(u => {
          // Keep all non-admin users
          if (u.role !== 'admin') return true;

          // For admin users, only keep those with Firebase Auth UID
          // (not system-generated IDs like admin_system_*)
          const userId = u.id || u.uid;
          return userId && !userId.startsWith('admin_system_');
        });

        console.log('📋 Loaded users:', filteredUsers.length, '(filtered out system admins)');

        setUsers(filteredUsers);

        // Build username lookup map
        const lookup = new Map();
        filteredUsers.forEach(user => {
          const displayName = user.name || user.email || user.displayName;
          lookup.set(user.id, displayName);

          // Also add UID-based lookup for admins with Firebase Auth
          if (user.uid && user.uid !== user.id) {
            lookup.set(user.uid, displayName);
          }

          // Also add email-based lookup for Firebase IDs
          if (user.email) {
            const emailId = user.email.replace(/[@.]/g, '_');
            lookup.set(emailId, displayName);
          }
        });
        setUsernameLookup(lookup);
      } else {
        console.error('Failed to load users:', result.error);
        setLoading(false);
      }
    } catch (error) {
      console.error('Failed to load users:', error);
      setLoading(false);
    }
  };



  const handleSendMessage = async () => {
    if (!newMessage.trim() || !selectedConversation || sendingMessage) return;

    try {
      setSendingMessage(true);
      
      // Get admin user ID
      const adminUserId = user?.id || user?.uid || 'admin';
      console.log('📤 Admin sending message:');
      console.log('   Admin ID:', adminUserId);
      console.log('   Admin name:', user?.name || user?.email);

      // Determine recipient ID from conversation participants
      let recipientId;
      if (selectedConversation.participants && selectedConversation.participants.length >= 2) {
        recipientId = selectedConversation.participants.find(p => p !== adminUserId);
      } else if (selectedConversation.targetUserId) {
        recipientId = selectedConversation.targetUserId;
      }

      console.log('   Recipient ID:', recipientId);
      console.log('   Conversation ID:', [adminUserId, recipientId].sort().join('_'));

      if (!recipientId) {
        throw new Error('Could not determine recipient');
      }

      // Send message via Firebase
      const result = await MessagingService.sendMessage(
        adminUserId,
        recipientId,
        newMessage,
        user?.name || user?.email || 'Admin'
      );

      console.log('   Result:', result.success ? '✅ Success' : '❌ Failed', result.error || '');

      if (result.success) {
        setNewMessage('');
        // Real-time listener will automatically add the message to the UI
      } else {
        throw new Error(result.error);
      }
      
    } catch (error) {
      console.error('Failed to send message:', error);
      alert('Failed to send message: ' + error.message);
    } finally {
      setSendingMessage(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleSelectConversation = async (conversation) => {
    console.log('🖱️ [handleSelectConversation] Clicked conversation:', {
      id: conversation?.id,
      name: conversation?.user?.name,
      unreadCount: conversation?.unreadCount,
      participants: conversation?.participants
    });

    setSelectedConversation(conversation);
    // Messages will be loaded via the useEffect real-time subscription

    // Mark conversation as seen by admin
    if (conversation && conversation.id) {
      const adminUserId = user?.id || user?.uid;
      console.log('👤 [handleSelectConversation] Admin user ID:', adminUserId);

      if (adminUserId) {
        try {
          console.log('⏳ [handleSelectConversation] Calling markConversationAsSeenByAdmin...');
          const result = await MessagingService.markConversationAsSeenByAdmin(conversation.id, adminUserId);
          console.log('✅ [handleSelectConversation] Mark as seen result:', result);

          // Update the unreadCount for this conversation in local state
          setAdminConversations(prev =>
            prev.map(conv =>
              conv.id === conversation.id
                ? { ...conv, unreadCount: 0 }
                : conv
            )
          );

          setAllConversations(prev =>
            prev.map(conv =>
              conv.id === conversation.id
                ? { ...conv, unreadCount: 0 }
                : conv
            )
          );

          // Dispatch custom event to trigger badge refresh
          window.dispatchEvent(new CustomEvent('conversationSeenByAdmin'));
        } catch (error) {
          console.error('❌ [handleSelectConversation] Failed to mark conversation as seen:', error);
        }
      } else {
        console.error('❌ [handleSelectConversation] No admin user ID available!');
      }
    } else {
      console.error('❌ [handleSelectConversation] No conversation or conversation ID!');
    }
  };

  const handleStartNewChat = () => {
    setNewChatDialogOpen(true);
  };

  const handleCreateNewChat = async () => {
    if (!selectedUserId) return;

    const selectedUser = users.find(u => u.id === selectedUserId);
    if (!selectedUser) return;

    const adminUserId = user?.id || user?.uid || 'admin';
    const targetUserId = selectedUser.id;

    // Check if conversation already exists in admin conversations
    const existingConversation = adminConversations.find(conv =>
      conv.participants.includes(adminUserId) && conv.participants.includes(targetUserId)
    );

    if (existingConversation) {
      setSelectedConversation(existingConversation);
      // Messages will be loaded via the useEffect real-time subscription
    } else {
      // Create new conversation object (it will be saved to Firebase when first message is sent)
      const newConversation = {
        id: [adminUserId, targetUserId].sort().join('-'),
        user: {
          name: selectedUser.name || selectedUser.email || selectedUser.displayName || 'User',
          role: 'conversation'
        },
        participants: [adminUserId, targetUserId],
        participantNames: ['Admin', selectedUser.name || selectedUser.email || selectedUser.displayName],
        participantDetails: [
          { id: adminUserId, name: 'Admin', role: 'admin' },
          { id: targetUserId, name: selectedUser.name || selectedUser.email || 'User', role: selectedUser.role || 'user' }
        ],
        targetUserId: targetUserId,
        lastMessage: { content: 'Start new conversation...', timestamp: new Date() },
        unreadCount: 0
      };

      setSelectedConversation(newConversation);
      setMessages([]);
    }

    setNewChatDialogOpen(false);
    setSelectedUserId('');
    setSearchTerm('');
  };

  const handleTabChange = (event, newValue) => {
    setActiveTab(newValue);
    // Clear selected conversation when switching tabs
    setSelectedConversation(null);
    setMessages([]);
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" height="50vh">
        <Typography>Loading messages...</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3, height: 'calc(100vh - 64px)', display: 'flex', flexDirection: 'column' }}>
      {/* Fixed Header Section */}
      <Box sx={{ flexShrink: 0, mb: 2 }}>
        <Typography variant="h4" gutterBottom>
          Admin Messaging System
        </Typography>

        <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
          As an admin, you have wildcard access to message any user in the system
        </Typography>

        {/* Tabs */}
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={activeTab} onChange={handleTabChange}>
            <Tab label="Admin Messaging" icon={<ChatIcon />} iconPosition="start" />
            <Tab label="Message Monitoring" icon={<ShieldIcon />} iconPosition="start" />
          </Tabs>
        </Box>
      </Box>

      {/* Scrollable Content Section */}
      <Box sx={{ flex: 1, minHeight: 0 }}>
        {activeTab === 0 ? (
          // Admin Messaging Tab
          <Grid container spacing={2} sx={{ height: '100%' }}>
          {/* Left Panel: Users & Conversations */}
          <Grid item xs={4}>
            <Paper sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              {/* Header with New Chat Button */}
              <Box sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: 1, borderColor: 'divider', flexShrink: 0 }}>
                <Typography variant="h6">Conversations</Typography>
                <Button
                  startIcon={<AddIcon />}
                  variant="contained"
                  size="small"
                  onClick={handleStartNewChat}
                  color="primary"
                >
                  New
                </Button>
              </Box>

              {/* Search Bar */}
              <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider', flexShrink: 0 }}>
                <TextField
                  fullWidth
                  size="small"
                  placeholder="Search conversations..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon />
                      </InputAdornment>
                    ),
                  }}
                />
              </Box>
              
              {/* Recent Conversations Only */}
              <Box sx={{ flex: 1, overflow: 'auto' }}>
                {adminConversations.length > 0 ? (
                  <>
                    <Typography variant="subtitle2" sx={{ p: 2, pb: 1, color: 'text.secondary', fontWeight: 600 }}>
                      My Conversations ({adminConversations.length})
                    </Typography>
                    <List>
                      {adminConversations
                        .filter(conversation =>
                          conversation.user.name?.toLowerCase().includes(searchTerm.toLowerCase())
                        )
                        .map((conversation) => (
                        <ListItem
                          key={conversation.id}
                          button
                          selected={selectedConversation?.id === conversation.id}
                          onClick={() => {
                            console.log('⚡ CLICK EVENT FIRED on conversation:', conversation.user.name);
                            handleSelectConversation(conversation);
                          }}
                          sx={{
                            py: 1.5,
                            backgroundColor: selectedConversation?.id === conversation.id ? 'rgba(143, 163, 30, 0.12)' : 'transparent',
                            '&:hover': {
                              backgroundColor: selectedConversation?.id === conversation.id ? 'rgba(143, 163, 30, 0.16)' : 'rgba(143, 163, 30, 0.08)'
                            }
                          }}
                        >
                          <ListItemAvatar>
                            <Avatar>
                              <PersonIcon />
                            </Avatar>
                          </ListItemAvatar>
                          <ListItemText
                            primary={
                              <Typography variant="body1" fontWeight={500}>
                                {conversation.user.name}
                              </Typography>
                            }
                            secondary={
                              <Typography
                                variant="body2"
                                color="text.secondary"
                                sx={{
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  display: '-webkit-box',
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: 'vertical',
                                  mt: 0.5
                                }}
                              >
                                {conversation.lastMessage.content}
                              </Typography>
                            }
                          />
                          {conversation.unreadCount > 0 && (
                            <Badge badgeContent={conversation.unreadCount} color="error" />
                          )}
                        </ListItem>
                      ))}
                    </List>
                  </>
                ) : (
                  <Box sx={{ p: 3, textAlign: 'center' }}>
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                      No recent conversations
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Use "New Chat" button to start a conversation
                    </Typography>
                  </Box>
                )}
              </Box>
            </Paper>
          </Grid>

          {/* Messages View */}
          <Grid item xs={8}>
          <Paper sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            {selectedConversation ? (
              <>
                {/* Header */}
                <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider', flexShrink: 0 }}>
                  <Typography variant="h6">
                    {selectedConversation.user.name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Role: {selectedConversation.user.role}
                  </Typography>
                </Box>

                {/* Messages */}
                <Box sx={{ flex: 1, overflow: 'auto', p: 1 }}>
                  {messages.map((message) => (
                    <Box 
                      key={message.id}
                      sx={{
                        mb: 1,
                        p: 1,
                        backgroundColor: message.sender.name === (user.name || user.email) 
                          ? 'primary.light' 
                          : 'grey.100',
                        borderRadius: 1,
                        maxWidth: '70%',
                        ml: message.sender.name === (user.name || user.email) ? 'auto' : 0,
                        border: message.aiAnalysis?.flagged ? '2px solid red' : 'none'
                      }}
                    >
                      <Typography variant="body2" fontWeight="bold">
                        {message.sender.name}
                      </Typography>
                      <Typography variant="body1">
                        {message.content}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {new Date(message.timestamp).toLocaleTimeString()}
                      </Typography>
                      {message.aiAnalysis?.flagged && (
                        <Chip 
                          label="FLAGGED" 
                          color="error" 
                          size="small" 
                          sx={{ ml: 1 }}
                        />
                      )}
                    </Box>
                  ))}
                  <div ref={messagesEndRef} />
                </Box>

                {/* Send Message (Admin Override) */}
                <Box sx={{ p: 2, borderTop: 1, borderColor: 'divider', flexShrink: 0 }}>
                  <Box display="flex" gap={1}>
                    <TextField
                      fullWidth
                      multiline
                      maxRows={3}
                      placeholder="Send message as admin..."
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onKeyPress={handleKeyPress}
                    />
                    <Button
                      variant="contained"
                      onClick={handleSendMessage}
                      disabled={!newMessage.trim() || sendingMessage}
                      sx={{ minWidth: 'auto' }}
                    >
                      {sendingMessage ? <CircularProgress size={20} /> : <SendIcon />}
                    </Button>
                  </Box>
                </Box>
              </>
            ) : (
              <Box 
                display="flex" 
                flexDirection="column"
                justifyContent="center" 
                alignItems="center" 
                height="100%"
                sx={{ textAlign: 'center', p: 4 }}
              >
                <AdminIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
                <Typography variant="h6" color="text.secondary" gutterBottom>
                  Select a user or conversation to start messaging
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  As an admin, you can message any user in the system directly
                </Typography>
              </Box>
            )}
          </Paper>
        </Grid>
      </Grid>
        ) : (
          // Message Monitoring Tab
          <Grid container spacing={2} sx={{ height: '100%' }}>
        <Grid item xs={4}>
          <Paper sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider', flexShrink: 0 }}>
              <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <ShieldIcon color="primary" />
                All Conversations
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Monitor all teacher-student conversations
              </Typography>
            </Box>
            
            <Box sx={{ flex: 1, overflow: 'auto' }}>
              {loading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
                  <CircularProgress size={24} />
                </Box>
              ) : allConversations.length === 0 ? (
                <Box sx={{ p: 3, textAlign: 'center' }}>
                  <Typography variant="body2" color="text.secondary">
                    No conversations found
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Teacher-student conversations will appear here
                  </Typography>
                </Box>
              ) : (
                <List>
                  {allConversations.map((conversation) => {
                    // Extract participant roles from conversation data
                    const participants = conversation.participantDetails || [];
                    const hasTeacherStudent = participants.some(p => p.role === 'teacher') &&
                                             participants.some(p => p.role === 'student');
                    
                    return (
                      <ListItem
                        key={conversation.id}
                        button
                        selected={selectedConversation?.id === conversation.id}
                        onClick={() => {
                          console.log('⚡ MONITORING TAB - CLICK EVENT FIRED on conversation:', conversation.user.name);
                          handleSelectConversation(conversation);
                        }}
                        sx={{
                          py: 0.75,
                          px: 1.5,
                          borderRadius: 1,
                          m: 0.5,
                          border: hasTeacherStudent ? '1px solid rgba(25, 118, 210, 0.2)' : '1px solid transparent',
                          backgroundColor: selectedConversation?.id === conversation.id ? 'rgba(25, 118, 210, 0.08)' : 'transparent',
                          '&:hover': {
                            backgroundColor: selectedConversation?.id === conversation.id ? 'rgba(25, 118, 210, 0.12)' : 'rgba(25, 118, 210, 0.08)',
                          }
                        }}
                      >
                        <ListItemAvatar sx={{ minWidth: 40 }}>
                          <Avatar sx={{
                            width: 32,
                            height: 32,
                            backgroundColor: hasTeacherStudent ? 'primary.light' : 'grey.300'
                          }}>
                            <PersonIcon fontSize="small" />
                          </Avatar>
                        </ListItemAvatar>
                        <ListItemText
                          primary={
                            <Box display="flex" alignItems="center" gap={0.5}>
                              <Typography variant="body2" fontWeight={500} sx={{ fontSize: '0.875rem' }}>
                                {conversation.user.name}
                              </Typography>
                              {hasTeacherStudent && (
                                <Chip
                                  label="T-S"
                                  size="small"
                                  color="primary"
                                  variant="outlined"
                                  sx={{ height: 18, fontSize: '0.65rem' }}
                                />
                              )}
                            </Box>
                          }
                          secondary={
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                display: 'block',
                                fontSize: '0.75rem'
                              }}
                            >
                              {conversation.lastMessage.content}
                            </Typography>
                          }
                        />
                        {conversation.unreadCount > 0 && (
                          <Badge badgeContent={conversation.unreadCount} color="error" />
                        )}
                      </ListItem>
                    );
                  })}
                </List>
              )}
            </Box>
          </Paper>
        </Grid>

        {/* Monitored Messages View */}
        <Grid item xs={8}>
          <Paper sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            {selectedConversation ? (
              <>
                {/* Enhanced Header with Monitoring Info */}
                <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider', backgroundColor: 'grey.50', flexShrink: 0 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Box>
                      <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <ShieldIcon color="primary" fontSize="small" />
                        {selectedConversation.user.name}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Admin monitoring • Real-time conversation view
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      <Chip
                        label={`${messages.length} messages`}
                        size="small"
                        variant="outlined"
                      />
                      <Chip
                        label={messages.filter(m => m.aiAnalysis?.flagged).length === 0 ? 'Clean' : `${messages.filter(m => m.aiAnalysis?.flagged).length} flagged`}
                        size="small"
                        color={messages.filter(m => m.aiAnalysis?.flagged).length === 0 ? 'success' : 'error'}
                      />
                    </Box>
                  </Box>
                </Box>

                {/* Enhanced Messages with Monitoring View */}
                <Box sx={{ flex: 1, overflow: 'auto', p: 1.5 }}>
                  {messages.length === 0 ? (
                    <Box sx={{ p: 3, textAlign: 'center' }}>
                      <Typography variant="body2" color="text.secondary">
                        No messages in this conversation yet
                      </Typography>
                    </Box>
                  ) : (
                    messages.map((message) => {
                      // Determine background color based on role
                      let bgColor = 'background.paper';
                      if (message.aiAnalysis?.flagged) {
                        bgColor = 'error.light';
                      } else if (message.sender.role === 'teacher') {
                        bgColor = 'rgba(25, 118, 210, 0.08)'; // Light blue for teacher
                      } else if (message.sender.role === 'student') {
                        bgColor = 'rgba(76, 175, 80, 0.08)'; // Light green for student
                      }

                      return (
                        <Box
                          key={message.id}
                          sx={{
                            mb: 1,
                            p: 1.5,
                            backgroundColor: bgColor,
                            borderRadius: 1,
                            border: message.aiAnalysis?.flagged ? '2px solid' : '1px solid',
                            borderColor: message.aiAnalysis?.flagged ? 'error.main' : 'divider',
                            boxShadow: message.aiAnalysis?.flagged ? 1 : 0,
                          }}
                        >
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                            <Avatar sx={{ width: 20, height: 20, fontSize: '0.65rem' }}>
                              {message.sender.name?.charAt(0).toUpperCase()}
                            </Avatar>
                            <Typography variant="body2" fontWeight={600} sx={{ fontSize: '0.875rem' }}>
                              {message.sender.name}
                            </Typography>
                            <Chip
                              label={message.sender.role || 'user'}
                              size="small"
                              variant="outlined"
                              color={message.sender.role === 'teacher' ? 'primary' : 'default'}
                              sx={{ height: 18, fontSize: '0.65rem' }}
                            />
                          </Box>
                          <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
                            {new Date(message.timestamp).toLocaleString()}
                          </Typography>
                        </Box>

                        <Typography variant="body2" sx={{ wordBreak: 'break-word', fontSize: '0.875rem', lineHeight: 1.5 }}>
                          {message.content}
                        </Typography>

                        {message.aiAnalysis?.flagged && (
                          <Alert severity="error" sx={{ mt: 1, py: 0.5 }}>
                            <Typography variant="caption" fontWeight="bold" sx={{ fontSize: '0.75rem' }}>
                              🚨 AI Safety Alert
                            </Typography>
                            <Typography variant="caption" sx={{ fontSize: '0.7rem' }}>
                              {message.aiAnalysis.reason || 'Potentially inappropriate content detected'}
                            </Typography>
                          </Alert>
                        )}
                        </Box>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </Box>

                {/* Admin Actions Bar */}
                <Box sx={{ p: 2, borderTop: 1, borderColor: 'divider', backgroundColor: 'grey.50', flexShrink: 0 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <WarningIcon fontSize="small" />
                    Read-only monitoring view • Admin oversight active
                  </Typography>
                </Box>
              </>
            ) : (
              <Box 
                display="flex" 
                flexDirection="column"
                justifyContent="center" 
                alignItems="center" 
                height="100%"
                sx={{ textAlign: 'center', p: 4 }}
              >
                <ShieldIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
                <Typography variant="h6" color="text.secondary" gutterBottom>
                  Select a conversation to monitor
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  View all teacher-student conversations for safety oversight
                </Typography>
              </Box>
            )}
          </Paper>
        </Grid>
        </Grid>
      )}
      </Box>

      {/* New Chat Dialog */}
      <Dialog open={newChatDialogOpen} onClose={() => setNewChatDialogOpen(false)}>
      <DialogTitle>Start New Conversation</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 2 }}>
          Select a user to start messaging:
        </Typography>
        <TextField
          fullWidth
          placeholder="Search users..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          sx={{ mb: 2 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
          }}
        />
        <FormControl fullWidth>
          <InputLabel>Select User</InputLabel>
          <Select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            label="Select User"
          >
            {users
              .filter(user => 
                user.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                user.email?.toLowerCase().includes(searchTerm.toLowerCase())
              )
              .map((user) => (
                <MenuItem key={user.id || user._id} value={user.id || user._id}>
                  {user.name || user.email} ({user.role})
                </MenuItem>
              ))}
          </Select>
        </FormControl>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setNewChatDialogOpen(false)}>Cancel</Button>
        <Button 
          onClick={handleCreateNewChat} 
          variant="contained" 
          disabled={!selectedUserId}
        >
          Start Chat
        </Button>
      </DialogActions>
    </Dialog>
    </Box>
  );
}

export default Messages;
