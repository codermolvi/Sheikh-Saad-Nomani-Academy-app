import React, { useState, useEffect } from 'react';
import {
  Grid,
  Card,
  CardContent,
  Typography,
  Box,
  Chip,
  List,
  ListItem,
  ListItemText,
  ListItemAvatar,
  Avatar,
  Paper,
  Button,
  useTheme,
  alpha,
} from '@mui/material';
import {
  People as PeopleIcon,
  Message as MessageIcon,
  VideoCall as VideoCallIcon,
  Warning as WarningIcon,
  Refresh as RefreshIcon,
  PlayArrow as PlayIcon,
} from '@mui/icons-material';
import UserActivityMonitor from '../components/UserActivityMonitor';
import PatternDetectionAlerts from '../components/PatternDetectionAlerts';

function Dashboard({ user, socketManager, apiClient }) {
  const theme = useTheme();
  const [stats, setStats] = useState({
    totalUsers: 0,
    activeUsers: 0,
    totalMessages: 0,
    activeCalls: 0,
  });
  const [recentActivity, setRecentActivity] = useState([]);
  const [aiAlerts, setAiAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
    
    // Listen for real-time updates
    if (socketManager) {
      socketManager.on('user-status-update', handleUserStatusUpdate);
      socketManager.on('message-received', handleMessageReceived);
      socketManager.on('ai-alert', handleAiAlert);
    }

    return () => {
      if (socketManager) {
        socketManager.off('user-status-update', handleUserStatusUpdate);
        socketManager.off('message-received', handleMessageReceived);
        socketManager.off('ai-alert', handleAiAlert);
      }
    };
  }, [apiClient]);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      
      // Load statistics in parallel
      const [userStats, messageStats, callStats] = await Promise.allSettled([
        apiClient.getUserStats(),
        apiClient.getMessageStats(),
        apiClient.getCallStats()
      ]);

      // Update stats with real data
      const newStats = {
        totalUsers: userStats.status === 'fulfilled' ? userStats.value.stats?.total || 0 : 0,
        activeUsers: userStats.status === 'fulfilled' ? userStats.value.stats?.active || 0 : 0,
        totalMessages: messageStats.status === 'fulfilled' ? messageStats.value.stats?.total || 0 : 0,
        activeCalls: callStats.status === 'fulfilled' ? callStats.value.stats?.active || 0 : 0,
      };
      
      setStats(newStats);

      // Load recent activity from API
      try {
        const activityResponse = await apiClient.getRecentActivity(10);
        if (activityResponse.success) {
          setRecentActivity(activityResponse.activities || []);
        }
      } catch (error) {
        console.error('Failed to load recent activity:', error);
        setRecentActivity([]);
      }

    } catch (error) {
      console.error('Failed to load dashboard data:', error);
      // Keep current stats on error, don't override with hardcoded values
    } finally {
      setLoading(false);
    }
  };

  const handleUserStatusUpdate = (data) => {
    // Update active users count
    console.log('User status update:', data);
  };

  const handleMessageReceived = (messageData) => {
    // Add to recent activity
    setRecentActivity(prev => [
      {
        id: Date.now(),
        type: 'message',
        user: messageData.senderName,
        action: `sent message`,
        time: 'Just now',
      },
      ...prev.slice(0, 9)
    ]);
  };

  const handleAiAlert = (alertData) => {
    setAiAlerts(prev => [alertData, ...prev.slice(0, 4)]);
  };

  const StatCard = ({ title, value, icon }) => (
    <Card
      sx={{
        background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.1)} 0%, ${alpha(theme.palette.primary.main, 0.05)} 100%)`,
        border: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
        transition: 'all 0.3s ease-in-out',
        '&:hover': {
          transform: 'translateY(-2px)',
          boxShadow: `0 8px 24px ${alpha(theme.palette.primary.main, 0.2)}`,
        },
      }}
    >
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center">
          <Box>
            <Typography color="textSecondary" gutterBottom variant="body2">
              {title}
            </Typography>
            <Typography variant="h4" component="h2">
              {value}
            </Typography>
          </Box>
          <Avatar sx={{
            bgcolor: theme.palette.primary.main,
            color: 'white',
          }}>
            {icon}
          </Avatar>
        </Box>
      </CardContent>
    </Card>
  );

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Dashboard
      </Typography>
      
      <Box display="flex" justifyContent="space-between" alignItems="center" sx={{ mb: 3 }}>
        <Typography variant="body1" color="text.secondary">
          Welcome back, {user?.name || user?.email}
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={loadDashboardData}
            disabled={loading}
          >
            Refresh
          </Button>
        </Box>
      </Box>

      {/* Stats Cards */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Total Users"
            value={stats.totalUsers}
            icon={<PeopleIcon />}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Active Users"
            value={stats.activeUsers}
            icon={<PeopleIcon />}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Messages Today"
            value={stats.totalMessages}
            icon={<MessageIcon />}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Active Calls"
            value={stats.activeCalls}
            icon={<VideoCallIcon />}
          />
        </Grid>
      </Grid>

      {/* Pattern Detection Alerts - Full Width */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12}>
          <PatternDetectionAlerts maxAlerts={10} />
        </Grid>
      </Grid>

      <Grid container spacing={3}>
        {/* Recent Activity */}
        <Grid item xs={12} md={8}>
          <Paper sx={{
            p: 2,
            background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.1)} 0%, ${alpha(theme.palette.primary.main, 0.05)} 100%)`,
            border: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
          }}>
            <Typography variant="h6" gutterBottom>
              Recent Activity
            </Typography>
            <List>
              {recentActivity.map((activity) => (
                <ListItem key={activity.id}>
                  <ListItemAvatar>
                    <Avatar sx={{
                      bgcolor: alpha(theme.palette.primary.main, 0.1),
                      color: theme.palette.primary.main,
                    }}>
                      {activity.type === 'message' && <MessageIcon />}
                      {activity.type === 'call' && <VideoCallIcon />}
                      {activity.type === 'login' && <PeopleIcon />}
                    </Avatar>
                  </ListItemAvatar>
                  <ListItemText
                    primary={`${activity.user} ${activity.action}`}
                    secondary={activity.time}
                  />
                </ListItem>
              ))}
            </List>
          </Paper>
        </Grid>

        {/* AI Alerts */}
        <Grid item xs={12} md={4}>
          <Paper sx={{
            p: 2,
            background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.1)} 0%, ${alpha(theme.palette.primary.main, 0.05)} 100%)`,
            border: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
          }}>
            <Typography variant="h6" gutterBottom>
              AI Alerts
              {aiAlerts.length > 0 && (
                <Chip
                  label={aiAlerts.length}
                  size="small"
                  sx={{
                    backgroundColor: alpha(theme.palette.primary.main, 0.2),
                    color: theme.palette.primary.main,
                    fontWeight: 600,
                    fontSize: '0.7rem',
                    height: 24,
                    ml: 1,
                  }}
                />
              )}
            </Typography>
            {aiAlerts.length === 0 ? (
              <Typography color="text.secondary" variant="body2">
                No alerts at this time
              </Typography>
            ) : (
              <List>
                {aiAlerts.map((alert, index) => (
                  <ListItem key={index}>
                    <ListItemAvatar>
                      <Avatar sx={{
                        bgcolor: alpha(theme.palette.primary.main, 0.1),
                        color: theme.palette.primary.main,
                      }}>
                        <WarningIcon />
                      </Avatar>
                    </ListItemAvatar>
                    <ListItemText
                      primary={alert.message}
                      secondary={alert.timestamp}
                    />
                  </ListItem>
                ))}
              </List>
            )}
          </Paper>
        </Grid>

        {/* User Activity Monitor */}
        <Grid item xs={12} md={4}>
          <UserActivityMonitor apiClient={apiClient} />
        </Grid>
      </Grid>

    </Box>
  );
}

export default Dashboard;
