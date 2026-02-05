import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Avatar,
  Chip,
  Badge,
  IconButton,
  Divider,
  Button,
  Collapse,
  Alert,
  LinearProgress
} from '@mui/material';
import {
  Warning as WarningIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
  NotificationsActive as AlertIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  Refresh as RefreshIcon,
  Circle as CircleIcon,
  MicOff as MicOffIcon,
  Mic as MicIcon,
  AccessTime as AccessTimeIcon
} from '@mui/icons-material';
import { useCache } from '../contexts/CacheContext';

export default function RealTimeAlertsPanel({ maxHeight = 400 }) {
  const cache = useCache();
  const [alerts, setAlerts] = useState([]);
  const [expanded, setExpanded] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(new Date());
  const [newAlertsCount, setNewAlertsCount] = useState(0);

  useEffect(() => {
    const updateAlerts = () => {
      if (cache && cache.getRealTimeAlerts) {
        const currentAlerts = cache.getRealTimeAlerts();
        const prevCount = alerts.length;
        
        setAlerts(currentAlerts);
        setLastUpdate(new Date());
        
        // Count new alerts
        if (currentAlerts.length > prevCount) {
          setNewAlertsCount(currentAlerts.length - prevCount);
          // Reset new alerts count after 5 seconds
          setTimeout(() => setNewAlertsCount(0), 5000);
        }
      }
    };

    // Initial load
    updateAlerts();

    // Update every 2 seconds
    const interval = setInterval(updateAlerts, 2000);

    return () => clearInterval(interval);
  }, [cache, alerts.length]);

  const getSeverityIcon = (severity, alertType) => {
    // Special icons for teacher activity alerts
    if (alertType === 'mic_muted') {
      return <MicOffIcon color="error" />;
    }
    if (alertType === 'mic_unmuted') {
      return <MicIcon color="success" />;
    }
    if (alertType === 'mic_mute_duration_update') {
      return <AccessTimeIcon color="warning" />;
    }
    if (alertType === 'teacher_unresponsive') {
      return <AccessTimeIcon color="error" />;
    }

    switch (severity) {
      case 'high':
        return <ErrorIcon color="error" />;
      case 'medium':
        return <WarningIcon color="warning" />;
      case 'low':
        return <InfoIcon color="info" />;
      default:
        return <CircleIcon color="action" />;
    }
  };

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'high':
        return 'error';
      case 'medium':
        return 'warning';
      case 'low':
        return 'info';
      default:
        return 'default';
    }
  };

  const formatTimeAgo = (timestamp) => {
    if (!timestamp) return 'Unknown';

    const now = new Date();
    const diff = now - new Date(timestamp);
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    if (minutes > 0) return `${minutes}m ago`;
    return 'Just now';
  };

  const getAlertDisplayText = (alert) => {
    switch (alert.type) {
      case 'mic_muted':
        return alert.immediateAlert
          ? 'Teacher microphone muted - IMMEDIATE ALERT'
          : 'Teacher microphone muted during active class';
      case 'mic_unmuted':
        return `Teacher microphone unmuted after ${alert.muteDurationFormatted || 'unknown duration'}`;
      case 'mic_mute_duration_update':
        return `Teacher microphone still muted for ${alert.muteDurationFormatted || 'unknown duration'}`;
      case 'teacher_unresponsive':
        return `Teacher silent for ${Math.round(alert.silenceDuration / 60) || 2}+ minutes during class`;
      default:
        return alert.reason || alert.pattern || alert.description || 'Safety alert triggered';
    }
  };

  const getAlertChipText = (alert) => {
    switch (alert.type) {
      case 'mic_muted':
        return alert.immediateAlert ? 'MUTED NOW' : 'MIC MUTED';
      case 'mic_unmuted':
        return 'UNMUTED';
      case 'mic_mute_duration_update':
        return alert.isOngoing ? 'STILL MUTED' : 'MUTE UPDATE';
      case 'teacher_unresponsive':
        return 'NO AUDIO';
      default:
        return alert.severity?.toUpperCase() || 'ALERT';
    }
  };

  const getAlertSourceText = (alert) => {
    // Show teacher name and source for teacher monitoring alerts
    if (alert.alertCategory === 'teacher_monitoring' || alert.userRole === 'teacher') {
      const teacherName = alert.teacherName || alert.teacher?.name || `Teacher ${(alert.teacherId || '').substring(0, 8)}`;
      return `${teacherName} - Class Audio Monitoring`;
    }

    // Default source text
    const source = alert.source || alert.alertSource || 'Video Call';
    const user = alert.teacherName || alert.studentName || alert.teacherId || alert.studentId || 'Unknown User';
    return `${source} • ${user}`;
  };

  const severityCounts = alerts.reduce((acc, alert) => {
    acc[alert.severity] = (acc[alert.severity] || 0) + 1;
    return acc;
  }, {});

  return (
    <Card sx={{ mb: 2 }}>
      <CardContent sx={{ pb: expanded ? 2 : 1 }}>
        <Box display="flex" alignItems="center" justifyContent="space-between" mb={expanded ? 2 : 0}>
          <Box display="flex" alignItems="center" gap={1}>
            <Badge badgeContent={newAlertsCount} color="error">
              <AlertIcon color="primary" />
            </Badge>
            <Typography variant="h6" component="div">
              Real-time Safety Alerts
            </Typography>
          </Box>
          
          <Box display="flex" alignItems="center" gap={1}>
            {/* Severity chips */}
            {Object.entries(severityCounts).map(([severity, count]) => (
              <Chip
                key={severity}
                label={`${severity}: ${count}`}
                size="small"
                color={getSeverityColor(severity)}
                variant="outlined"
              />
            ))}
            
            <Chip
              icon={<CircleIcon sx={{ fontSize: 8 }} color="success" />}
              label={`Live • ${formatTimeAgo(lastUpdate)}`}
              size="small"
              variant="outlined"
              color="success"
            />
            
            <IconButton
              onClick={() => setExpanded(!expanded)}
              size="small"
            >
              {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            </IconButton>
          </Box>
        </Box>

        <Collapse in={expanded}>
          {alerts.length === 0 ? (
            <Alert severity="success" variant="outlined">
              No recent safety alerts. System is monitoring in real-time.
            </Alert>
          ) : (
            <Box>
              <Box sx={{ maxHeight, overflow: 'auto' }}>
                <List dense>
                  {alerts.slice(0, 20).map((alert, index) => (
                    <React.Fragment key={alert.id || index}>
                      <ListItem
                        sx={{
                          backgroundColor: index < newAlertsCount ? 'rgba(25, 118, 210, 0.08)' : 'transparent',
                          borderRadius: 1,
                          mb: 0.5
                        }}
                      >
                        <ListItemAvatar>
                          <Avatar sx={{ width: 32, height: 32 }}>
                            {getSeverityIcon(alert.severity, alert.type)}
                          </Avatar>
                        </ListItemAvatar>
                        <ListItemText
                          primary={
                            <Box display="flex" alignItems="center" gap={1}>
                              <Typography variant="body2" component="span">
                                {getAlertDisplayText(alert)}
                              </Typography>
                              <Chip
                                label={getAlertChipText(alert)}
                                size="small"
                                color={getSeverityColor(alert.severity)}
                                variant="outlined"
                              />
                            </Box>
                          }
                          secondary={
                            <Box>
                              <Box display="flex" alignItems="center" gap={1} mt={0.5}>
                                <Typography variant="caption" color="text.secondary">
                                  {getAlertSourceText(alert)} • {formatTimeAgo(alert.timestamp)}
                                </Typography>
                              </Box>
                              {/* Show detailed timing for mic mute alerts */}
                              {(alert.type === 'mic_muted' || alert.type === 'mic_unmuted' || alert.type === 'mic_mute_duration_update') && (
                                <Box mt={0.5}>
                                  {alert.micMuteStartTime && (
                                    <Typography variant="caption" color="text.secondary" display="block">
                                      🕐 Mute started: {new Date(alert.micMuteStartTime).toLocaleTimeString()}
                                    </Typography>
                                  )}
                                  {alert.micMuteEndTime && (
                                    <Typography variant="caption" color="text.secondary" display="block">
                                      🕐 Mute ended: {new Date(alert.micMuteEndTime).toLocaleTimeString()}
                                    </Typography>
                                  )}
                                  {alert.muteDuration && (
                                    <Typography variant="caption" color="text.secondary" display="block">
                                      ⏱️ Duration: {alert.muteDurationFormatted} ({alert.muteDuration}s)
                                    </Typography>
                                  )}
                                  {alert.isOngoing && (
                                    <Typography variant="caption" color="warning.main" display="block">
                                      🔴 Currently ongoing
                                    </Typography>
                                  )}
                                </Box>
                              )}
                            </Box>
                          }
                        />
                      </ListItem>
                      {index < alerts.slice(0, 20).length - 1 && <Divider />}
                    </React.Fragment>
                  ))}
                </List>
              </Box>
              
              {alerts.length > 20 && (
                <Box textAlign="center" mt={1}>
                  <Typography variant="caption" color="text.secondary">
                    Showing 20 of {alerts.length} alerts
                  </Typography>
                </Box>
              )}
            </Box>
          )}
          
          <Box display="flex" justifyContent="between" alignItems="center" mt={2}>
            <Typography variant="caption" color="text.secondary">
              Last updated: {lastUpdate.toLocaleTimeString()}
            </Typography>
            <Button
              size="small"
              startIcon={<RefreshIcon />}
              onClick={() => {
                if (cache && cache.getAllCachedAlerts) {
                  setAlerts(cache.getAllCachedAlerts());
                  setLastUpdate(new Date());
                }
              }}
            >
              Refresh
            </Button>
          </Box>
        </Collapse>
      </CardContent>
    </Card>
  );
}