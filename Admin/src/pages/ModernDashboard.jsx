import React, { useState, useEffect, useCallback, useRef } from 'react';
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
  ChevronRight as ChevronRightIcon,
} from '@mui/icons-material';
import UserActivityMonitor from '../components/UserActivityMonitor';
import { API_BASE_URL } from '../config/environment';
import { useCache } from '../contexts/CacheContext';
import ActivityService from '../services/ActivityService';
import RealTimeAlertsService from '../services/RealTimeAlertsService';
import { useNavigate } from 'react-router-dom';


// Modern Stat Card Component
function StatCard({ title, value, change, color, subtitle, loading = false }) {
  const theme = useTheme();
  const isPositive = change >= 0;

  return (
    <Card
      sx={{
        height: 120,
        background: `linear-gradient(135deg, ${alpha(color, 0.08)} 0%, ${alpha(color, 0.02)} 100%)`,
        border: `1px solid ${alpha(color, 0.15)}`,
        boxShadow: 'none',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center'
      }}
    >
      <CardContent sx={{ py: 1.5 }}>
        <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>
          {title}
        </Typography>

        {loading ? (
          <Box sx={{ mt: 0.5 }}>
            <LinearProgress 
              sx={{ 
                height: 22,
                borderRadius: 2,
                backgroundColor: alpha(color, 0.1),
                '& .MuiLinearProgress-bar': {
                  backgroundColor: alpha(color, 0.3)
                }
              }} 
            />
          </Box>
        ) : (
          <Typography variant="h4" sx={{ fontWeight: 700, mt: 0.5 }}>
            {value.toLocaleString()}
          </Typography>
        )}

        {subtitle && !loading && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            {subtitle}
          </Typography>
        )}

        {change !== undefined && !loading && (
          <Chip
            icon={isPositive ? <TrendingUpIcon /> : <TrendingDownIcon />}
            label={`${isPositive ? '+' : ''}${change}%`}
            size="small"
            sx={{
              mt: 1,
              backgroundColor: isPositive ? alpha(theme.palette.success.main, 0.12) : alpha(theme.palette.error.main, 0.12),
              color: isPositive ? theme.palette.success.main : theme.palette.error.main,
              border: `1px solid ${isPositive ? alpha(theme.palette.success.main, 0.3) : alpha(theme.palette.error.main, 0.3)}`,
              fontWeight: 600,
            }}
          />
        )}
      </CardContent>
    </Card>
  );
}

// Modern Activity Item Component
function ActivityItem({ activity, isNew }) {
  const theme = useTheme();
  const navigate = useNavigate();
  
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

  const handleActivityClick = () => {
    if (activity.navigateTo) {
      navigate(activity.navigateTo, { 
        state: activity.navigationState || {} 
      });
    }
  };

  const isClickable = Boolean(activity.navigateTo);

  return (
    <ListItem
      button={isClickable}
      onClick={handleActivityClick}
      sx={{
        borderRadius: 2,
        mb: 1,
        backgroundColor: isNew ? alpha(theme.palette.primary.main, 0.05) : 'transparent',
        border: isNew ? `1px solid ${alpha(theme.palette.primary.main, 0.2)}` : '1px solid transparent',
        transition: 'all 0.2s ease-in-out',
        cursor: isClickable ? 'pointer' : 'default',
        '&:hover': {
          backgroundColor: alpha(theme.palette.primary.main, 0.08),
          transform: isClickable ? 'translateX(4px)' : 'none',
          boxShadow: isClickable ? `0 4px 12px ${alpha(theme.palette.primary.main, 0.15)}` : 'none',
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
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
            <AccessTimeIcon sx={{ fontSize: 14 }} />
            <Typography variant="caption" component="span">
              {activity.timestamp
                ? new Date(activity.timestamp).toLocaleString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })
                : 'Recently'}
            </Typography>
            {activity.user && (
              <>
                <Typography variant="caption" component="span" sx={{ mx: 0.5 }}>•</Typography>
                <Typography variant="caption" component="span" color="primary">
                  {activity.user}
                </Typography>
              </>
            )}
          </span>
        }
        primaryTypographyProps={{
          fontSize: '0.875rem',
          fontWeight: isNew ? 600 : 400,
        }}
      />
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        {isNew && (
          <Chip
            label="New"
            size="small"
            color="primary"
            sx={{ fontSize: '0.625rem', height: 20 }}
          />
        )}
        {isClickable && (
          <ChevronRightIcon sx={{ 
            fontSize: 18, 
            color: 'text.secondary',
            opacity: 0.6,
            transition: 'all 0.2s ease-in-out',
            '.MuiListItem-root:hover &': {
              opacity: 1,
              transform: 'translateX(2px)',
            }
          }} />
        )}
      </Box>
    </ListItem>
  );
}

