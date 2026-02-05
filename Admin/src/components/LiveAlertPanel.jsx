/**
 * LiveAlertPanel - Real-time display of safety alerts with complete teacher/student/session context
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Paper,
  Typography,
  Box,
  Alert,
  AlertTitle,
  Card,
  CardContent,
  Avatar,
  Chip,
  Divider,
  IconButton,
  Badge,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  ListItemSecondaryAction,
  useTheme,
  alpha,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Tabs,
  Tab
} from '@mui/material';
import {
  Warning as WarningIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
  Person as PersonIcon,
  School as StudentIcon,
  Schedule as TimeIcon,
  Language as LanguageIcon,
  VolumeUp as SoundIcon,
  VolumeOff as MuteIcon,
  Clear as ClearIcon,
  ExpandMore as ExpandIcon,
  Message as MessageIcon,
  Chat as ChatIcon
} from '@mui/icons-material';
import { formatDistanceToNow, format } from 'date-fns';
import AlertMonitoringService from '../services/AlertMonitoringService';
import MessageMonitoringService from '../services/MessageMonitoringService';

function LiveAlertPanel() {
  const theme = useTheme();
  const [alerts, setAlerts] = useState([]);
  const [recentMessages, setRecentMessages] = useState([]);
  const [activeConversations, setActiveConversations] = useState([]);
  const [currentTab, setCurrentTab] = useState(0); // 0 = alerts, 1 = messages
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const audioRef = useRef(null);
  const alertServiceRef = useRef(null);
  const messageServiceRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    
    const initializeAlertSystem = async () => {
      try {
        console.log('🔄 Initializing LiveAlertPanel...');
        
        // Initialize audio for alerts
        try {
          // Use system notification sound or simple beep
          audioRef.current = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuT3/LNeSgFIG7B8OOXRwsXZLTp77FdGAo+ltd+zHkpBSJ6w/Dcjj0KGWSz6/yoWBYLYrDz6MmzZgA');
        } catch (audioError) {
          console.warn('⚠️ Could not initialize audio:', audioError);
        }
        
        // Create and start monitoring services
        alertServiceRef.current = new AlertMonitoringService();
        messageServiceRef.current = new MessageMonitoringService();
        
        // Listen for new alerts
        const handleNewAlert = (event) => {
          if (!mounted) return;
          
          try {
            const newAlert = event.detail;
            console.log('🚨 LiveAlertPanel received new alert:', newAlert);
            
            setAlerts(prev => [newAlert, ...prev.slice(0, 49)]); // Keep last 50 alerts
            setUnreadCount(prev => prev + 1);
            
            // Play sound notification
            if (soundEnabled && audioRef.current) {
              audioRef.current.play().catch(console.warn);
            }
            
            // Show browser notification if permission granted
            if (Notification.permission === 'granted') {
              new Notification('Safety Alert', {
                body: `${newAlert.teacher?.name || 'Teacher'} - ${newAlert.severity || 'Safety concern'}`,
                tag: newAlert.id
              });
            }
          } catch (error) {
            console.error('❌ Error handling new alert:', error);
          }
        };

        const handleMonitoringError = (event) => {
          console.error('Alert monitoring error:', event.detail);
          if (mounted) {
            setIsMonitoring(false);
          }
        };

        // Message monitoring handlers
        const handleNewMessage = (event) => {
          if (!mounted) return;
          
          try {
            const newMessage = event.detail;
            // Only log high-priority messages
            if (newMessage.flagged || newMessage.severity === 'high') {
              console.log('⚠️ High-priority message in LiveAlertPanel:', {
                id: newMessage.id,
                severity: newMessage.severity
              });
            }
            
            setRecentMessages(prev => [newMessage, ...prev.slice(0, 19)]); // Keep last 20 messages
          } catch (error) {
            console.error('❌ Error handling new message:', error);
          }
        };

        const handleConversationsUpdated = (event) => {
          if (!mounted) return;
          
          try {
            const conversations = event.detail;
            // Silently update conversations without logging
            setActiveConversations(conversations);
          } catch (error) {
            console.error('❌ Error handling conversation updates:', error);
          }
        };

        // Add event listeners
        alertServiceRef.current.addEventListener('newAlert', handleNewAlert);
        alertServiceRef.current.addEventListener('monitoringError', handleMonitoringError);
        
        messageServiceRef.current.addEventListener('newMessage', handleNewMessage);
        messageServiceRef.current.addEventListener('conversationsUpdated', handleConversationsUpdated);
        messageServiceRef.current.addEventListener('monitoringError', handleMonitoringError);

        // Start monitoring
        await alertServiceRef.current.startMonitoring();
        await messageServiceRef.current.startMonitoring();
        
        if (mounted) {
          setIsMonitoring(true);
          console.log('✅ LiveAlertPanel initialized successfully');
        }

        // Request notification permission
        if (Notification.permission === 'default') {
          Notification.requestPermission();
        }

      } catch (error) {
        console.error('❌ Failed to initialize LiveAlertPanel:', error);
        if (mounted) {
          setIsMonitoring(false);
        }
      }
    };

    initializeAlertSystem();

    return () => {
      mounted = false;
      if (alertServiceRef.current) {
        try {
          alertServiceRef.current.stopMonitoring();
        } catch (error) {
          console.warn('Warning during alert cleanup:', error);
        }
      }
      if (messageServiceRef.current) {
        try {
          messageServiceRef.current.stopMonitoring();
        } catch (error) {
          console.warn('Warning during message cleanup:', error);
        }
      }
    };
  }, [soundEnabled]);

  const getSeverityColor = (severity) => {
    switch (severity?.toLowerCase()) {
      case 'high':
      case 'critical':
        return theme.palette.error.main;
      case 'medium':
      case 'warning':
        return theme.palette.warning.main;
      case 'low':
      case 'info':
        return theme.palette.info.main;
      default:
        return theme.palette.grey[500];
    }
  };

  const getSeverityIcon = (severity) => {
    switch (severity?.toLowerCase()) {
      case 'high':
      case 'critical':
        return <ErrorIcon />;
      case 'medium':
      case 'warning':
        return <WarningIcon />;
      default:
        return <InfoIcon />;
    }
  };

  const handleAlertClick = (alert) => {
    setSelectedAlert(alert);
    // Mark as read
    setUnreadCount(prev => Math.max(0, prev - 1));
  };

  const clearAllAlerts = () => {
    setAlerts([]);
    setUnreadCount(0);
  };

  const toggleSound = () => {
    setSoundEnabled(!soundEnabled);
  };

  return (
    <Paper sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <Box sx={{ 
        p: 2, 
        borderBottom: 1, 
        borderColor: 'divider',
        backgroundColor: alpha(theme.palette.primary.main, 0.05)
      }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Badge badgeContent={unreadCount} color="error" max={99}>
              <WarningIcon color="primary" />
            </Badge>
            <Typography variant="h6" fontWeight="bold">
              Live Monitoring
            </Typography>
            <Chip 
              label={isMonitoring ? 'LIVE' : 'OFFLINE'} 
              color={isMonitoring ? 'success' : 'error'}
              size="small"
              variant="filled"
            />
          </Box>
          
          <Box sx={{ display: 'flex', gap: 1 }}>
            <IconButton onClick={toggleSound} size="small">
              {soundEnabled ? <SoundIcon /> : <MuteIcon />}
            </IconButton>
            <IconButton onClick={clearAllAlerts} size="small">
              <ClearIcon />
            </IconButton>
          </Box>
        </Box>
        
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {currentTab === 0 
            ? `${alerts.length} alerts • ${unreadCount} unread`
            : `${recentMessages.length} recent messages • ${activeConversations.length} active conversations`
          }
        </Typography>
      </Box>

      {/* Tabs */}
      <Tabs 
        value={currentTab} 
        onChange={(e, newValue) => setCurrentTab(newValue)}
        sx={{ borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab 
          icon={<WarningIcon />} 
          label="Safety Alerts" 
          iconPosition="start"
        />
        <Tab 
          icon={<MessageIcon />} 
          label="Messages" 
          iconPosition="start"
        />
      </Tabs>

      {/* Content Area */}
      <Box sx={{ flex: 1, overflow: 'auto' }}>
        {currentTab === 0 ? (
          // Alerts Tab
          alerts.length === 0 ? (
          <Box sx={{ p: 3, textAlign: 'center' }}>
            <Typography color="text.secondary">
              No alerts yet. Monitoring active sessions...
            </Typography>
          </Box>
        ) : (
          <List sx={{ p: 0 }}>
            {alerts.map((alert, index) => (
              <React.Fragment key={alert.id}>
                <ListItem
                  button
                  onClick={() => handleAlertClick(alert)}
                  sx={{
                    backgroundColor: index < unreadCount ? alpha(theme.palette.error.main, 0.1) : 'transparent',
                    '&:hover': {
                      backgroundColor: alpha(theme.palette.primary.main, 0.05)
                    }
                  }}
                >
                  <ListItemAvatar>
                    <Avatar 
                      sx={{ 
                        bgcolor: getSeverityColor(alert.severity),
                        width: 40,
                        height: 40
                      }}
                    >
                      {getSeverityIcon(alert.severity)}
                    </Avatar>
                  </ListItemAvatar>
                  
                  <ListItemText
                    primary={
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                        <Typography component="span" variant="subtitle1" fontWeight="bold">
                          {alert.teacher?.name || 'Unknown Teacher'}
                        </Typography>
                        <Typography component="span" variant="body2" color="text.secondary">
                          →
                        </Typography>
                        <Typography component="span" variant="subtitle2" color="primary">
                          {alert.student?.name || 'Unknown Student'}
                        </Typography>
                        <Chip 
                          label={alert.type || 'Safety Alert'} 
                          size="small" 
                          color="error"
                          variant="outlined"
                        />
                      </Box>
                    }
                    secondary={
                      <React.Fragment>
                        <Typography component="span" variant="body2" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                          {alert.transcript && alert.transcript.length > 80 
                            ? `"${alert.transcript.substring(0, 80)}..."` 
                            : `"${alert.transcript || 'No transcript available'}"`
                          }
                        </Typography>
                        <Typography component="span" variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          <Typography component="span" variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <TimeIcon fontSize="small" color="action" />
                            {alert.timestamp && !isNaN(new Date(alert.timestamp).getTime()) ? formatDistanceToNow(new Date(alert.timestamp)) + ' ago' : 'Unknown time'}
                          </Typography>
                          {alert.session?.language && (
                            <Typography component="span" variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                              <LanguageIcon fontSize="small" color="action" />
                              {alert.session.language}
                            </Typography>
                          )}
                        </Typography>
                      </React.Fragment>
                    }
                  />
                  
                  <ListItemSecondaryAction>
                    <IconButton edge="end">
                      <ExpandIcon />
                    </IconButton>
                  </ListItemSecondaryAction>
                </ListItem>
                {index < alerts.length - 1 && <Divider />}
              </React.Fragment>
            ))}
          </List>
        )
        ) : (
          // Messages Tab
          <Box sx={{ p: 2 }}>
            {/* Active Conversations */}
            <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <ChatIcon color="primary" />
              Active Conversations ({activeConversations.length})
            </Typography>
            
            {activeConversations.length === 0 ? (
              <Typography color="text.secondary" sx={{ mb: 3 }}>
                No active conversations
              </Typography>
            ) : (
              <List sx={{ mb: 3 }}>
                {activeConversations.slice(0, 5).map((conversation) => (
                  <ListItem key={conversation.id} sx={{ px: 0 }}>
                    <ListItemAvatar>
                      <Avatar sx={{ bgcolor: theme.palette.primary.main }}>
                        <ChatIcon />
                      </Avatar>
                    </ListItemAvatar>
                    <ListItemText
                      primary={
                        <Typography variant="subtitle2">
                          {conversation.participantDetails?.map(p => p.name).join(' ↔ ') || 'Unknown participants'}
                        </Typography>
                      }
                      secondary={
                        <Typography variant="caption" color="text.secondary">
                          {conversation.lastMessage || 'No messages yet'} • 
                          {conversation.stats?.totalMessages || 0} messages • 
                          {conversation.stats?.unreadMessages || 0} unread
                        </Typography>
                      }
                    />
                  </ListItem>
                ))}
              </List>
            )}
            
            <Divider sx={{ my: 2 }} />
            
            {/* Recent Messages */}
            <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <MessageIcon color="secondary" />
              Recent Messages ({recentMessages.length})
            </Typography>
            
            {recentMessages.length === 0 ? (
              <Typography color="text.secondary">
                No recent messages
              </Typography>
            ) : (
              <List sx={{ p: 0 }}>
                {recentMessages.slice(0, 10).map((message) => (
                  <ListItem key={message.id} sx={{ px: 0 }}>
                    <ListItemAvatar>
                      <Avatar sx={{ 
                        bgcolor: message.sender?.role === 'teacher' 
                          ? theme.palette.secondary.main 
                          : theme.palette.primary.main 
                      }}>
                        {message.sender?.role === 'teacher' ? <PersonIcon /> : <StudentIcon />}
                      </Avatar>
                    </ListItemAvatar>
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Typography variant="subtitle2">
                            {message.sender?.name || 'Unknown'} 
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            → {message.receiver?.name || 'Unknown'}
                          </Typography>
                          <Chip 
                            label={message.sender?.role || 'unknown'} 
                            size="small" 
                            variant="outlined"
                          />
                        </Box>
                      }
                      secondary={
                        <React.Fragment>
                          <Typography variant="body2" sx={{ 
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden'
                          }}>
                            {message.content}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {message.analysis?.timestamp && formatDistanceToNow(message.analysis.timestamp) + ' ago'}
                          </Typography>
                        </React.Fragment>
                      }
                    />
                  </ListItem>
                ))}
              </List>
            )}
          </Box>
        )}
      </Box>

      {/* Alert Detail Dialog */}
      <Dialog 
        open={!!selectedAlert} 
        onClose={() => setSelectedAlert(null)}
        maxWidth="md"
        fullWidth
      >
        {selectedAlert && (
          <>
            <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              {getSeverityIcon(selectedAlert.severity)}
              Safety Alert Details
              <Chip 
                label={selectedAlert.severity || 'Unknown'} 
                color="error" 
                size="small"
              />
            </DialogTitle>
            
            <DialogContent dividers>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {/* Teacher Info */}
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="subtitle1" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <PersonIcon color="primary" />
                      Teacher Information
                    </Typography>
                    <Typography><strong>Name:</strong> {selectedAlert.teacher?.name || 'Unknown'}</Typography>
                    <Typography><strong>Email:</strong> {selectedAlert.teacher?.email || 'Unknown'}</Typography>
                    <Typography><strong>Status:</strong> {selectedAlert.teacher?.status || 'Unknown'}</Typography>
                  </CardContent>
                </Card>

                {/* Student Info */}
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="subtitle1" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <StudentIcon color="secondary" />
                      Student Information
                    </Typography>
                    <Typography><strong>Name:</strong> {selectedAlert.student?.name || 'Unknown'}</Typography>
                    <Typography><strong>Email:</strong> {selectedAlert.student?.email || 'Unknown'}</Typography>
                    {selectedAlert.student?.grade && (
                      <Typography><strong>Grade:</strong> {selectedAlert.student.grade}</Typography>
                    )}
                  </CardContent>
                </Card>

                {/* Session Info */}
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="subtitle1" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <TimeIcon color="info" />
                      Session Information
                    </Typography>
                    <Typography><strong>Session ID:</strong> {selectedAlert.session?.id || selectedAlert.sessionId || 'Unknown'}</Typography>
                    <Typography><strong>Start Time:</strong> {selectedAlert.session?.startTime && !isNaN(new Date(selectedAlert.session.startTime).getTime()) ? format(new Date(selectedAlert.session.startTime), 'PPpp') : 'Unknown'}</Typography>
                    <Typography><strong>Language:</strong> {selectedAlert.session?.language || 'Unknown'}</Typography>
                    <Typography><strong>Call Type:</strong> {selectedAlert.session?.callType || 'Unknown'}</Typography>
                  </CardContent>
                </Card>

                {/* Alert Details */}
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="subtitle1" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <WarningIcon color="error" />
                      Alert Details
                    </Typography>
                    <Typography><strong>Type:</strong> {selectedAlert.type || 'Safety Alert'}</Typography>
                    <Typography><strong>Timestamp:</strong> {selectedAlert.timestamp && !isNaN(new Date(selectedAlert.timestamp).getTime()) ? format(new Date(selectedAlert.timestamp), 'PPpp') : 'Unknown'}</Typography>
                    <Typography><strong>Confidence:</strong> {selectedAlert.confidence || 'Unknown'}</Typography>
                    <Typography><strong>Pattern:</strong> {selectedAlert.pattern || 'Unknown'}</Typography>
                    <Typography sx={{ mt: 1 }}><strong>Transcript:</strong></Typography>
                    <Typography 
                      sx={{ 
                        mt: 1, 
                        p: 2, 
                        backgroundColor: alpha(theme.palette.error.main, 0.1),
                        borderRadius: 1,
                        fontStyle: 'italic'
                      }}
                    >
                      "{selectedAlert.transcript || 'No transcript available'}"
                    </Typography>
                  </CardContent>
                </Card>
              </Box>
            </DialogContent>
            
            <DialogActions>
              <Button onClick={() => setSelectedAlert(null)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Paper>
  );
}

export default LiveAlertPanel;