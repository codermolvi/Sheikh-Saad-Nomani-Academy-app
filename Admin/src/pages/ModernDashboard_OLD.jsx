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
  LinearProgress,
  IconButton,
  Tooltip,
  useTheme,
  alpha,
  CircularProgress,
} from '@mui/material';
import {
  People as PeopleIcon,
  Message as MessageIcon,
  VideoCall as VideoCallIcon,
  Warning as WarningIcon,
  Refresh as RefreshIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  AccessTime as AccessTimeIcon,
  Security as SecurityIcon,
  Analytics as AnalyticsIcon,
  Circle as CircleIcon,
} from '@mui/icons-material';
import AudioMonitoringDashboard from '../components/AudioMonitoringDashboard';
import ApiClient from '../services/ApiClient';
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip as ChartTooltip,
  Legend,
  Filler,
} from 'chart.js';
import UserActivityMonitor from '../components/UserActivityMonitor';
import { API_BASE_URL } from '../config/environment';
import { useCache } from '../contexts/CacheContext';

// Register ChartJS components
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  ChartTooltip,
  Legend,
  Filler
);

// Modern Stat Card Component
function StatCard({ icon, title, value, change, color, subtitle, loading = false }) {
  const theme = useTheme();
  const isPositive = change >= 0;

  return (
    <Card
      sx={{
        height: '100%',
        background: `linear-gradient(135deg, ${alpha(color, 0.1)} 0%, ${alpha(color, 0.05)} 100%)`,
        border: `1px solid ${alpha(color, 0.2)}`,
        position: 'relative',
        overflow: 'hidden',
        transition: 'all 0.3s ease-in-out',
        '&:hover': {
          transform: 'translateY(-4px)',
          boxShadow: `0 12px 32px ${alpha(color, 0.3)}`,
          border: `1px solid ${alpha(color, 0.4)}`,
        },
      }}
    >
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <Box>
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: 2,
                background: loading 
                  ? `linear-gradient(135deg, ${alpha(color, 0.3)} 0%, ${alpha(color, 0.1)} 100%)`
                  : `linear-gradient(135deg, ${color} 0%, ${alpha(color, 0.8)} 100%)`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                mb: 2,
                boxShadow: `0 4px 16px ${alpha(color, 0.4)}`,
                opacity: loading ? 0.6 : 1,
              }}
            >
              {loading ? <CircularProgress size={24} sx={{ color: 'white' }} /> : icon}
            </Box>
            
            <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>
              {title}
            </Typography>
            
            {loading ? (
              <Box sx={{ mt: 0.5, mb: 1 }}>
                <LinearProgress 
                  sx={{ 
                    height: 32,
                    borderRadius: 2,
                    backgroundColor: alpha(color, 0.1),
                    '& .MuiLinearProgress-bar': {
                      backgroundColor: alpha(color, 0.3),
                    }
                  }} 
                />
              </Box>
            ) : (
              <Typography variant="h4" sx={{ fontWeight: 700, mt: 0.5, mb: 1 }}>
                {value.toLocaleString()}
              </Typography>
            )}
            
            {subtitle && !loading && (
              <Typography variant="caption" color="text.secondary">
                {subtitle}
              </Typography>
            )}
          </Box>
          
          {change !== undefined && !loading && (
            <Chip
              icon={isPositive ? <TrendingUpIcon /> : <TrendingDownIcon />}
              label={`${isPositive ? '+' : ''}${change}%`}
              size="small"
              sx={{
                backgroundColor: isPositive ? alpha(theme.palette.success.main, 0.1) : alpha(theme.palette.error.main, 0.1),
                color: isPositive ? theme.palette.success.main : theme.palette.error.main,
                border: `1px solid ${isPositive ? alpha(theme.palette.success.main, 0.3) : alpha(theme.palette.error.main, 0.3)}`,
                fontWeight: 600,
              }}
            />
          )}
        </Box>
      </CardContent>
      
      {/* Background decoration */}
      <Box
        sx={{
          position: 'absolute',
          right: -24,
          bottom: -24,
          width: 96,
          height: 96,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${alpha(color, 0.1)} 0%, transparent 70%)`,
        }}
      />
    </Card>
  );
}

// Modern Activity Item Component
function ActivityItem({ activity, isNew }) {
  const theme = useTheme();
  const getActivityIcon = (type) => {
    switch (type) {
      case 'message': return <MessageIcon />;
      case 'call': return <VideoCallIcon />;
      case 'alert': return <WarningIcon />;
      case 'user': return <PeopleIcon />;
      default: return <CircleIcon />;
    }
  };

  const getActivityColor = (type) => {
    switch (type) {
      case 'message': return theme.palette.info.main;
      case 'call': return theme.palette.success.main;
      case 'alert': return theme.palette.warning.main;
      case 'user': return theme.palette.primary.main;
      default: return theme.palette.text.secondary;
    }
  };

  return (
    <ListItem
      sx={{
        borderRadius: 2,
        mb: 1,
        backgroundColor: isNew ? alpha(theme.palette.primary.main, 0.05) : 'transparent',
        border: isNew ? `1px solid ${alpha(theme.palette.primary.main, 0.2)}` : '1px solid transparent',
        transition: 'all 0.2s ease-in-out',
        '&:hover': {
          backgroundColor: alpha(theme.palette.primary.main, 0.05),
          transform: 'translateX(4px)',
        },
      }}
    >
      <ListItemAvatar>
        <Avatar
          sx={{
            backgroundColor: alpha(getActivityColor(activity.type), 0.1),
            color: getActivityColor(activity.type),
            border: `2px solid ${alpha(getActivityColor(activity.type), 0.2)}`,
          }}
        >
          {getActivityIcon(activity.type)}
        </Avatar>
      </ListItemAvatar>
      <ListItemText
        primary={activity.message}
        secondary={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
            <AccessTimeIcon sx={{ fontSize: 14 }} />
            <Typography variant="caption">
              {new Date(activity.timestamp).toLocaleTimeString()}
            </Typography>
            {activity.user && (
              <>
                <Typography variant="caption" sx={{ mx: 0.5 }}>•</Typography>
                <Typography variant="caption" color="primary">
                  {activity.user}
                </Typography>
              </>
            )}
          </Box>
        }
        primaryTypographyProps={{
          fontSize: '0.875rem',
          fontWeight: isNew ? 600 : 400,
        }}
      />
      {isNew && (
        <Chip
          label="New"
          size="small"
          color="primary"
          sx={{ fontSize: '0.625rem', height: 20 }}
        />
      )}
    </ListItem>
  );
}

function ModernDashboard({ user, socketManager, apiClient }) {
  const theme = useTheme();
  const cache = useCache();
  
  const [stats, setStats] = useState({
    totalUsers: 0,
    activeUsers: 0,
    totalMessages: 0,
    activeCalls: 0,
    userChange: 0,
    messageChange: 0,
    callChange: 0,
  });
  const [recentActivity, setRecentActivity] = useState([]);
  const [aiAlerts, setAiAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Chart data - will be populated with real data
  const [chartData, setChartData] = useState({
    userActivity: {
      labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      datasets: [{
        label: 'Active Users',
        data: [0, 0, 0, 0, 0, 0, 0],
        borderColor: theme.palette.primary.main,
        backgroundColor: alpha(theme.palette.primary.main, 0.1),
        tension: 0.4,
        fill: true,
      }]
    },
    messageVolume: {
      labels: ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00'],
      datasets: [{
        label: 'Messages',
        data: [0, 0, 0, 0, 0, 0],
        backgroundColor: alpha(theme.palette.info.main, 0.8),
        borderColor: theme.palette.info.main,
        borderWidth: 2,
        borderRadius: 8,
      }]
    },
    userDistribution: {
      labels: ['Students', 'Teachers', 'Admins'],
      datasets: [{
        data: [0, 0, 0],
        backgroundColor: [
          alpha(theme.palette.primary.main, 0.8),
          alpha(theme.palette.secondary.main, 0.8),
          alpha(theme.palette.warning.main, 0.8),
        ],
        borderWidth: 0,
      }]
    }
  });

  useEffect(() => {
    // Check if we have cached data first for instant loading
    const cachedUserStats = cache.getCachedData('userStats');
    const cachedMessageStats = cache.getCachedData('messageStats');
    const cachedCallStats = cache.getCachedData('callStats');
    
    if (cachedUserStats?.success && cachedMessageStats?.success && cachedCallStats?.success) {
      // We have cached data, display it immediately
      setLoading(false);
      const userStats = cachedUserStats.stats || { total: 0, active: 0 };
      const messageStats = cachedMessageStats.stats || { total: 0 };
      const callStats = cachedCallStats.stats || { active: 0 };
      
      setStats({
        totalUsers: userStats.total || 0,
        activeUsers: userStats.active || 0,
        totalMessages: messageStats.total || 0,
        activeCalls: callStats.active || 0,
        userChange: 0,
        messageChange: 0,
        callChange: 0,
      });
    }
    
    // Load fresh data (will use cache if available, or fetch if needed)
    loadDashboardData();
    
    // Listen for real-time updates including AI alerts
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
  }, [cache]);

  const loadChartData = async () => {
    try {
      // Load user distribution data from stats endpoint
      const userStatsResponse = await apiClient.getUserStats();
      if (userStatsResponse.success && userStatsResponse.stats && userStatsResponse.stats.roles) {
        const roles = userStatsResponse.stats.roles;
        const students = roles.student || 0;
        const teachers = roles.teacher || 0;
        const admins = roles.admin || 0;

        setChartData(prev => ({
          ...prev,
          userDistribution: {
            ...prev.userDistribution,
            datasets: [{
              ...prev.userDistribution.datasets[0],
              data: [students, teachers, admins]
            }]
          }
        }));
      }

      // Message volume and weekly activity charts not available yet in backend
      // Charts will show empty state until these endpoints are implemented
      console.log('Detailed chart data (hourly/weekly) not implemented in backend yet');

    } catch (error) {
      console.error('Failed to load chart data:', error);
    }
  };

  const loadDashboardData = async (forceRefresh = false) => {
    setLoading(true);
    try {
      // Use cached API calls - much faster on subsequent loads
      const [userStatsResult, messageStatsResult, callStatsResult, activityResult] = await Promise.allSettled([
        cache.getUserStats(forceRefresh),
        cache.getMessageStats(forceRefresh),
        cache.getCallStats(forceRefresh),
        cache.getRecentActivity(10, forceRefresh)
      ]);

      // Process user stats - backend returns data in stats object
      const userStats = userStatsResult.status === 'fulfilled' && userStatsResult.value?.success 
        ? userStatsResult.value.stats 
        : { total: 0, active: 0 };

      // Process message stats - backend returns data in stats object
      const messageStats = messageStatsResult.status === 'fulfilled' && messageStatsResult.value?.success 
        ? messageStatsResult.value.stats 
        : { total: 0 };

      // Process call stats - backend returns data in stats object
      const callStats = callStatsResult.status === 'fulfilled' && callStatsResult.value?.success 
        ? callStatsResult.value.stats 
        : { active: 0 };

      // Process activity data
      const activityData = activityResult.status === 'fulfilled' && activityResult.value?.success 
        ? activityResult.value.activities || []
        : [];

      setStats({
        totalUsers: userStats.total || 0,
        activeUsers: userStats.active || 0,
        totalMessages: messageStats.total || 0,
        activeCalls: callStats.active || 0,
        userChange: 0, // Backend doesn't provide change percentages yet
        messageChange: 0,
        callChange: 0,
      });

      // Process real activity data
      const processedActivity = activityData.map((activity, index) => ({
        id: activity.id || index + 1,
        type: activity.type || 'user',
        message: activity.message || activity.description || 'System activity',
        timestamp: new Date(activity.timestamp || activity.createdAt),
        user: activity.user,
        isNew: activity.isNew || (Date.now() - new Date(activity.timestamp).getTime()) < 300000, // New if less than 5 minutes old
      })).slice(0, 10);

      setRecentActivity(processedActivity);

      // AI alerts are handled via Socket.io, not REST API
      setAiAlerts([]);

      // Load real chart data
      await loadChartData();

    } catch (error) {
      console.error('Failed to load dashboard data:', error);
      // Set fallback stats
      setStats({
        totalUsers: 0,
        activeUsers: 0,
        totalMessages: 0,
        activeCalls: 0,
        userChange: 0,
        messageChange: 0,
        callChange: 0,
      });
      setRecentActivity([]);
      setAiAlerts([]);
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadDashboardData(true); // Force refresh from API
    setTimeout(() => setRefreshing(false), 1000);
  };

  const handleUserStatusUpdate = (data) => {
    setStats(prev => ({
      ...prev,
      activeUsers: data.activeUsers
    }));
  };

  const handleMessageReceived = (data) => {
    setStats(prev => ({
      ...prev,
      totalMessages: prev.totalMessages + 1
    }));
  };

  const handleAiAlert = (alert) => {
    setAiAlerts(prev => [alert, ...prev].slice(0, 5));
    setRecentActivity(prev => [{
      id: Date.now(),
      type: 'alert',
      message: alert.message,
      timestamp: new Date(),
      severity: alert.severity,
      isNew: true
    }, ...prev].slice(0, 10));
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        backgroundColor: alpha(theme.palette.background.paper, 0.9),
        titleColor: theme.palette.text.primary,
        bodyColor: theme.palette.text.secondary,
        borderColor: theme.palette.divider,
        borderWidth: 1,
        borderRadius: 8,
        padding: 12,
      },
    },
    scales: {
      x: {
        grid: {
          display: false,
        },
        ticks: {
          color: theme.palette.text.secondary,
        },
      },
      y: {
        grid: {
          color: alpha(theme.palette.divider, 0.5),
        },
        ticks: {
          color: theme.palette.text.secondary,
        },
      },
    },
  };

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
            Dashboard Overview
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Welcome back, {user?.name || user?.email}. Here's what's happening today.
          </Typography>
        </Box>
        
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Tooltip title="Refresh data">
            <IconButton
              onClick={handleRefresh}
              sx={{
                backgroundColor: alpha(theme.palette.primary.main, 0.1),
                '&:hover': {
                  backgroundColor: alpha(theme.palette.primary.main, 0.2),
                },
              }}
            >
              <RefreshIcon sx={{ 
                fontSize: 20,
                animation: refreshing ? 'spin 1s linear infinite' : 'none',
                '@keyframes spin': {
                  '0%': { transform: 'rotate(0deg)' },
                  '100%': { transform: 'rotate(360deg)' },
                },
              }} />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Stats Grid */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            icon={<PeopleIcon sx={{ color: 'white' }} />}
            title="Total Users"
            value={stats.totalUsers}
            change={stats.userChange}
            color={theme.palette.primary.main}
            subtitle={`${stats.activeUsers} active now`}
            loading={loading}
          />
        </Grid>
        
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            icon={<MessageIcon sx={{ color: 'white' }} />}
            title="Messages"
            value={stats.totalMessages}
            change={stats.messageChange}
            color={theme.palette.info.main}
            subtitle="Last 24 hours"
            loading={loading}
          />
        </Grid>
        
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            icon={<VideoCallIcon sx={{ color: 'white' }} />}
            title="Active Calls"
            value={stats.activeCalls}
            change={stats.callChange}
            color={theme.palette.success.main}
            subtitle="Currently ongoing"
            loading={loading}
          />
        </Grid>
        
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            icon={<SecurityIcon sx={{ color: 'white' }} />}
            title="AI Alerts"
            value={aiAlerts.length}
            color={theme.palette.warning.main}
            subtitle="Requires attention"
            loading={loading}
          />
        </Grid>
      </Grid>

      {/* Charts Row */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} md={8}>
          <Card sx={{ height: 400 }}>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                <Typography variant="h6" fontWeight={600}>
                  User Activity Trend
                </Typography>
                <Chip
                  icon={<AnalyticsIcon />}
                  label="Last 7 days"
                  size="small"
                  variant="outlined"
                />
              </Box>
              
              <Box sx={{ height: 300 }}>
                <Line data={chartData.userActivity} options={chartOptions} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
        
        <Grid item xs={12} md={4}>
          <Card sx={{ height: 400 }}>
            <CardContent>
              <Typography variant="h6" fontWeight={600} sx={{ mb: 3 }}>
                User Distribution
              </Typography>
              
              <Box sx={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Doughnut 
                  data={chartData.userDistribution} 
                  options={{
                    ...chartOptions,
                    cutout: '70%',
                    plugins: {
                      ...chartOptions.plugins,
                      legend: {
                        display: true,
                        position: 'bottom',
                        labels: {
                          padding: 20,
                          usePointStyle: true,
                          color: theme.palette.text.secondary,
                        },
                      },
                    },
                  }} 
                />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Activity and Alerts Row */}
      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card sx={{ height: 400 }}>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6" fontWeight={600}>
                  Recent Activity
                </Typography>
                <Chip
                  label={`${recentActivity.filter(a => a.isNew).length} new`}
                  size="small"
                  color="primary"
                  variant="outlined"
                />
              </Box>
              
              <List sx={{ overflow: 'auto', maxHeight: 320 }}>
                {recentActivity.map((activity) => (
                  <ActivityItem
                    key={activity.id}
                    activity={activity}
                    isNew={activity.isNew}
                  />
                ))}
              </List>
            </CardContent>
          </Card>
        </Grid>
        
        <Grid item xs={12} md={6}>
          <Card sx={{ height: 400 }}>
            <CardContent>
              <Typography variant="h6" fontWeight={600} sx={{ mb: 3 }}>
                Message Volume
              </Typography>
              
              <Box sx={{ height: 300 }}>
                <Bar 
                  data={chartData.messageVolume} 
                  options={{
                    ...chartOptions,
                    plugins: {
                      ...chartOptions.plugins,
                      legend: {
                        display: false,
                      },
                    },
                  }} 
                />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Loading Overlay */}
      {loading && (
        <Box
          sx={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: alpha(theme.palette.background.default, 0.8),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
          }}
        >
          <CircularProgress />
        </Box>
      )}

    </Box>
  );
}

export default ModernDashboard;