function ModernDashboard({ user, socketManager, apiClient }) {
  const theme = useTheme();
  const cache = useCache();
  const navigate = useNavigate();
  const initialLoadDone = useRef(false);
  const ACTIVITY_CACHE_KEY = 'dashboard-recent-activity';
  const ACTIVITY_CACHE_TTL = 60000; // 1 minute cache for activity

  const [stats, setStats] = useState({
    totalUsers: 0,
    activeUsers: 0,
    teacherCount: 0,
    studentCount: 0,
    parentCount: 0,
    adminCount: 0,
    onlineTeachers: 0,
    onlineStudents: 0,
    activeCalls: 0,
    userChange: 0,
    callChange: 0,
  });
  const [recentActivity, setRecentActivity] = useState([]);
  const [aiAlerts, setAiAlerts] = useState([]);
  const [firestoreAlerts, setFirestoreAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Helper to extract stats from cached data
  const extractStatsFromCache = useCallback(() => {
    const cachedUserStats = cache.getCachedData('userStats');
    const cachedCallStats = cache.getCachedData('callStats');
    const cachedActivity = cache.getCachedData(ACTIVITY_CACHE_KEY);

    if (cachedUserStats?.success) {
      const userStats = cachedUserStats.stats || { total: 0, active: 0 };
      const callStats = cachedCallStats?.success ? cachedCallStats.stats : { active: 0 };

      setStats({
        totalUsers: userStats.total || userStats.totalUsers || 0,
        activeUsers: userStats.active || userStats.activeUsers || 0,
        teacherCount: userStats.teachers || userStats.breakdown?.teachers || 0,
        studentCount: userStats.students || userStats.breakdown?.students || 0,
        parentCount: userStats.breakdown?.parents || 0,
        adminCount: userStats.breakdown?.admins || 0,
        onlineTeachers: userStats.onlineBreakdown?.teachers || 0,
        onlineStudents: userStats.onlineBreakdown?.students || 0,
        activeCalls: callStats?.active || 0,
        userChange: 0,
        callChange: 0,
      });

      // Load cached activity if available
      if (cachedActivity && Array.isArray(cachedActivity)) {
        setRecentActivity(cachedActivity);
      }

      return true;
    }
    return false;
  }, [cache]);

  useEffect(() => {
    if (initialLoadDone.current) return;
    initialLoadDone.current = true;

    // Check if we have cached data first for instant loading
    const hasCachedData = extractStatsFromCache();

    if (hasCachedData) {
      // We have cached data, display it immediately and load fresh data in background
      setLoading(false);
      loadDashboardData(false, true); // silent background refresh
    } else {
      // No cached data, show loading and fetch
      loadDashboardData();
    }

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
  }, []);

  // Subscribe to real-time Firestore alerts
  useEffect(() => {
    console.log('🔥 Setting up Firestore alerts subscription');

    const { unsubscribe } = RealTimeAlertsService.subscribeToAlerts((alertData) => {
      console.log('🚨 Received Firestore alerts update:', alertData);

      if (alertData.error) {
        console.error('❌ Firestore alerts error:', alertData.error);
        return;
      }

      // Update Firestore alerts state
      setFirestoreAlerts(alertData.alerts);

      // Add new alerts to recent activity
      if (alertData.changes.added.length > 0) {
        const newActivities = alertData.changes.added.map(alert => ({
          id: `firestore_${alert.id}`,
          type: 'alert',
          message: `${alert.severity.toUpperCase()}: ${alert.reason} - "${alert.content?.substring(0, 50)}..."`,
          timestamp: alert.timestamp || new Date(),
          severity: alert.severity,
          source: 'firestore',
          isNew: true,
          alert: alert
        }));

        setRecentActivity(prev => [...newActivities, ...prev].slice(0, 10));
      }
    }, { limit: 20 });

    return () => {
      console.log('🔥 Cleaning up Firestore alerts subscription');
      unsubscribe();
    };
  }, []);


  const loadDashboardData = useCallback(async (forceRefresh = false, silentRefresh = false) => {
    // Only show loading indicator if not a silent background refresh
    if (!silentRefresh) {
      setLoading(true);
    }

    try {
      console.log('📊 Dashboard: Loading dashboard data...', { forceRefresh, silentRefresh });

      // Use cached API calls - much faster on subsequent loads
      const [userStatsResult, callStatsResult] = await Promise.allSettled([
        cache.getUserStats(forceRefresh),
        cache.getCallStats(forceRefresh),
      ]);

      // Process user stats - backend returns data in stats object
      const userStats = userStatsResult.status === 'fulfilled' && userStatsResult.value?.success
        ? userStatsResult.value.stats
        : { total: 0, active: 0 };

      // Process call stats - backend returns data in stats object
      const callStats = callStatsResult.status === 'fulfilled' && callStatsResult.value?.success
        ? callStatsResult.value.stats
        : { active: 0 };

      // Safely set stats with proper fallbacks
      const newStats = {
        totalUsers: (userStats?.total) || userStats?.totalUsers || 0,
        activeUsers: (userStats?.active) || userStats?.activeUsers || 0,
        teacherCount: userStats?.teachers || userStats?.breakdown?.teachers || 0,
        studentCount: userStats?.students || userStats?.breakdown?.students || 0,
        parentCount: userStats?.breakdown?.parents || 0,
        adminCount: userStats?.breakdown?.admins || 0,
        onlineTeachers: userStats?.onlineBreakdown?.teachers || 0,
        onlineStudents: userStats?.onlineBreakdown?.students || 0,
        activeCalls: (callStats?.active) || 0,
        userChange: 0,
        callChange: 0,
      };

      setStats(newStats);

      // Check for cached activity first
      const cachedActivity = cache.getCachedData(ACTIVITY_CACHE_KEY);
      if (!forceRefresh && cachedActivity && Array.isArray(cachedActivity) && cachedActivity.length > 0) {
        setRecentActivity(cachedActivity);
      } else {
        // Load recent activity from Firebase and cache it
        const recentActivityData = await ActivityService.getRecentActivity(10);
        setRecentActivity(recentActivityData);
        cache.setCachedData(ACTIVITY_CACHE_KEY, recentActivityData);
      }

      // AI alerts are handled via Socket.io, not REST API
      setAiAlerts([]);

    } catch (error) {
      console.error('Failed to load dashboard data:', error);
      // Only reset stats if not a silent refresh (preserve existing data on background refresh failure)
      if (!silentRefresh) {
        setStats({
          totalUsers: 0,
          activeUsers: 0,
          teacherCount: 0,
          studentCount: 0,
          parentCount: 0,
          adminCount: 0,
          onlineTeachers: 0,
          onlineStudents: 0,
          activeCalls: 0,
          userChange: 0,
          callChange: 0,
        });
        setRecentActivity([]);
        setAiAlerts([]);
      }
    } finally {
      if (!silentRefresh) {
        setLoading(false);
      }
    }
  }, [cache]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    // Invalidate activity cache before refresh
    cache.setCachedData(ACTIVITY_CACHE_KEY, null);
    await loadDashboardData(true, false); // Force refresh from API
    setTimeout(() => setRefreshing(false), 500);
  }, [cache, loadDashboardData]);

  const handleUserStatusUpdate = useCallback((data) => {
    setStats(prev => ({
      ...prev,
      activeUsers: data.activeUsers
    }));
  }, []);

  const handleMessageReceived = useCallback((data) => {
    setStats(prev => ({
      ...prev,
      totalMessages: prev.totalMessages + 1
    }));
  }, []);

  const handleAiAlert = useCallback((alert) => {
    setAiAlerts(prev => [alert, ...prev].slice(0, 5));
    setRecentActivity(prev => [{
      id: Date.now(),
      type: 'alert',
      message: alert.message,
      timestamp: new Date(),
      severity: alert.severity,
      isNew: true
    }, ...prev].slice(0, 10));
  }, []);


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
        
      </Box>

      {/* Stats Grid */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Total Users"
            value={stats.totalUsers}
            change={stats.userChange}
            color={theme.palette.primary.main}
            loading={loading}
          />
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Total Teachers"
            value={stats.teacherCount}
            color={theme.palette.primary.main}
            subtitle={`${stats.onlineTeachers} online now`}
            loading={loading}
          />
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Total Students"
            value={stats.studentCount}
            color={theme.palette.primary.main}
            subtitle={`${stats.onlineStudents} online now`}
            loading={loading}
          />
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Active Calls"
            value={stats.activeCalls}
            change={stats.callChange}
            color={theme.palette.primary.main}
            subtitle="Currently ongoing"
            loading={loading}
          />
        </Grid>

      </Grid>


      {/* Recent Activity Row */}
      <Grid container spacing={3}>
        <Grid item xs={12}>
          <Card sx={{ height: 400 }}>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6" fontWeight={600}>
                  Recent Activity
                </Typography>
                <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                  <Chip
                    label={`${recentActivity.filter(a => a.isNew).length} new`}
                    size="small"
                    color="primary"
                    variant="outlined"
                  />
                  <Button
                    size="small"
                    variant="text"
                    onClick={() => navigate('/ai-reports')}
                    sx={{ textTransform: 'none' }}
                  >
                    View Alert Reports →
                  </Button>
                </Box>
              </Box>
              
              {loading ? (
                <Box sx={{ textAlign: 'center', py: 4 }}>
                  <CircularProgress size={32} />
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                    Loading activities...
                  </Typography>
                </Box>
              ) : (
                <List sx={{
                    overflow: 'auto',
                    maxHeight: 320,
                    '&::-webkit-scrollbar': {
                      width: '8px',
                    },
                    '&::-webkit-scrollbar-track': {
                      backgroundColor: alpha(theme.palette.primary.main, 0.05),
                      borderRadius: '10px',
                    },
                    '&::-webkit-scrollbar-thumb': {
                      backgroundColor: alpha(theme.palette.primary.main, 0.3),
                      borderRadius: '10px',
                      border: '2px solid transparent',
                      backgroundClip: 'padding-box',
                      '&:hover': {
                        backgroundColor: alpha(theme.palette.primary.main, 0.5),
                      },
                    },
                    scrollbarWidth: 'thin',
                    scrollbarColor: `${alpha(theme.palette.primary.main, 0.3)} ${alpha(theme.palette.primary.main, 0.05)}`,
                  }}>
                  {recentActivity.length === 0 ? (
                    <Box sx={{
                      textAlign: 'center',
                      py: 6,
                      color: 'text.secondary'
                    }}>
                      <AccessTimeIcon sx={{ fontSize: 48, opacity: 0.3, mb: 2 }} />
                      <Typography variant="body1" color="text.secondary">
                        No recent activity to display
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                        Activities from messages, calls, and alerts will appear here
                      </Typography>
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<RefreshIcon />}
                        onClick={handleRefresh}
                        sx={{ mt: 2 }}
                      >
                        Refresh
                      </Button>
                    </Box>
                  ) : (
                    recentActivity.map((activity) => (
                      <ActivityItem
                        key={activity.id}
                        activity={activity}
                        isNew={activity.isNew}
                      />
                    ))
                  )}
                </List>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>


    </Box>
  );
}

export default ModernDashboard;
