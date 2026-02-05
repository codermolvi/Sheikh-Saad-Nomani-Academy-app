import React, { useState, useEffect } from 'react';
import {
  Snackbar,
  Alert,
  AlertTitle,
  Box,
  IconButton,
  Typography,
  Button,
  Chip,
  Stack,
  useTheme,
  alpha,
} from '@mui/material';
import {
  Close as CloseIcon,
  Warning as WarningIcon,
  MicNone as AudioIcon,
  Message as MessageIcon,
  Phone as PhoneIcon,
  Assessment as ReportIcon,
} from '@mui/icons-material';

// Custom notification sounds
const playNotificationSound = (type) => {
  // In a real app, you'd have actual sound files
  const audio = new Audio();
  switch(type) {
    case 'high':
      audio.src = '/sounds/alert-high.mp3';
      break;
    case 'medium':
      audio.src = '/sounds/alert-medium.mp3';
      break;
    default:
      audio.src = '/sounds/alert-low.mp3';
  }
  audio.play().catch(e => console.log('Could not play notification sound'));
};

function AlertNotificationSystem({ user }) {
  const theme = useTheme();
  const [notifications, setNotifications] = useState([]);
  const [currentNotification, setCurrentNotification] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // Listen for various alert types
    const handleAIAlert = (event) => {
      const alert = event.detail;
      addNotification({
        id: Date.now(),
        type: 'message',
        severity: alert.severity || 'medium',
        title: 'Message Alert',
        message: `${alert.message?.senderName}: ${alert.detectedPatterns?.map(p => p.type).join(', ')}`,
        details: alert,
        timestamp: new Date(),
      });
    };

    const handleAudioAlert = (event) => {
      const alert = event.detail;
      addNotification({
        id: Date.now() + 1,
        type: 'audio',
        severity: alert.priority === 'immediate' ? 'high' : 'medium',
        title: 'Audio Alert',
        message: `Call ${alert.callId} - ${alert.alerts?.length || 0} issues detected`,
        details: alert,
        timestamp: new Date(),
        languages: alert.languages,
      });
    };

    const handleCallReport = (event) => {
      const report = event.detail;
      if (report.analysis?.riskLevel === 'high' || report.analysis?.riskLevel === 'critical') {
        addNotification({
          id: Date.now() + 2,
          type: 'report',
          severity: 'high',
          title: 'Call Analysis Complete',
          message: `High risk call: ${report.callId}`,
          details: report,
          timestamp: new Date(),
        });
      }
    };

    window.addEventListener('ai-alert', handleAIAlert);
    window.addEventListener('audio-alert', handleAudioAlert);
    window.addEventListener('call-report', handleCallReport);

    return () => {
      window.removeEventListener('ai-alert', handleAIAlert);
      window.removeEventListener('audio-alert', handleAudioAlert);
      window.removeEventListener('call-report', handleCallReport);
    };
  }, []);

  const addNotification = (notification) => {
    setNotifications(prev => [notification, ...prev].slice(0, 20)); // Keep last 20
    
    // Show the notification
    setCurrentNotification(notification);
    setOpen(true);
    
    // Play sound for high severity
    if (notification.severity === 'high') {
      playNotificationSound('high');
    }
    
    // Auto-hide after delay
    setTimeout(() => {
      if (currentNotification?.id === notification.id) {
        setOpen(false);
      }
    }, notification.severity === 'high' ? 10000 : 6000);
  };

  const handleClose = (event, reason) => {
    if (reason === 'clickaway') return;
    setOpen(false);
  };

  const getIcon = (type) => {
    switch(type) {
      case 'audio': return <AudioIcon />;
      case 'message': return <MessageIcon />;
      case 'report': return <ReportIcon />;
      default: return <WarningIcon />;
    }
  };

  const getSeverityColor = (severity) => {
    switch(severity) {
      case 'high': return theme.palette.error.main;
      case 'medium': return theme.palette.warning.main;
      case 'low': return theme.palette.info.main;
      default: return theme.palette.grey[500];
    }
  };

  if (!currentNotification) return null;

  return (
    <Snackbar
      open={open}
      onClose={handleClose}
      anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      sx={{ maxWidth: 500 }}
    >
      <Alert
        severity={currentNotification.severity === 'high' ? 'error' : 'warning'}
        onClose={handleClose}
        icon={getIcon(currentNotification.type)}
        sx={{
          width: '100%',
          backgroundColor: alpha(getSeverityColor(currentNotification.severity), 0.95),
          color: theme.palette.getContrastText(getSeverityColor(currentNotification.severity)),
          '& .MuiAlert-icon': {
            color: theme.palette.getContrastText(getSeverityColor(currentNotification.severity)),
          },
        }}
        action={
          <Stack direction="row" spacing={1} alignItems="center">
            {currentNotification.type === 'audio' && (
              <Button
                size="small"
                variant="outlined"
                sx={{ 
                  color: 'inherit',
                  borderColor: 'currentColor',
                  '&:hover': {
                    borderColor: 'currentColor',
                    backgroundColor: alpha(theme.palette.common.white, 0.1),
                  },
                }}
                onClick={() => {
                  // Navigate to call analysis
                  console.log('View call details:', currentNotification.details);
                }}
              >
                View
              </Button>
            )}
            <IconButton
              size="small"
              onClick={handleClose}
              sx={{ color: 'inherit' }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        }
      >
        <AlertTitle sx={{ fontWeight: 'bold' }}>
          {currentNotification.title}
        </AlertTitle>
        <Box>
          <Typography variant="body2">
            {currentNotification.message}
          </Typography>
          {currentNotification.languages && (
            <Stack direction="row" spacing={0.5} sx={{ mt: 1 }}>
              {currentNotification.languages.map((lang, idx) => (
                <Chip
                  key={idx}
                  label={lang}
                  size="small"
                  sx={{
                    height: 20,
                    backgroundColor: alpha(theme.palette.common.white, 0.2),
                    color: 'inherit',
                  }}
                />
              ))}
            </Stack>
          )}
        </Box>
      </Alert>
    </Snackbar>
  );
}

export default AlertNotificationSystem;