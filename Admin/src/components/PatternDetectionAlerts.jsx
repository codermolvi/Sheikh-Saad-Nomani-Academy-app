import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  CardHeader,
  Typography,
  List,
  ListItem,
  ListItemText,
  ListItemAvatar,
  Avatar,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Divider,
  Alert,
  Badge,
  Grid,
  Paper,
} from '@mui/material';
import {
  Visibility as EyeIcon,
  Warning as WarningIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
  Close as CloseIcon,
  CheckCircle as CheckIcon,
  Image as ImageIcon,
  Person as PersonIcon,
  School as SchoolIcon,
  ScreenShare as ScreenShareIcon,
  Videocam as CameraIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import { collection, query, where, orderBy, limit, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../config/firebase';

export default function PatternDetectionAlerts({ maxAlerts = 10 }) {
  const [alerts, setAlerts] = useState([]);
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    // Real-time listener for pattern detection alerts
    const alertsQuery = query(
      collection(db, 'safety_alerts'),
      where('alertType', '==', 'pattern_detection'),
      orderBy('createdAt', 'desc'),
      limit(maxAlerts)
    );

    const unsubscribe = onSnapshot(alertsQuery, (snapshot) => {
      const newAlerts = [];
      let unread = 0;

      snapshot.forEach((doc) => {
        const data = doc.data();
        newAlerts.push({
          id: doc.id,
          ...data,
        });

        if (!data.reviewed) {
          unread++;
        }
      });

      setAlerts(newAlerts);
      setUnreadCount(unread);

      // Play notification sound for new high severity alerts
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const alert = change.doc.data();
          if (alert.severity === 'high') {
            playNotificationSound();
            showBrowserNotification(alert);
          }
        }
      });
    });

    // Request notification permission
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }

    return () => unsubscribe();
  }, [maxAlerts]);

  const playNotificationSound = () => {
    try {
      const audio = new Audio('/notification-sound.mp3');
      audio.play().catch(err => console.log('Sound play failed:', err));
    } catch (err) {
      console.log('Audio not available');
    }
  };

  const showBrowserNotification = (alert) => {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('🚨 Pattern Detection Alert', {
        body: `${alert.teacherName} - Keywords: ${alert.matchedKeywords.join(', ')}`,
        icon: '/logo.png',
        tag: 'pattern-alert',
        requireInteraction: true,
      });
    }
  };

  const handleViewAlert = (alert) => {
    setSelectedAlert(alert);
    setDialogOpen(true);
  };

  const handleMarkAsReviewed = async (alertId) => {
    try {
      const alertRef = doc(db, 'safety_alerts', alertId);
      await updateDoc(alertRef, {
        reviewed: true,
        reviewedAt: new Date().toISOString(),
        reviewedBy: 'admin', // You can pass actual admin user
        status: 'reviewed',
      });
    } catch (error) {
      console.error('Failed to mark alert as reviewed:', error);
    }
  };

  const handleDismissAlert = async (alertId) => {
    try {
      const alertRef = doc(db, 'safety_alerts', alertId);
      await updateDoc(alertRef, {
        status: 'dismissed',
        reviewed: true,
        reviewedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Failed to dismiss alert:', error);
    }
  };

  const handleDeleteAlert = async (alertId) => {
    if (!window.confirm('Are you sure you want to permanently delete this alert?')) {
      return;
    }

    try {
      const alertRef = doc(db, 'safety_alerts', alertId);
      await deleteDoc(alertRef);
      console.log('Alert deleted successfully');

      // Close dialog if this was the selected alert
      if (selectedAlert?.id === alertId) {
        setDialogOpen(false);
        setSelectedAlert(null);
      }
    } catch (error) {
      console.error('Failed to delete alert:', error);
      alert('Failed to delete alert. Please try again.');
    }
  };

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'high': return 'error';
      case 'medium': return 'warning';
      case 'low': return 'info';
      default: return 'default';
    }
  };

  const getSeverityIcon = (severity) => {
    switch (severity) {
      case 'high': return <ErrorIcon />;
      case 'medium': return <WarningIcon />;
      case 'low': return <InfoIcon />;
      default: return <InfoIcon />;
    }
  };

  const formatTimestamp = (timestamp) => {
    if (!timestamp) return 'Unknown time';

    try {
      const date = new Date(timestamp);
      const now = new Date();
      const diffMs = now - date;
      const diffMins = Math.floor(diffMs / 60000);

      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;

      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;

      return date.toLocaleString();
    } catch (e) {
      return 'Unknown time';
    }
  };

  return (
    <>
      <Card>
        <CardHeader
          title={
            <Badge badgeContent={unreadCount} color="error">
              <Typography variant="h6">
                🚨 Pattern Detection Alerts
              </Typography>
            </Badge>
          }
          action={
            <Chip
              label={`${alerts.length} Total`}
              size="small"
              color="primary"
            />
          }
        />
        <Divider />
        <CardContent sx={{ p: 0, maxHeight: 500, overflow: 'auto' }}>
          {alerts.length === 0 ? (
            <Box sx={{ p: 3, textAlign: 'center' }}>
              <Typography color="text.secondary">
                No alerts detected yet
              </Typography>
            </Box>
          ) : (
            <List>
              {alerts.map((alert, index) => (
                <React.Fragment key={alert.id}>
                  <ListItem
                    sx={{
                      bgcolor: alert.reviewed ? 'transparent' : 'action.hover',
                      '&:hover': { bgcolor: 'action.selected' },
                    }}
                    secondaryAction={
                      <IconButton
                        edge="end"
                        onClick={() => handleViewAlert(alert)}
                      >
                        <EyeIcon />
                      </IconButton>
                    }
                  >
                    <ListItemAvatar>
                      <Badge
                        overlap="circular"
                        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                        badgeContent={
                          alert.source === 'screenShare' ?
                            <ScreenShareIcon fontSize="small" /> :
                            <CameraIcon fontSize="small" />
                        }
                      >
                        <Avatar sx={{ bgcolor: getSeverityColor(alert.severity) + '.main' }}>
                          {getSeverityIcon(alert.severity)}
                        </Avatar>
                      </Badge>
                    </ListItemAvatar>
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Typography variant="subtitle2">
                            {alert.teacherName}
                          </Typography>
                          <Chip
                            label={alert.severity.toUpperCase()}
                            size="small"
                            color={getSeverityColor(alert.severity)}
                          />
                          {!alert.reviewed && (
                            <Chip label="NEW" size="small" color="error" />
                          )}
                        </Box>
                      }
                      secondary={
                        <Box>
                          <Typography variant="body2" color="text.secondary">
                            Keywords: {alert.matchedKeywords?.join(', ')}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {formatTimestamp(alert.timestamp)}
                          </Typography>
                        </Box>
                      }
                    />
                  </ListItem>
                  {index < alerts.length - 1 && <Divider />}
                </React.Fragment>
              ))}
            </List>
          )}
        </CardContent>
      </Card>

      {/* Alert Detail Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        {selectedAlert && (
          <>
            <DialogTitle>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="h6">
                  🚨 Pattern Detection Alert Details
                </Typography>
                <IconButton onClick={() => setDialogOpen(false)}>
                  <CloseIcon />
                </IconButton>
              </Box>
            </DialogTitle>
            <DialogContent dividers>
              <Grid container spacing={2}>
                {/* Teacher Info */}
                <Grid item xs={12} md={6}>
                  <Paper sx={{ p: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                      <PersonIcon color="primary" />
                      <Typography variant="subtitle2">Teacher</Typography>
                    </Box>
                    <Typography variant="body1">{selectedAlert.teacherName}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      ID: {selectedAlert.teacherId}
                    </Typography>
                  </Paper>
                </Grid>

                {/* Student Info */}
                <Grid item xs={12} md={6}>
                  <Paper sx={{ p: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                      <SchoolIcon color="secondary" />
                      <Typography variant="subtitle2">Student</Typography>
                    </Box>
                    <Typography variant="body1">
                      {selectedAlert.studentName || 'N/A'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      ID: {selectedAlert.studentId || 'N/A'}
                    </Typography>
                  </Paper>
                </Grid>

                {/* Detection Details */}
                <Grid item xs={12}>
                  <Alert severity={getSeverityColor(selectedAlert.severity)}>
                    <Typography variant="subtitle2" gutterBottom>
                      Detected Pattern:
                    </Typography>
                    <Typography variant="body2">
                      {selectedAlert.detectedPattern}
                    </Typography>
                  </Alert>
                </Grid>

                {/* Keywords */}
                <Grid item xs={12}>
                  <Typography variant="subtitle2" gutterBottom>
                    Matched Keywords:
                  </Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                    {selectedAlert.matchedKeywords?.map((keyword, i) => (
                      <Chip key={i} label={keyword} color="warning" size="small" />
                    ))}
                  </Box>
                </Grid>

                {/* Metadata */}
                <Grid item xs={12} md={6}>
                  <Typography variant="caption" color="text.secondary">
                    Source: {selectedAlert.source === 'screenShare' ? '📺 Screen Share' : '📹 Camera'}
                  </Typography>
                </Grid>
                <Grid item xs={12} md={6}>
                  <Typography variant="caption" color="text.secondary">
                    Confidence: {(selectedAlert.confidenceScore * 100).toFixed(0)}%
                  </Typography>
                </Grid>
                <Grid item xs={12}>
                  <Typography variant="caption" color="text.secondary">
                    Time: {new Date(selectedAlert.timestamp).toLocaleString()}
                  </Typography>
                </Grid>

                {/* Screenshot */}
                {selectedAlert.screenshot && (
                  <Grid item xs={12}>
                    <Typography variant="subtitle2" gutterBottom>
                      Screenshot:
                    </Typography>
                    <Box
                      component="img"
                      src={`data:image/png;base64,${selectedAlert.screenshot}`}
                      alt="Detection screenshot"
                      sx={{
                        width: '100%',
                        maxHeight: 400,
                        objectFit: 'contain',
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1,
                      }}
                    />
                  </Grid>
                )}
              </Grid>
            </DialogContent>
            <DialogActions>
              <Button
                onClick={() => handleDeleteAlert(selectedAlert.id)}
                color="error"
                startIcon={<DeleteIcon />}
              >
                Delete
              </Button>
              <Box sx={{ flexGrow: 1 }} />
              <Button
                onClick={() => handleDismissAlert(selectedAlert.id)}
                color="warning"
              >
                Dismiss
              </Button>
              <Button
                onClick={() => {
                  handleMarkAsReviewed(selectedAlert.id);
                  setDialogOpen(false);
                }}
                variant="contained"
                startIcon={<CheckIcon />}
              >
                Mark as Reviewed
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </>
  );
}
