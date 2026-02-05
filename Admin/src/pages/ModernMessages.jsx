import React, { useState, useEffect, useRef } from 'react';
import {
  Box,
  Paper,
  Typography,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Avatar,
  TextField,
  IconButton,
  Badge,
  InputAdornment,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Tabs,
  Tab,
  useTheme,
  alpha
} from '@mui/material';
import {
  Send as SendIcon,
  Search as SearchIcon,
  Add as AddIcon,
  Circle as CircleIcon
} from '@mui/icons-material';
import MessagingService from '../services/MessagingService';

function ConversationItem({ conversation, isSelected, onClick }) {
  const theme = useTheme();

  const statusColor = (status) => {
    switch (status) {
      case 'online':
        return theme.palette.success.main;
      case 'away':
        return theme.palette.warning.main;
      case 'busy':
        return theme.palette.error.main;
      default:
        return theme.palette.text.disabled;
    }
  };

  return (
    <ListItem
      button
      selected={isSelected}
      onClick={onClick}
      disableRipple
      sx={{
        borderRadius: 2,
        mb: 1,
        '&:hover': {
          backgroundColor: alpha(theme.palette.primary.main, 0.04)
        },
        '&.Mui-selected': {
          backgroundColor: alpha(theme.palette.primary.main, 0.15)
        },
        '&.Mui-selected:hover': {
          backgroundColor: alpha(theme.palette.primary.main, 0.2)
        }
      }}
    >
      <ListItemAvatar>
        <Badge
          overlap="circular"
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          badgeContent={<CircleIcon sx={{ fontSize: 10, color: statusColor(conversation.user.status) }} />}
        >
          <Avatar sx={{ bgcolor: theme.palette.primary.main }}>
            {conversation.user.avatar}
          </Avatar>
        </Badge>
      </ListItemAvatar>
      <ListItemText
        primary={
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="subtitle2" fontWeight={600}>
              {conversation.user.name}
            </Typography>
            {conversation.unread > 0 && (
              <Badge color="primary" badgeContent={conversation.unread} />
            )}
          </Box>
        }
        secondary={
          <Typography variant="body2" color="text.secondary" noWrap>
            {conversation.lastMessage || 'No messages yet'}
          </Typography>
        }
      />
    </ListItem>
  );
}

function MessageBubble({ message, isOwn }) {
  const theme = useTheme();

  return (
    <Box sx={{ display: 'flex', justifyContent: isOwn ? 'flex-end' : 'flex-start', mb: 1 }}>
      <Paper
        sx={{
          p: 2,
          maxWidth: '70%',
          backgroundColor: isOwn ? theme.palette.primary.main : alpha(theme.palette.background.paper, 0.8),
          color: isOwn ? theme.palette.primary.contrastText : theme.palette.text.primary,
          borderRadius: isOwn ? '16px 16px 4px 16px' : '16px 16px 16px 4px'
        }}
      >
        {!isOwn && message.senderName && (
          <Typography variant="caption" sx={{ fontWeight: 600, opacity: 0.8 }}>
            {message.senderName}
          </Typography>
        )}
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
          {message.content}
        </Typography>
        <Typography variant="caption" sx={{ opacity: 0.7 }}>
          {message.timestamp?.toLocaleString?.() || ''}
        </Typography>
      </Paper>
    </Box>
  );
}

