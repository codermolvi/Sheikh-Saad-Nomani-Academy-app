import React from 'react';
import {
  Card,
  CardContent,
  CardActions,
  Typography,
  Box,
  Chip,
  Button,
  Avatar,
  useTheme,
  alpha,
  Tooltip,
} from '@mui/material';
import {
  Warning as WarningIcon,
  Language as LanguageIcon,
  Phone as PhoneIcon,
  Email as EmailIcon,
  Chat as ChatIcon,
  Person as PersonIcon,
  Assessment as AssessmentIcon,
  NavigateNext as NextIcon,
} from '@mui/icons-material';

function AudioAlertCard({ alert, onViewDetails, onDismiss }) {
  const theme = useTheme();
  
  const getAlertIcon = (type) => {
    switch(type) {
      case 'phone_number':
      case 'phone_number_pk':
      case 'phone_number_in':
        return <PhoneIcon />;
      case 'email':
        return <EmailIcon />;
      case 'social_media':
        return <ChatIcon />;
      case 'contact_request':
      case 'contact_request_urdu':
        return <PersonIcon />;
      default:
        return <WarningIcon />;
    }
  };

  const getSeverityColor = (severity) => {
    switch(severity) {
      case 'high':
      case 'critical':
        return theme.palette.error.main;
      case 'medium':
        return theme.palette.warning.main;
      case 'low':
        return theme.palette.info.main;
      default:
        return theme.palette.text.secondary;
    }
  };

  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', { 
      hour: '2-digit', 
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const priority = alert.priority || 'normal';
  const severity = alert.alerts?.[0]?.severity || 'medium';
  const languages = alert.languages || ['Unknown'];

  return (
    <Card
      sx={{
        mb: 2,
        backgroundColor: priority === 'immediate' 
          ? alpha(theme.palette.error.main, 0.05)
          : 'background.paper',
        border: priority === 'immediate'
          ? `1px solid ${alpha(theme.palette.error.main, 0.3)}`
          : `1px solid ${theme.palette.divider}`,
        transition: 'all 0.3s ease',
        '&:hover': {
          transform: 'translateY(-2px)',
          boxShadow: theme.shadows[4],
        },
      }}
    >
      <CardContent>
        {/* Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Avatar
              sx={{
                bgcolor: alpha(getSeverityColor(severity), 0.1),
                color: getSeverityColor(severity),
                width: 36,
                height: 36,
              }}
            >
              <WarningIcon />
            </Avatar>
            <Box>
              <Typography variant="h6" sx={{ lineHeight: 1 }}>
                Audio Alert
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {formatTime(alert.timestamp)} • Call {alert.callId}
              </Typography>
            </Box>
          </Box>
          <Chip
            label={priority === 'immediate' ? 'IMMEDIATE' : 'NORMAL'}
            size="small"
            color={priority === 'immediate' ? 'error' : 'default'}
            sx={{ fontWeight: 'bold' }}
          />
        </Box>

        {/* Alert Details */}
        <Box sx={{ mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
            <LanguageIcon fontSize="small" color="action" />
            <Typography variant="body2" color="text.secondary">
              Languages Detected:
            </Typography>
            {languages.map((lang, idx) => (
              <Chip
                key={idx}
                label={lang}
                size="small"
                variant="outlined"
                sx={{ height: 20 }}
              />
            ))}
          </Box>
          
          <Typography variant="body2" color="text.secondary" gutterBottom>
            Chunk #{alert.chunkIndex} • {alert.alerts?.length || 0} issues detected
          </Typography>
        </Box>

        {/* Detected Patterns */}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mb: 2 }}>
          {alert.alerts?.map((alertItem, idx) => (
            <Tooltip key={idx} title={alertItem.originalContent || alertItem.content}>
              <Chip
                icon={getAlertIcon(alertItem.type)}
                label={alertItem.alertMessage}
                size="small"
                sx={{
                  backgroundColor: alpha(getSeverityColor(alertItem.severity), 0.1),
                  color: getSeverityColor(alertItem.severity),
                  borderColor: getSeverityColor(alertItem.severity),
                  '& .MuiChip-icon': {
                    color: getSeverityColor(alertItem.severity),
                  },
                }}
                variant="outlined"
              />
            </Tooltip>
          ))}
        </Box>

        {/* Sample Content */}
        {alert.alerts?.[0]?.content && (
          <Box
            sx={{
              p: 1,
              backgroundColor: alpha(theme.palette.warning.main, 0.05),
              borderRadius: 1,
              borderLeft: `3px solid ${getSeverityColor(severity)}`,
            }}
          >
            <Typography variant="caption" color="text.secondary">
              Sample:
            </Typography>
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              "{alert.alerts[0].content}"
            </Typography>
          </Box>
        )}
      </CardContent>

      <CardActions sx={{ px: 2, pb: 2 }}>
        <Button
          size="small"
          variant="contained"
          color="primary"
          startIcon={<AssessmentIcon />}
          onClick={() => onViewDetails(alert)}
          sx={{ mr: 1 }}
        >
          View Details
        </Button>
        <Button
          size="small"
          variant="outlined"
          onClick={() => onDismiss(alert)}
        >
          Dismiss
        </Button>
      </CardActions>
    </Card>
  );
}

export default AudioAlertCard;