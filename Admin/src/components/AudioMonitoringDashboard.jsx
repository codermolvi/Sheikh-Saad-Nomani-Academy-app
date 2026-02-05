import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  Grid,
  Card,
  CardContent,
  LinearProgress,
  Chip,
  IconButton,
  Badge,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Avatar,
  useTheme,
  alpha,
  Divider,
  Button,
} from '@mui/material';
import {
  MicNone as MicIcon,
  Warning as WarningIcon,
  CheckCircle as CheckIcon,
  Error as ErrorIcon,
  Language as LanguageIcon,
  Timeline as TimelineIcon,
  Speed as SpeedIcon,
  Storage as StorageIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';

function AudioMonitoringDashboard({ apiClient }) {
  const theme = useTheme();
  const [activeCalls, setActiveCalls] = useState([]);
  const [processingStats, setProcessingStats] = useState({
    activeCallsCount: 0,
    chunksProcessed: 0,
    alertsGenerated: 0,
    averageProcessingTime: 0,
    languages: {},
  });
  const [recentAlerts, setRecentAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
    const interval = setInterval(loadDashboardData, 10000); // Refresh every 10 seconds
    
    // Listen for real-time updates
    const handleAudioAlert = (event) => {
      const alert = event.detail;
      setRecentAlerts(prev => [alert, ...prev].slice(0, 5)); // Keep only 5 recent
      
      // Update stats
      setProcessingStats(prev => ({
        ...prev,
        alertsGenerated: prev.alertsGenerated + 1,
        languages: {
          ...prev.languages,
          ...alert.languages?.reduce((acc, lang) => ({ ...acc, [lang]: (prev.languages[lang] || 0) + 1 }), {})
        }
      }));
    };

    window.addEventListener('audio-alert', handleAudioAlert);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('audio-alert', handleAudioAlert);
    };
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      
      // Get active calls
      const activeCalls = await apiClient.getActiveCalls();
      setActiveCalls(activeCalls.calls || []);
      
      // Mock processing stats (would come from backend)
      setProcessingStats({
        activeCallsCount: activeCalls.calls?.length || 0,
        chunksProcessed: Math.floor(Math.random() * 100) + 50,
        alertsGenerated: recentAlerts.length,
        averageProcessingTime: (Math.random() * 2 + 1).toFixed(2),
        languages: {
          'English': 45,
          'Hindi': 30,
          'Roman Urdu/Hindi': 25,
        }
      });
      
    } catch (error) {
      console.error('Error loading audio dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  const getLanguageColor = (language) => {
    const colors = {
      'English': theme.palette.primary.main,
      'Hindi': theme.palette.secondary.main,
      'Roman Urdu/Hindi': theme.palette.warning.main,
      'Urdu': theme.palette.info.main,
    };
    return colors[language] || theme.palette.grey[500];
  };

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h6">
          Audio Monitoring Dashboard
        </Typography>
        <IconButton onClick={loadDashboardData} disabled={loading}>
          <RefreshIcon />
        </IconButton>
      </Box>

      {/* Stats Cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="text.secondary" gutterBottom>
                    Active Calls
                  </Typography>
                  <Typography variant="h4">
                    {processingStats.activeCallsCount}
                  </Typography>
                </Box>
                <Avatar sx={{ bgcolor: alpha(theme.palette.primary.main, 0.1), color: theme.palette.primary.main }}>
                  <MicIcon />
                </Avatar>
              </Box>
              {loading && <LinearProgress sx={{ mt: 2 }} />}
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="text.secondary" gutterBottom>
                    Chunks Processed
                  </Typography>
                  <Typography variant="h4">
                    {processingStats.chunksProcessed}
                  </Typography>
                </Box>
                <Avatar sx={{ bgcolor: alpha(theme.palette.success.main, 0.1), color: theme.palette.success.main }}>
                  <CheckIcon />
                </Avatar>
              </Box>
              <Typography variant="caption" color="text.secondary">
                Last hour
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="text.secondary" gutterBottom>
                    Alerts Generated
                  </Typography>
                  <Typography variant="h4" color="error">
                    {processingStats.alertsGenerated}
                  </Typography>
                </Box>
                <Avatar sx={{ bgcolor: alpha(theme.palette.error.main, 0.1), color: theme.palette.error.main }}>
                  <WarningIcon />
                </Avatar>
              </Box>
              <Typography variant="caption" color="text.secondary">
                Requires attention
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="text.secondary" gutterBottom>
                    Avg Processing
                  </Typography>
                  <Typography variant="h4">
                    {processingStats.averageProcessingTime}s
                  </Typography>
                </Box>
                <Avatar sx={{ bgcolor: alpha(theme.palette.info.main, 0.1), color: theme.palette.info.main }}>
                  <SpeedIcon />
                </Avatar>
              </Box>
              <Typography variant="caption" color="text.secondary">
                Per chunk
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        {/* Active Calls */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2, height: '100%' }}>
            <Typography variant="h6" gutterBottom>
              Unified Audio Recording
            </Typography>
            <List>
              {activeCalls.length === 0 ? (
                <ListItem>
                  <ListItemText 
                    primary="No active calls"
                    secondary="Unified recording captures both participants from teacher app"
                  />
                </ListItem>
              ) : (
                activeCalls.map((call, idx) => (
                  <ListItem key={idx}>
                    <ListItemIcon>
                      <Badge badgeContent={call.chunksProcessed || 0} color="primary">
                        <MicIcon />
                      </Badge>
                    </ListItemIcon>
                    <ListItemText
                      primary={`${call.callerName} → ${call.recipientName}`}
                      secondary={`Started ${new Date(call.startTime).toLocaleTimeString()} • Chunks: ${call.chunksProcessed || 0}`}
                    />
                    <Chip 
                      label="Monitoring" 
                      size="small" 
                      color="success"
                      sx={{ mr: 1 }}
                    />
                  </ListItem>
                ))
              )}
            </List>
          </Paper>
        </Grid>

        {/* Language Distribution */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2, height: '100%' }}>
            <Typography variant="h6" gutterBottom>
              Language Detection
            </Typography>
            <Box sx={{ mt: 2 }}>
              {Object.entries(processingStats.languages).map(([language, count]) => (
                <Box key={language} sx={{ mb: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="body2">{language}</Typography>
                    <Typography variant="body2">{count} chunks</Typography>
                  </Box>
                  <LinearProgress 
                    variant="determinate" 
                    value={(count / processingStats.chunksProcessed) * 100}
                    sx={{
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: alpha(getLanguageColor(language), 0.1),
                      '& .MuiLinearProgress-bar': {
                        backgroundColor: getLanguageColor(language),
                      }
                    }}
                  />
                </Box>
              ))}
            </Box>
          </Paper>
        </Grid>

        {/* Recent Audio Alerts */}
        <Grid item xs={12}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Recent Audio Alerts
            </Typography>
            {recentAlerts.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                No recent audio alerts
              </Typography>
            ) : (
              <List>
                {recentAlerts.map((alert, idx) => (
                  <React.Fragment key={idx}>
                    <ListItem>
                      <ListItemIcon>
                        <Avatar sx={{ 
                          bgcolor: alpha(theme.palette.error.main, 0.1), 
                          color: theme.palette.error.main,
                          width: 32,
                          height: 32,
                        }}>
                          <WarningIcon fontSize="small" />
                        </Avatar>
                      </ListItemIcon>
                      <ListItemText
                        primary={`Call ${alert.callId} - Chunk ${alert.chunkIndex}`}
                        secondary={
                          <Box>
                            <Typography variant="caption" component="span">
                              {new Date(alert.timestamp).toLocaleTimeString()} • 
                            </Typography>
                            {alert.languages?.map((lang, i) => (
                              <Chip
                                key={i}
                                label={lang}
                                size="small"
                                sx={{ ml: 0.5, height: 16 }}
                              />
                            ))}
                          </Box>
                        }
                      />
                      <Box sx={{ display: 'flex', gap: 0.5 }}>
                        {alert.alerts?.slice(0, 2).map((a, i) => (
                          <Chip
                            key={i}
                            label={a.type}
                            size="small"
                            color={a.severity === 'high' ? 'error' : 'warning'}
                          />
                        ))}
                        {alert.alerts?.length > 2 && (
                          <Chip
                            label={`+${alert.alerts.length - 2}`}
                            size="small"
                            variant="outlined"
                          />
                        )}
                      </Box>
                    </ListItem>
                    {idx < recentAlerts.length - 1 && <Divider />}
                  </React.Fragment>
                ))}
              </List>
            )}
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
}

export default AudioMonitoringDashboard;