function ModernMessages({ user }) {
  console.log('🚀🚀🚀 ModernMessages component loaded - TIMESTAMP:', new Date().toISOString());

  const theme = useTheme();
  const [conversations, setConversations] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [newConversationDialog, setNewConversationDialog] = useState(false);
  const [activeTab, setActiveTab] = useState(0); // 0 students, 1 teachers, 2 parents
  const [usersByRole, setUsersByRole] = useState({ students: [], teachers: [], parents: [] });
  const messageSubscriptionRef = useRef(null);

  useEffect(() => {
    if (!user?.id) return;

    loadUsers();
    const unsubscribe = MessagingService.subscribeToAllConversations(async (result) => {
      if (!result.success) {
        setConversations([]);
        return;
      }

      if (result.conversations.length === 0) {
        setConversations([]);
        return;
      }

      // Calculate actual unseen counts for each conversation
      const conversationsWithCounts = await Promise.all(
        result.conversations.map(async (conv) => {
          const baseConv = buildConversationFromFirestore(conv);

          // Get actual unseen count from messages, not from conversation document
          const unseenResult = await MessagingService.getUnseenMessageCountForConversation(
            baseConv.conversationId,
            user.id
          );

          console.log(`📊 [ModernMessages] Conversation ${baseConv.user.name}: unseenCount=${unseenResult.count}, conversationId=${baseConv.conversationId}`);

          return {
            ...baseConv,
            unread: unseenResult.success ? unseenResult.count : 0
          };
        })
      );

      const mapped = conversationsWithCounts.sort((a, b) => {
        const aTime = a.timestamp ? new Date(a.timestamp) : new Date(0);
        const bTime = b.timestamp ? new Date(b.timestamp) : new Date(0);
        return bTime - aTime;
      });

      // Just set the conversations with the new calculated counts
      // The counts are already correct from getUnseenMessageCountForConversation
      setConversations(mapped);

      setSelectedConversation(prev => {
        if (!prev) return prev;
        const updated = mapped.find(conv => conv.conversationId === prev.conversationId);
        return updated ? { ...updated } : prev;
      });
    });

    return () => {
      if (unsubscribe) unsubscribe();
      if (messageSubscriptionRef.current) messageSubscriptionRef.current();
    };
  }, [user?.id]);

  const loadUsers = async () => {
    const result = await MessagingService.getAllUsers();
    if (!result.success) {
      setUsersByRole({ students: [], teachers: [], parents: [] });
      return;
    }

    const grouped = { students: [], teachers: [], parents: [] };
    result.users.forEach(u => {
      if (u.id === user?.id) return;
      const role = u.role || 'student';
      const entry = {
        id: u.id,
        uid: u.uid,
        name: u.name || u.username || u.email || 'Unknown User',
        email: u.email || '',
        role,
        status: u.isOnline ? 'online' : 'offline'
      };
      if (role === 'teacher') grouped.teachers.push(entry);
      else if (role === 'parent') grouped.parents.push(entry);
      else grouped.students.push(entry);
    });

    setUsersByRole(grouped);
  };

  const buildConversationFromFirestore = (conv) => {
    const participants = conv.participants || [];
    const otherId = participants.find(p => p !== user?.id) || conv.userId;
    const otherIndex = participants.indexOf(otherId);
    const fallbackIndex = otherIndex >= 0 ? otherIndex : 0;
    const participantNames = conv.participantNames || [];
    const participantRoles = conv.participantRoles || [];
    const otherName = participantNames[fallbackIndex] || conv.user?.name || 'Unknown User';
    const otherRole = participantRoles[fallbackIndex] || conv.user?.role || 'user';
    const displayTimestamp = conv.lastMessageTime?.toDate?.() || conv.lastMessageTime || conv.timestamp || null;

    return {
      id: conv.id || conv.conversationId || [user?.id, otherId].filter(Boolean).sort().join('_'),
      conversationId: conv.id || conv.conversationId || [user?.id, otherId].filter(Boolean).sort().join('_'),
      userId: otherId,
      user: {
        name: otherName,
        email: conv.user?.email || '',
        role: otherRole,
        avatar: (otherName || otherId || 'U').charAt(0).toUpperCase(),
        status: conv.user?.status || 'offline'
      },
      lastMessage: conv.lastMessage || conv.messages?.[conv.messages?.length - 1]?.content || '',
      timestamp: displayTimestamp,
      unread: conv.unreadCount?.[user?.id] || conv.unread || 0,
      messages: Array.isArray(conv.messages)
        ? conv.messages.map(m => ({
            id: m.id,
            ...m,
            timestamp: m.timestamp?.toDate?.() || m.timestamp || new Date()
          }))
        : []
    };
  };

  const handleSelectConversation = async (conversation) => {
    console.log('⚡ CLICK EVENT FIRED on conversation:', conversation.user.name);
    console.log('🖱️ [handleSelectConversation] Clicked conversation:', {
      id: conversation?.id,
      name: conversation?.user?.name,
      unread: conversation?.unread,
      conversationId: conversation?.conversationId
    });

    setSelectedConversation(conversation);
    setMessages(conversation.messages || []);
    setMessageInput('');

    if (messageSubscriptionRef.current) messageSubscriptionRef.current();
    const conversationKey = conversation.conversationId || conversation.id;
    messageSubscriptionRef.current = MessagingService.subscribeToConversation(
      conversationKey,
      (result) => {
        if (result.success) {
          setMessages(result.messages.map(m => ({
            ...m,
            timestamp: m.timestamp || new Date()
          })));
        }
      }
    );

    // Mark conversation as seen by admin
    if (conversation && conversationKey) {
      const adminUserId = user?.id || user?.uid;
      console.log('👤 [handleSelectConversation] Admin user ID:', adminUserId);

      if (adminUserId) {
        try {
          console.log('⏳ [handleSelectConversation] Calling markConversationAsSeenByAdmin...');
          const result = await MessagingService.markConversationAsSeenByAdmin(conversationKey, adminUserId);
          console.log('✅ [handleSelectConversation] Mark as seen result:', result);

          // Update the unread count for this conversation in local state
          setConversations(prev =>
            prev.map(conv =>
              conv.conversationId === conversationKey
                ? { ...conv, unread: 0 }
                : conv
            )
          );

          // Dispatch custom event to trigger badge refresh in sidebar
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

  const handleSendMessage = async () => {
    if (!selectedConversation || !messageInput.trim()) return;
    const content = messageInput.trim();
    setMessageInput('');

    // Optimistic update
    const optimisticMessage = {
      id: Date.now(),
      senderId: user.id,
      senderName: user.name || user.email || 'Admin',
      recipientId: selectedConversation.userId,
      content,
      timestamp: new Date()
    };
    setMessages(prev => [...prev, optimisticMessage]);

    await MessagingService.sendMessage(
      user.id,
      selectedConversation.userId,
      content,
      user.name || user.email || 'Admin'
    );
  };

  const filteredConversations = conversations.filter(conv =>
    conv.user.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const openNewConversation = () => setNewConversationDialog(true);
  const closeNewConversation = () => setNewConversationDialog(false);

  const handleStartConversation = (targetUser) => {
    const existing = conversations.find(conv => conv.userId === targetUser.id);
    if (existing) {
      handleSelectConversation(existing);
      setNewConversationDialog(false);
      return;
    }

    const newConv = {
      id: [user.id, targetUser.id].sort().join('_'),
      conversationId: [user.id, targetUser.id].sort().join('_'),
      userId: targetUser.id,
      user: {
        name: targetUser.name,
        email: targetUser.email,
        role: targetUser.role,
        avatar: targetUser.name?.charAt(0)?.toUpperCase() || 'U',
        status: targetUser.status
      },
      lastMessage: '',
      timestamp: null,
      messages: []
    };

    setConversations(prev => [newConv, ...prev]);
    handleSelectConversation(newConv);
    setNewConversationDialog(false);
  };

  return (
    <Box sx={{ height: 'calc(100vh - 140px)', display: 'flex', gap: 2 }}>
      <Paper sx={{ width: 360, display: 'flex', flexDirection: 'column', p: 2 }}>
        <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
          <TextField
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search"
            size="small"
            fullWidth
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              )
            }}
          />
          <IconButton color="primary" onClick={openNewConversation}>
            <AddIcon />
          </IconButton>
        </Box>

        <List sx={{
          flex: 1, overflow: 'auto',
          '&::-webkit-scrollbar': { width: '8px' },
          '&::-webkit-scrollbar-track': { backgroundColor: alpha(theme.palette.primary.main, 0.05), borderRadius: '10px' },
          '&::-webkit-scrollbar-thumb': { backgroundColor: alpha(theme.palette.primary.main, 0.3), borderRadius: '10px', '&:hover': { backgroundColor: alpha(theme.palette.primary.main, 0.5) } },
          scrollbarWidth: 'thin',
          scrollbarColor: `${alpha(theme.palette.primary.main, 0.3)} ${alpha(theme.palette.primary.main, 0.05)}`,
        }}>
          {filteredConversations.length === 0 ? (
            <Typography variant="body2" color="text.secondary" align="center">
              No conversations yet
            </Typography>
          ) : (
            filteredConversations.map(conv => (
              <ConversationItem
                key={conv.conversationId}
                conversation={conv}
                isSelected={selectedConversation?.conversationId === conv.conversationId}
                onClick={() => handleSelectConversation(conv)}
              />
            ))
          )}
        </List>
      </Paper>

      <Paper sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {selectedConversation ? (
          <>
            <Box sx={{ px: 3, py: 2, borderBottom: `1px solid ${theme.palette.divider}` }}>
              <Typography variant="h6" fontWeight={600}>
                {selectedConversation.user.name}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {selectedConversation.user.role}
              </Typography>
            </Box>
            <Box sx={{
              flex: 1, overflow: 'auto', p: 3,
              '&::-webkit-scrollbar': { width: '8px' },
              '&::-webkit-scrollbar-track': { backgroundColor: alpha(theme.palette.primary.main, 0.05), borderRadius: '10px' },
              '&::-webkit-scrollbar-thumb': { backgroundColor: alpha(theme.palette.primary.main, 0.3), borderRadius: '10px', '&:hover': { backgroundColor: alpha(theme.palette.primary.main, 0.5) } },
              scrollbarWidth: 'thin',
              scrollbarColor: `${alpha(theme.palette.primary.main, 0.3)} ${alpha(theme.palette.primary.main, 0.05)}`,
            }}>
              {messages.map(msg => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  isOwn={msg.senderId === user.id}
                />
              ))}
            </Box>
            <Box sx={{ p: 2, borderTop: `1px solid ${theme.palette.divider}` }}>
              <TextField
                fullWidth
                multiline
                maxRows={4}
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder={`Message ${selectedConversation.user.name}`}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton color="primary" onClick={handleSendMessage}>
                        <SendIcon />
                      </IconButton>
                    </InputAdornment>
                  )
                }}
              />
            </Box>
          </>
        ) : (
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Typography variant="subtitle1" color="text.secondary">
              Select a conversation or start a new one
            </Typography>
          </Box>
        )}
      </Paper>

      <Dialog open={newConversationDialog} onClose={closeNewConversation} maxWidth="sm" fullWidth>
        <DialogTitle>Start New Conversation</DialogTitle>
        <DialogContent>
          <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)} sx={{ mb: 2 }}>
            <Tab label={`Students (${usersByRole.students.length})`} />
            <Tab label={`Teachers (${usersByRole.teachers.length})`} />
            <Tab label={`Parents (${usersByRole.parents.length})`} />
          </Tabs>
          <List sx={{
            maxHeight: 400, overflow: 'auto',
            '&::-webkit-scrollbar': { width: '8px' },
            '&::-webkit-scrollbar-track': { backgroundColor: alpha(theme.palette.primary.main, 0.05), borderRadius: '10px' },
            '&::-webkit-scrollbar-thumb': { backgroundColor: alpha(theme.palette.primary.main, 0.3), borderRadius: '10px', '&:hover': { backgroundColor: alpha(theme.palette.primary.main, 0.5) } },
            scrollbarWidth: 'thin',
            scrollbarColor: `${alpha(theme.palette.primary.main, 0.3)} ${alpha(theme.palette.primary.main, 0.05)}`,
          }}>
            {(activeTab === 0 ? usersByRole.students : activeTab === 1 ? usersByRole.teachers : usersByRole.parents)
              .map(u => (
                <ListItem button key={u.id} onClick={() => handleStartConversation(u)}>
                  <ListItemAvatar>
                    <Avatar sx={{ bgcolor: theme.palette.primary.main }}>
                      {u.name?.charAt(0)?.toUpperCase() || 'U'}
                    </Avatar>
                  </ListItemAvatar>
                  <ListItemText
                    primary={u.name}
                    secondary={`${u.role} • ${u.email}`}
                  />
                </ListItem>
              ))}
          </List>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeNewConversation}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default ModernMessages;
