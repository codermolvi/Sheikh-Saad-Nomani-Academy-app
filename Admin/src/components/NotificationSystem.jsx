import React, { useState, useEffect } from 'react';
import {
  Snackbar,
  Alert,
  Badge,
  IconButton,
  Menu,
  MenuItem,
  Typography,
  Box,
  Divider,
  List,
  ListItem,
  ListItemText,
  ListItemAvatar,
  Avatar,
  Button,
  Chip,
  FormControl,
  InputLabel,
  Select,
  Tooltip,
  Switch,
  FormControlLabel,
  useTheme,
  alpha,
} from '@mui/material';
import {
  Notifications as NotificationsIcon,
  Warning as WarningIcon,
  Phone as PhoneIcon,
  Message as MessageIcon,
  Person as PersonIcon,
  Clear as ClearIcon,
  Settings as SettingsIcon,
  FilterList as FilterIcon,
  History as HistoryIcon,
} from '@mui/icons-material';

function NotificationSystem({ socketManager, user }) {
  const theme = useTheme();
  const [notifications, setNotifications] = useState([]);
  const [filteredNotifications, setFilteredNotifications] = useState([]);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [currentSnackbar, setCurrentSnackbar] = useState(null);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [typeFilter, setTypeFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showOnlyUnread, setShowOnlyUnread] = useState(false);

  useEffect(() => {
    if (socketManager) {
      // Set up socket listeners for real-time notifications
      socketManager.on('ai-alert', handleAIAlert);
      socketManager.on('message-flagged', handleMessageFlagged);
      socketManager.on('flagged-transcript-alert', handleFlaggedTranscript);
      socketManager.on('user-violation', handleUserViolation);
      socketManager.on('system-alert', handleSystemAlert);
    }

    return () => {
      if (socketManager) {
        socketManager.off('ai-alert', handleAIAlert);
        socketManager.off('message-flagged', handleMessageFlagged);
        socketManager.off('flagged-transcript-alert', handleFlaggedTranscript);
        socketManager.off('user-violation', handleUserViolation);
        socketManager.off('system-alert', handleSystemAlert);
      }
    };
  }, [socketManager]);

  useEffect(() => {
    filterNotifications();
  }, [notifications, typeFilter, priorityFilter, showOnlyUnread]);

  useEffect(() => {
    // Load notification preferences from localStorage
    const savedPrefs = localStorage.getItem('notification_preferences');
    if (savedPrefs) {
      const prefs = JSON.parse(savedPrefs);
      setSoundEnabled(prefs.soundEnabled ?? true);
    }
  }, []);

  const filterNotifications = () => {
    let filtered = [...notifications];

    if (typeFilter !== 'all') {
      filtered = filtered.filter(notif => notif.type === typeFilter);
    }

    if (priorityFilter !== 'all') {
      filtered = filtered.filter(notif => notif.priority === priorityFilter);
    }

    if (showOnlyUnread) {
      filtered = filtered.filter(notif => !notif.read);
    }

    setFilteredNotifications(filtered);
  };

  const savePreferences = (newPrefs) => {
    localStorage.setItem('notification_preferences', JSON.stringify(newPrefs));
  };

  const createNotification = (type, title, message, data = {}, priority = 'normal') => {
    const notification = {
      id: Date.now().toString(),
      type,
      title,
      message,
      data,
      priority,
      timestamp: new Date(),
      read: false
    };

    setNotifications(prev => [notification, ...prev]);
    setUnreadCount(prev => prev + 1);

    // Show snackbar for high priority notifications
    if (priority === 'high' || priority === 'critical') {
      showSnackbar(notification);
    }

    // Play notification sound and show browser notification
    if (soundEnabled && typeof window !== 'undefined' && window.Notification && Notification.permission === 'granted') {
      new window.Notification(title, {
        body: message,
        icon: '/notification-icon.png'
      });
    }

    return notification;
  };

  const handleAIAlert = (alertData) => {
    createNotification(
      'ai-alert',
      '🤖 AI Safety Alert',
      `Personal information detected: ${alertData.reason}`,
      alertData,
      'critical'
    );
  };


  const handleMessageFlagged = (messageData) => {
    createNotification(
      'message-flagged',
      '⚠️ Message Flagged',
      `Inappropriate content detected in conversation`,
      messageData,
      'high'
    );
  };

  const handleFlaggedTranscript = (transcriptData) => {
    const severityLevel = transcriptData.severity === 'high' ? 'critical' : 
                          transcriptData.severity === 'medium' ? 'high' : 'medium';
    
    createNotification(
      'flagged-transcript',
      '🎤 Flagged Audio Transcript',
      `${transcriptData.reason} detected in call transcript`,
      {
        ...transcriptData,
        type: 'audio-transcript',
        displayText: transcriptData.transcript
      },
      severityLevel
    );
  };

  const handleUserViolation = (violationData) => {
    createNotification(
      'user-violation',
      '🚨 User Violation',
      `${violationData.name || violationData.email || 'User'} violated platform rules`,
      violationData,
      'critical'
    );
  };

  const handleSystemAlert = (systemData) => {
    createNotification(
      'system-alert',
      '⚙️ System Alert',
      systemData.message,
      systemData,
      systemData.priority || 'normal'
    );
  };

  const showSnackbar = (notification) => {
    setCurrentSnackbar(notification);
    setSnackbarOpen(true);
  };

  const handleSnackbarClose = () => {
    setSnackbarOpen(false);
    setCurrentSnackbar(null);
  };

  const handleNotificationClick = () => {
    setMenuAnchor(document.getElementById('notification-button'));
  };

  const handleMenuClose = () => {
    setMenuAnchor(null);
  };

  const markAsRead = (notificationId) => {
    setNotifications(prev =>
      prev.map(notif =>
        notif.id === notificationId
          ? { ...notif, read: true }
          : notif
      )
    );
    setUnreadCount(prev => Math.max(0, prev - 1));
  };

  const markAllAsRead = () => {
    setNotifications(prev =>
      prev.map(notif => ({ ...notif, read: true }))
    );
    setUnreadCount(0);
  };

  const clearNotification = (notificationId) => {
    setNotifications(prev => prev.filter(notif => notif.id !== notificationId));
    const notification = notifications.find(n => n.id === notificationId);
    if (notification && !notification.read) {
      setUnreadCount(prev => Math.max(0, prev - 1));
    }
  };

  const clearAllNotifications = () => {
    setNotifications([]);
    setUnreadCount(0);
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'ai-alert':
      case 'message-flagged':
      case 'user-violation':
        return <WarningIcon color="error" />;
      case 'system-alert':
        return <NotificationsIcon color="info" />;
      default:
        return <NotificationsIcon />;
    }
  };

  const getNotificationColor = (priority) => {
    switch (priority) {
      case 'critical': return 'error';
      case 'high': return 'warning';
      case 'normal': return 'info';
      default: return 'default';
    }
  };

  const getSeverity = (priority) => {
    switch (priority) {
      case 'critical': return 'error';
      case 'high': return 'warning';
      case 'normal': return 'info';
      default: return 'info';
    }
  };

  // Request notification permission on mount
  useEffect(() => {
    if (typeof window !== 'undefined' && window.Notification && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  return (
    <>
      {/* Notification Bell Icon */}
      <IconButton
        id="notification-button"
        onClick={handleNotificationClick}
        color="inherit"
      >
        <Badge badgeContent={unreadCount} color="error">
          <NotificationsIcon />
        </Badge>
      </IconButton>

      {/* Notification Menu */}
      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={handleMenuClose}
        PaperProps={{
          sx: { width: 400, maxHeight: 500 }
        }}
      >
        <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Box display="flex" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
            <Typography variant="h6">
              Notifications ({unreadCount} unread)
            </Typography>
            <Box>
              {unreadCount > 0 && (
                <Button size="small" onClick={markAllAsRead}>
                  Mark All Read
                </Button>
              )}
              <Button size="small" onClick={clearAllNotifications}>
                Clear All
              </Button>
            </Box>
          </Box>
          
          {/* Filter Controls */}
          <Box display="flex" gap={1} alignItems="center" flexWrap="wrap">
            <FormControl size="small" sx={{ minWidth: 100 }}>
              <InputLabel>Type</InputLabel>
              <Select
                value={typeFilter}
                label="Type"
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <MenuItem value="all">All</MenuItem>
                <MenuItem value="ai-alert">AI Alerts</MenuItem>
                <MenuItem value="message-flagged">Messages</MenuItem>
                <MenuItem value="user-violation">Violations</MenuItem>
                <MenuItem value="system-alert">System</MenuItem>
              </Select>
            </FormControl>
            
            <FormControl size="small" sx={{ minWidth: 100 }}>
              <InputLabel>Priority</InputLabel>
              <Select
                value={priorityFilter}
                label="Priority"
                onChange={(e) => setPriorityFilter(e.target.value)}
              >
                <MenuItem value="all">All</MenuItem>
                <MenuItem value="critical">Critical</MenuItem>
                <MenuItem value="high">High</MenuItem>
                <MenuItem value="normal">Normal</MenuItem>
              </Select>
            </FormControl>
            
            <FormControlLabel
              control={
                <Switch
                  checked={showOnlyUnread}
                  onChange={(e) => setShowOnlyUnread(e.target.checked)}
                  size="small"
                />
              }
              label="Unread only"
            />
            
            <FormControlLabel
              control={
                <Switch
                  checked={soundEnabled}
                  onChange={(e) => {
                    setSoundEnabled(e.target.checked);
                    savePreferences({ soundEnabled: e.target.checked });
                  }}
                  size="small"
                />
              }
              label="Sound"
            />
          </Box>
        </Box>

        {filteredNotifications.length === 0 ? (
          <MenuItem>
            <Typography color="text.secondary">
              {notifications.length === 0 ? 'No notifications' : 'No notifications match the current filters'}
            </Typography>
          </MenuItem>
        ) : (
          <List sx={{
            maxHeight: 300, overflow: 'auto',
            '&::-webkit-scrollbar': { width: '8px' },
            '&::-webkit-scrollbar-track': { backgroundColor: alpha(theme.palette.primary.main, 0.05), borderRadius: '10px' },
            '&::-webkit-scrollbar-thumb': { backgroundColor: alpha(theme.palette.primary.main, 0.3), borderRadius: '10px', '&:hover': { backgroundColor: alpha(theme.palette.primary.main, 0.5) } },
            scrollbarWidth: 'thin',
            scrollbarColor: `${alpha(theme.palette.primary.main, 0.3)} ${alpha(theme.palette.primary.main, 0.05)}`,
          }}>
            {filteredNotifications.slice(0, 10).map((notification) => (
              <ListItem
                key={notification.id}
                sx={{
                  backgroundColor: notification.read ? 'transparent' : 'action.hover',
                  cursor: 'pointer'
                }}
                onClick={() => markAsRead(notification.id)}
              >
                <ListItemAvatar>
                  <Avatar sx={{ bgcolor: 'transparent' }}>
                    {getNotificationIcon(notification.type)}
                  </Avatar>
                </ListItemAvatar>
                <ListItemText
                  primary={
                    <Box display="flex" justifyContent="space-between" alignItems="center">
                      <Typography
                        variant="body2"
                        fontWeight={notification.read ? 'normal' : 'bold'}
                      >
                        {notification.title}
                      </Typography>
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          clearNotification(notification.id);
                        }}
                      >
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  }
                  secondary={
                    <Box>
                      <Typography variant="body2" color="text.secondary">
                        {notification.message}
                      </Typography>
                      <Box display="flex" justifyContent="space-between" alignItems="center" sx={{ mt: 1 }}>
                        <Typography variant="caption" color="text.secondary">
                          {notification.timestamp.toLocaleTimeString()}
                        </Typography>
                        <Chip
                          label={notification.priority.toUpperCase()}
                          size="small"
                          color={getNotificationColor(notification.priority)}
                          variant="outlined"
                        />
                      </Box>
                    </Box>
                  }
                />
              </ListItem>
            ))}
          </List>
        )}

        {filteredNotifications.length > 10 && (
          <Box sx={{ p: 1, textAlign: 'center', borderTop: 1, borderColor: 'divider' }}>
            <Typography variant="caption" color="text.secondary">
              Showing 10 of {filteredNotifications.length} filtered notifications ({notifications.length} total)
            </Typography>
          </Box>
        )}
      </Menu>

      {/* Snackbar for Critical Notifications */}
      <Snackbar
        open={snackbarOpen}
        autoHideDuration={6000}
        onClose={handleSnackbarClose}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {currentSnackbar && (
          <Alert
            onClose={handleSnackbarClose}
            severity={getSeverity(currentSnackbar.priority)}
            variant="filled"
            sx={{ width: '100%' }}
          >
            <Typography variant="body2" fontWeight="bold">
              {currentSnackbar.title}
            </Typography>
            <Typography variant="body2">
              {currentSnackbar.message}
            </Typography>
          </Alert>
        )}
      </Snackbar>
    </>
  );
}

export default NotificationSystem;
