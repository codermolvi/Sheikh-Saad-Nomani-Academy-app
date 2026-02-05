import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import ApiClient from '../services/ApiClient';
import { useCache } from '../contexts/CacheContext';
import { db, auth } from '../config/firebase';
import { collection, doc, limit, onSnapshot, orderBy, query, updateDoc, serverTimestamp } from 'firebase/firestore';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Avatar,
  Chip,
  IconButton,
  Button,
  TextField,
  InputAdornment,
  Tabs,
  Tab,
  Paper,
  useTheme,
  alpha,
  LinearProgress,
  Tooltip,
  Badge,
  Alert,
  Divider,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TablePagination,
} from '@mui/material';
import {
  Search as SearchIcon,
  Message as MessageIcon,
  Warning as WarningIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
  Security as SecurityIcon,
  TrendingUp as TrendingUpIcon,
  Analytics as AnalyticsIcon,
  Visibility as ViewIcon,
  Flag as FlagIcon,
  Shield as ShieldIcon,
  Psychology as BehaviorIcon,
  Timeline as TimelineIcon,
  FilterList as FilterIcon,
  Download as DownloadIcon,
  CheckCircle as CheckCircleIcon,
  Refresh as RefreshIcon,
  PlayArrow as PlayIcon,
  NotificationsActive as AlertIcon,
  MicOff as MicOffIcon,
} from '@mui/icons-material';

function ModernPatternReports() {
  const theme = useTheme();
  const cache = useCache();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState(0);
  const [messageAlerts, setMessageAlerts] = useState([]);
  const [audioAlerts, setAudioAlerts] = useState([]);
  const [resolvedAlerts, setResolvedAlerts] = useState([]);
  const [messageAlertsFeed, setMessageAlertsFeed] = useState([]);
  const [messageAlertsLoading, setMessageAlertsLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSeverity, setSelectedSeverity] = useState('all');
  const [dateRange, setDateRange] = useState('all');
  const [selectedAlertType, setSelectedAlertType] = useState('all');
  const [selectedTeacher, setSelectedTeacher] = useState('all');
  const [userMap, setUserMap] = useState({}); // Map of userId to user info
  const [resolvingAlerts, setResolvingAlerts] = useState(new Set()); // Track which alerts are being resolved
  const [resolveDialog, setResolveDialog] = useState({ open: false, alert: null });
  // Pagination state for monitor alerts
  const [openPage, setOpenPage] = useState(0);
  const [openRowsPerPage, setOpenRowsPerPage] = useState(5);
  const [messagePage, setMessagePage] = useState(0);
  const [messageRowsPerPage, setMessageRowsPerPage] = useState(5);
  const [resolvedPage, setResolvedPage] = useState(0);
  const [resolvedRowsPerPage, setResolvedRowsPerPage] = useState(5);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [resolutionCategory, setResolutionCategory] = useState('resolved');
  const [stats, setStats] = useState({
    totalAlerts: 0,
    highPriority: 0,
    resolved: 0,
    accuracy: 95.8,
    audioChunks: 0,
    flaggedAudio: 0
  });

  // Refs to prevent unnecessary re-fetches
  const userMapLoadedRef = useRef(false);
  const lastAlertsUpdateRef = useRef(null);

  const isPlaceholderAlert = (alert) => {
    if (!alert) {
      return true;
    }
    const candidates = [alert.content, alert.transcript];
    const normalized = candidates
      .map(value => (typeof value === 'string' ? value.trim().toLowerCase() : ''))
      .find(value => value);
    return !normalized || normalized === 'no content available';
  };

  const openAlertsRaw = useMemo(
    () => [...messageAlerts, ...audioAlerts],
    [messageAlerts, audioAlerts]
  );

  const placeholderAlerts = useMemo(
    () => [...openAlertsRaw, ...resolvedAlerts].filter(isPlaceholderAlert),
    [openAlertsRaw, resolvedAlerts]
  );

  const isTeacherMonitorAlert = (alert) => {
    const source = alert?.detectionSource || alert?.alertSource || alert?.source || '';
    return source.includes('teacher_activity_monitor') || source.includes('teacher_monitoring');
  };

  const getAlertCategory = (alert = {}) => {
    if (!alert) {
      return 'call';
    }
    if (isTeacherMonitorAlert(alert)) {
      return 'monitor';
    }
    const detection = (alert.detectionSource || '').toLowerCase();
    const source = (alert.source || '').toLowerCase();
    const contentType = (alert.contentType || '').toLowerCase();
    const type = (alert.type || '').toLowerCase();
    const hasPattern = Boolean(alert.pattern);

    if (
      detection.includes('message') ||
      detection.includes('pattern') ||
      source.includes('message') ||
      source.includes('pattern') ||
      contentType.includes('message') ||
      contentType.includes('text') ||
      type.includes('content_warning') ||
      hasPattern
    ) {
      return 'message';
    }

    return 'call';
  };

  const getAlertTypeLabel = (alert) => {
    if (!alert) {
      return 'Unknown';
    }
    const category = getAlertCategory(alert);
    if (category === 'message') {
      return 'Message';
    }
    if (category === 'monitor') {
      return 'Teacher Monitor';
    }
    return 'Call';
  };

  const getAlertTypeColor = (alert) => {
    if (!alert) {
      return 'default';
    }
    const category = getAlertCategory(alert);
    if (category === 'message') {
      return 'primary';
    }
    if (category === 'monitor') {
      return 'warning';
    }
    return 'secondary';
  };

  const buildAlertContent = (alert) => {
    const pickString = (value) => (typeof value === 'string' ? value.trim() : '');
    let contentText = pickString(alert?.content);
    if (!contentText || contentText.toLowerCase() === 'no content available') {
      contentText = pickString(alert?.transcript);
    }
    if (!contentText) {
      contentText = pickString(alert?.reason);
    }
    if (!contentText && alert?.type === 'teacher_unresponsive') {
      if (alert?.silenceDuration) {
        return `Teacher silent for ${alert.silenceDuration} seconds`;
      }
      return 'Teacher activity monitor alert';
    }
    if (!contentText && alert?.type) {
      return alert.type.replace(/_/g, ' ');
    }
    return contentText || '—';
  };

  const getUserName = useCallback((userId) => {
    return userMap[userId]?.name || userId || 'Unknown';
  }, [userMap]);

  const getTimestampMillis = (value) => {
    if (!value) {
      return 0;
    }
    if (value instanceof Date) {
      return value.getTime();
    }
    if (typeof value === 'number') {
      return value;
    }
    if (typeof value === 'string') {
      const parsed = Date.parse(value);
      return Number.isNaN(parsed) ? 0 : parsed;
    }
    if (typeof value?.toDate === 'function') {
      return value.toDate().getTime();
    }
    if (value?.seconds) {
      return (value.seconds * 1000) + Math.floor((value.nanoseconds || 0) / 1_000_000);
    }
    return 0;
  };

  // Filter by date range helper
  const checkDateRange = (timestamp, range) => {
    if (range === 'all') return true;
    const alertTime = getTimestampMillis(timestamp);
    if (!alertTime) return true;

    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    switch (range) {
      case 'today':
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        return alertTime >= todayStart.getTime();
      case 'week':
        return alertTime >= (now - 7 * dayMs);
      case 'month':
        return alertTime >= (now - 30 * dayMs);
      default:
        return true;
    }
  };

  // Get all teachers from userMap
  const uniqueTeachers = useMemo(() => {
    const teachers = [];
    Object.entries(userMap).forEach(([id, user]) => {
      if (user.role === 'teacher') {
        teachers.push({ id, name: user.name || id });
      }
    });
    return teachers.sort((a, b) => a.name.localeCompare(b.name));
  }, [userMap]);

  const formatTimestamp = (timestamp) => {
    const millis = getTimestampMillis(timestamp);
    if (!millis) {
      return '—';
    }
    return new Date(millis).toLocaleString();
  };

  const standardOpenAlerts = useMemo(() => {
    const candidates = openAlertsRaw.filter(alert => getAlertCategory(alert) !== 'monitor');
    return candidates
      .filter(alert => {
        const matchesSeverity = selectedSeverity === 'all' || alert.severity === selectedSeverity;
        const matchesDate = checkDateRange(alert.timestamp, dateRange);
        const alertCategory = getAlertCategory(alert);
        const matchesType = selectedAlertType === 'all' || alertCategory === selectedAlertType;
        const matchesTeacher = selectedTeacher === 'all' || alert.teacherId === selectedTeacher;
        const searchableFields = [
          alert.content,
          alert.transcript,
          alert.reason,
          alert.detectionSource,
          buildAlertContent(alert)
        ];
        const matchesSearch = searchTerm === '' || searchableFields.some(field =>
          typeof field === 'string' && field.toLowerCase().includes(searchTerm.toLowerCase())
        );
        return matchesSeverity && matchesSearch && matchesDate && matchesType && matchesTeacher;
      })
      .map(alert => ({
        ...alert,
        displayContent: buildAlertContent(alert),
        displayAlertType: getAlertTypeLabel(alert),
        displayTeacher: getUserName(alert.teacherId) || alert.teacherName || 'Unknown',
        displayStudent: getUserName(alert.studentId) || alert.studentName || 'Unknown'
      }))
      .sort((a, b) => getTimestampMillis(b.timestamp) - getTimestampMillis(a.timestamp));
  }, [openAlertsRaw, selectedSeverity, searchTerm, userMap, dateRange, selectedAlertType, selectedTeacher]);

  const messageOpenAlerts = useMemo(() => {
    return messageAlertsFeed
      .filter(alert => !alert.resolved)
      .filter(alert => {
        const matchesSeverity = selectedSeverity === 'all' || alert.severity === selectedSeverity;
        const matchesDate = checkDateRange(alert.timestamp || alert.createdAt, dateRange);
        const alertCategory = getAlertCategory(alert);
        const matchesType = selectedAlertType === 'all' || alertCategory === selectedAlertType;
        const matchesTeacher = selectedTeacher === 'all' || alert.teacherId === selectedTeacher;
        const searchableFields = [
          alert.content,
          alert.messageContent,
          alert.reason,
          alert.pattern,
          alert.patternMatched,
          alert.detectionSource,
          buildAlertContent(alert)
        ];
        const matchesSearch = searchTerm === '' || searchableFields.some(field =>
          typeof field === 'string' && field.toLowerCase().includes(searchTerm.toLowerCase())
        );
        return matchesSeverity && matchesSearch && matchesDate && matchesType && matchesTeacher;
      })
      .map(alert => ({
        ...alert,
        displayContent: buildAlertContent(alert),
        displayAlertType: getAlertTypeLabel(alert),
        displayTeacher: getUserName(alert.teacherId) || alert.teacherName || 'Unknown',
        displayStudent: getUserName(alert.studentId) || alert.studentName || 'Unknown'
      }))
      .sort((a, b) => getTimestampMillis(b.timestamp || b.createdAt) - getTimestampMillis(a.timestamp || a.createdAt));
  }, [messageAlertsFeed, selectedSeverity, searchTerm, userMap, dateRange, selectedAlertType, selectedTeacher]);


  const sortedResolvedAlerts = useMemo(
    () => [...resolvedAlerts].sort((a, b) => getTimestampMillis(b.timestamp) - getTimestampMillis(a.timestamp)),
    [resolvedAlerts]
  );

  const displayResolvedAlerts = useMemo(
    () => sortedResolvedAlerts.map(alert => ({
      ...alert,
      displayContent: buildAlertContent(alert),
      displayAlertType: getAlertTypeLabel(alert),
      displayTeacher: getUserName(alert.teacherId) || alert.teacherName || 'Unknown',
      displayStudent: getUserName(alert.studentId) || alert.studentName || 'Unknown'
    })),
    [sortedResolvedAlerts, userMap]
  );

  // Show resolved alerts (excluding monitor alerts) - with filters
  const standardResolvedAlerts = useMemo(() => {
    return displayResolvedAlerts
      .filter(alert => getAlertCategory(alert) !== 'monitor')
      .filter(alert => {
      const matchesSeverity = selectedSeverity === 'all' || alert.severity === selectedSeverity;
      const matchesDate = checkDateRange(alert.timestamp, dateRange);
      const alertCategory = getAlertCategory(alert);
      const matchesType = selectedAlertType === 'all' || alertCategory === selectedAlertType;
      const matchesTeacher = selectedTeacher === 'all' || alert.teacherId === selectedTeacher;
      const searchableFields = [
        alert.content,
        alert.transcript,
        alert.reason,
        alert.detectionSource,
        alert.displayContent
      ];
      const matchesSearch = searchTerm === '' || searchableFields.some(field =>
        typeof field === 'string' && field.toLowerCase().includes(searchTerm.toLowerCase())
      );
      return matchesSeverity && matchesSearch && matchesDate && matchesType && matchesTeacher;
      });
  }, [displayResolvedAlerts, selectedSeverity, dateRange, selectedAlertType, selectedTeacher, searchTerm]);

  const openMessageCount = standardOpenAlerts.filter(alert => getAlertCategory(alert) === 'message').length;
  const openCallCount = standardOpenAlerts.filter(alert => getAlertCategory(alert) === 'call').length;
  const resolvedMessageCount = standardResolvedAlerts.filter(alert => getAlertCategory(alert) === 'message').length;
  const resolvedCallCount = standardResolvedAlerts.filter(alert => getAlertCategory(alert) === 'call').length;
  const messageTabCount = messageOpenAlerts.length;

  // Memoized analytics calculations
  const allAlerts = useMemo(
    () => [...messageAlerts, ...audioAlerts, ...resolvedAlerts],
    [messageAlerts, audioAlerts, resolvedAlerts]
  );

  const severityCounts = useMemo(() => ({
    high: allAlerts.filter(a => a.severity === 'high').length,
    medium: allAlerts.filter(a => a.severity === 'medium').length,
    low: allAlerts.filter(a => a.severity === 'low').length,
  }), [allAlerts]);

  const totalActiveVisible = standardOpenAlerts.length;
  const totalResolvedVisible = standardResolvedAlerts.length;
  const tabOpenCount = standardOpenAlerts.length;
  const tabResolvedCount = standardResolvedAlerts.length;

  useEffect(() => {
    setStats(prevStats => ({
      ...prevStats,
      activeAlerts: totalActiveVisible,
      resolved: totalResolvedVisible
    }));
  }, [totalActiveVisible, totalResolvedVisible]);

  const tabData = [
    {
      label: 'Open Alerts',
      icon: <AlertIcon />,
      count: tabOpenCount
    },
    {
      label: 'Message Alerts',
      icon: <MessageIcon />,
      count: messageTabCount
    },
    {
      label: 'Resolved Cases',
      icon: <CheckCircleIcon />,
      count: tabResolvedCount
    },
    {
      label: 'Analytics',
      icon: <AnalyticsIcon />,
      count: 0
    }
  ];

  // Load user map only once on mount
  useEffect(() => {
    if (!userMapLoadedRef.current) {
      loadUserMap();
    }

    // Handle navigation from dashboard
    if (location.state?.openTab !== undefined) {
      setActiveTab(location.state.openTab);
    }
  }, [location.state]);

  // Memoized function to load user map (cached)
  const loadUserMap = useCallback(async () => {
    if (userMapLoadedRef.current) {
      console.log('📦 User map already loaded, skipping...');
      return;
    }

    try {
      console.log('🔄 Loading user map for alerts...');
      const newUserMap = {};
      let page = 1;
      let hasMore = true;

      // Fetch all pages of users
      while (hasMore) {
        const usersData = await cache.getUsers(page, 100, {});
        if (usersData && usersData.success && usersData.users) {
          usersData.users.forEach(user => {
            newUserMap[user.id] = {
              name: user.name || user.username || user.email || 'Unknown',
              role: user.role
            };
          });

          // Check if there are more pages
          hasMore = usersData.users.length === 100;
          page++;
        } else {
          hasMore = false;
        }
      }

      setUserMap(newUserMap);
      userMapLoadedRef.current = true;
      console.log('✅ User map loaded and cached:', Object.keys(newUserMap).length, 'users');

      // Log counts by role for debugging
      const teachers = Object.values(newUserMap).filter(u => u.role === 'teacher').length;
      const students = Object.values(newUserMap).filter(u => u.role === 'student').length;
      const admins = Object.values(newUserMap).filter(u => u.role === 'admin').length;
      console.log(`📊 Users by role - Teachers: ${teachers}, Students: ${students}, Admins: ${admins}`);
    } catch (error) {
      console.error('Failed to load user map:', error);
    }
  }, [cache]);

  // Real-time updates from cache context (uses onSnapshot) - optimized
  useEffect(() => {
    if (!cache?.realTimeAlerts) {
      setLoading(false);
      return;
    }

    const alerts = cache.realTimeAlerts;

    // Build a key that includes reviewed count to detect resolution changes
    const reviewedCount = alerts.filter(a => a.reviewed).length;
    const alertsKey = `${alerts.length}-${reviewedCount}-${alerts[0]?.id || ''}-${alerts[alerts.length - 1]?.id || ''}`;

    // Skip only if nothing has changed (length, reviewed count, and boundary IDs)
    if (lastAlertsUpdateRef.current === alertsKey) {
      return;
    }
    lastAlertsUpdateRef.current = alertsKey;

    console.log('📊 Processing', alerts.length, 'alerts...');

    const alertsCount = alerts.length;
    const highPriorityCount = alerts.filter(alert => alert.severity === 'high').length;

    const messageActive = [];
    const otherActive = [];
    const resolvedList = [];

    alerts.forEach((alert) => {
      const category = getAlertCategory(alert);
      if (alert.reviewed) {
        resolvedList.push(alert);
      } else if (category === 'message') {
        messageActive.push(alert);
      } else {
        otherActive.push(alert);
      }
    });

    // Batch state updates
    setMessageAlerts(messageActive);
    setAudioAlerts(otherActive);
    setResolvedAlerts(resolvedList);
    setLoading(false);

    // Calculate daily resolved count
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const resolvedToday = resolvedList.filter(alert => {
      const resolvedDate = new Date(alert.reviewedAt || alert.timestamp);
      resolvedDate.setHours(0, 0, 0, 0);
      return resolvedDate.getTime() === today.getTime();
    }).length;

    // Calculate resolution rate
    const totalProcessed = alertsCount;
    const resolutionRate = totalProcessed > 0 ? Math.round((resolvedList.length / totalProcessed) * 100) : 0;

    // Update stats with new metrics
    setStats(prevStats => ({
      ...prevStats,
      resolvedToday,
      highPriority: highPriorityCount,
      resolutionRate,
      totalAlerts: alertsCount,
      accuracy: 95.8
    }));

    console.log('✅ Alerts processed:', {
      message: messageActive.length,
      audio: otherActive.length,
      resolved: resolvedList.length
    });
  }, [cache?.realTimeAlerts]);

  useEffect(() => {
    const alertsRef = collection(db, 'message_alerts');
    const alertsQuery = query(alertsRef, orderBy('timestamp', 'desc'), limit(200));

    const unsubscribe = onSnapshot(alertsQuery, (snapshot) => {
      const alerts = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ...data,
          timestamp: data.timestamp?.toDate?.() || data.timestamp || data.createdAt,
          reviewedAt: data.reviewedAt?.toDate?.() || data.reviewedAt,
          _collection: 'message_alerts'
        };
      });
      setMessageAlertsFeed(alerts);
      setMessageAlertsLoading(false);
    }, (error) => {
      console.error('Message alerts listener error:', error);
      setMessageAlertsFeed([]);
      setMessageAlertsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Manual refresh function
  const handleRefreshAlerts = useCallback(() => {
    console.log('🔄 Manual refresh triggered');
    lastAlertsUpdateRef.current = null; // Force re-process
    userMapLoadedRef.current = false; // Reload user map too
    loadUserMap();
  }, [loadUserMap]);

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
      default: return <FlagIcon />;
    }
  };

  const openResolveDialog = (alert) => {
    setResolveDialog({ open: true, alert });
    setResolutionNotes('');
    setResolutionCategory('resolved');
  };

  const debugLogAlerts = () => {
    console.log('🛠️ Open alerts snapshot:', standardOpenAlerts);
    console.log('🛠️ Resolved alerts snapshot:', displayResolvedAlerts);
    console.log('🛠️ Raw Firestore alerts:', cache?.realTimeAlerts);
    console.log('🛠️ Placeholder alerts:', placeholderAlerts);
  };

  const closeResolveDialog = () => {
    setResolveDialog({ open: false, alert: null });
    setResolutionNotes('');
    setResolutionCategory('resolved');
  };

  const handleResolveAlert = async (alert, notes = '', category = 'resolved') => {
    try {
      if (!alert?.id) {
        return;
      }
      // Add to resolving set to show loading state
      setResolvingAlerts(prev => new Set(prev).add(alert.id));
      
      const isMessageAlert = alert._collection === 'message_alerts';
      console.log(`🔄 Resolving alert ${alert.id} (${isMessageAlert ? 'message_alerts' : 'safety_alerts'})`, { notes, category });
      
      // Get current admin info
      const currentUser = auth.currentUser;
      const adminName = currentUser?.displayName || currentUser?.email || 'Unknown Admin';
      
      // Update Firestore with server timestamp for accuracy
      if (isMessageAlert) {
        await updateDoc(doc(db, 'message_alerts', alert.id), {
          resolved: true,
          resolvedAt: serverTimestamp(),
          resolutionNotes: notes,
          resolutionCategory: category,
          resolvedBy: adminName,
          resolvedByUID: currentUser?.uid
        });
      } else {
        await updateDoc(doc(db, 'safety_alerts', alert.id), {
          reviewed: true,
          reviewedAt: serverTimestamp(),
          resolutionNotes: notes,
          resolutionCategory: category,
          resolvedBy: adminName,
          resolvedByUID: currentUser?.uid
        });
      }
      
      console.log(`✅ Alert ${alert.id} updated in Firestore successfully`);
      
      // Close dialog - the real-time listener will update the UI automatically
      closeResolveDialog();
      
    } catch (error) {
      console.error('❌ Error resolving alert:', error);
      
      // Show user-friendly error message
      alert('Failed to resolve alert. Please try again.');
      
    } finally {
      // Remove from resolving set
      setResolvingAlerts(prev => {
        const newSet = new Set(prev);
        newSet.delete(alert.id);
        return newSet;
      });
    }
  };

  const confirmResolution = () => {
    if (resolveDialog.alert) {
      handleResolveAlert(resolveDialog.alert, resolutionNotes, resolutionCategory);
    }
  };

  return (
    <Box sx={{
      overflow: 'hidden',
      '& .MuiTableCell-root': {
        padding: { xs: '4px 8px', sm: '8px 12px', md: '16px' },
        fontSize: { xs: '0.7rem', sm: '0.8rem', md: '0.875rem' }
      },
      '& .MuiChip-root': {
        fontSize: { xs: '0.6rem', sm: '0.7rem', md: '0.75rem' },
        height: { xs: '20px', sm: '24px', md: '32px' }
      }
    }}>
      {/* Header */}
      <Box sx={{ mb: 3 }}>
        <Typography
          variant="h4"
          sx={{
            fontWeight: 700,
            mb: 1,
          }}
        >
          Pattern-Based Monitoring
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Real-time content analysis using advanced pattern detection
        </Typography>
      </Box>

      {/* Stats Overview */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Tooltip title="Click to view Open Alerts" arrow>
            <Card 
              sx={{ 
                background: `linear-gradient(135deg, ${alpha(theme.palette.warning.main, 0.1)}, ${alpha(theme.palette.warning.main, 0.05)})`,
                border: `1px solid ${alpha(theme.palette.warning.main, 0.2)}`,
                cursor: 'pointer',
              }}
              onClick={() => setActiveTab(0)}
            >
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography variant="h4" fontWeight="bold" color="warning">
                    {stats.activeAlerts}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Open Alerts
                  </Typography>
                </Box>
                <AlertIcon sx={{ fontSize: 40, color: 'warning.main', opacity: 0.7 }} />
              </Box>
            </CardContent>
          </Card>
          </Tooltip>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Tooltip title="Click to view high priority alerts" arrow>
            <Card 
              sx={{ 
                background: `linear-gradient(135deg, ${alpha(theme.palette.error.main, 0.1)}, ${alpha(theme.palette.error.main, 0.05)})`,
                border: `1px solid ${alpha(theme.palette.error.main, 0.2)}`,
                cursor: 'pointer',
              }}
              onClick={() => setActiveTab(0)}
            >
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography variant="h4" fontWeight="bold" color="error">
                    {stats.highPriority}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    High Priority
                  </Typography>
                </Box>
                <ErrorIcon sx={{ fontSize: 40, color: 'error.main', opacity: 0.7 }} />
              </Box>
            </CardContent>
          </Card>
          </Tooltip>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Tooltip title="Click to view Resolved Cases" arrow>
            <Card 
              sx={{ 
                background: `linear-gradient(135deg, ${alpha(theme.palette.success.main, 0.1)}, ${alpha(theme.palette.success.main, 0.05)})`,
                border: `1px solid ${alpha(theme.palette.success.main, 0.2)}`,
                cursor: 'pointer',
              }}
              onClick={() => setActiveTab(2)} // Resolved Cases tab
            >
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography variant="h4" fontWeight="bold" color="success">
                    {stats.resolvedToday}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Resolved Today
                  </Typography>
                </Box>
                <CheckCircleIcon sx={{ fontSize: 40, color: 'success.main', opacity: 0.7 }} />
              </Box>
            </CardContent>
          </Card>
          </Tooltip>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Tooltip title="Click to view Analytics Dashboard" arrow>
            <Card 
              sx={{ 
                background: `linear-gradient(135deg, ${alpha(theme.palette.info.main, 0.1)}, ${alpha(theme.palette.info.main, 0.05)})`,
                border: `1px solid ${alpha(theme.palette.info.main, 0.2)}`,
                cursor: 'pointer',
              }}
              onClick={() => setActiveTab(3)} // Analytics tab
            >
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography variant="h4" fontWeight="bold" color="info">
                    {stats.resolutionRate}%
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Resolution Rate
                  </Typography>
                </Box>
                <AnalyticsIcon sx={{ fontSize: 40, color: 'info.main', opacity: 0.7 }} />
              </Box>
            </CardContent>
          </Card>
          </Tooltip>
        </Grid>
      </Grid>

      {/* Controls */}
      <Box sx={{ mb: 3 }}>
        {/* First Row - Search and Main Filters */}
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', mb: 2 }}>
          <TextField
            size="small"
            placeholder="Search alerts..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            }}
            sx={{ minWidth: { xs: 200, sm: 250 }, flex: 1, maxWidth: 400 }}
          />

          <TextField
            select
            size="small"
            value={selectedSeverity}
            onChange={(e) => setSelectedSeverity(e.target.value)}
            SelectProps={{ native: true }}
            sx={{ minWidth: { xs: 100, sm: 120 } }}
          >
            <option value="all">All Severity</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </TextField>

          <TextField
            select
            size="small"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            SelectProps={{ native: true }}
            sx={{ minWidth: { xs: 100, sm: 120 } }}
          >
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="week">Last 7 Days</option>
            <option value="month">Last 30 Days</option>
          </TextField>

          <TextField
            select
            size="small"
            value={selectedAlertType}
            onChange={(e) => setSelectedAlertType(e.target.value)}
            SelectProps={{ native: true }}
            sx={{ minWidth: { xs: 100, sm: 120 } }}
          >
            <option value="all">All Types</option>
            <option value="message">Message</option>
            <option value="call">Call</option>
          </TextField>

          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={handleRefreshAlerts}
            disabled={loading}
          >
            Refresh
          </Button>
        </Box>

        {/* Second Row - Teacher Filter */}
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <FilterIcon fontSize="small" color="action" />
            <Typography variant="body2" color="text.secondary">Filter by:</Typography>
          </Box>

          <TextField
            select
            size="small"
            value={selectedTeacher}
            onChange={(e) => setSelectedTeacher(e.target.value)}
            SelectProps={{ native: true }}
            sx={{ minWidth: { xs: 140, sm: 160 } }}
          >
            <option value="all">All Teachers</option>
            {uniqueTeachers.map(teacher => (
              <option key={teacher.id} value={teacher.id}>{teacher.name}</option>
            ))}
          </TextField>

          {/* Clear Filters Button */}
          {(selectedSeverity !== 'all' || dateRange !== 'all' || selectedAlertType !== 'all' || selectedTeacher !== 'all' || searchTerm !== '') && (
            <Button
              size="small"
              variant="text"
              onClick={() => {
                setSearchTerm('');
                setSelectedSeverity('all');
                setDateRange('all');
                setSelectedAlertType('all');
                setSelectedTeacher('all');
              }}
              sx={{ textTransform: 'none' }}
            >
              Clear All Filters
            </Button>
          )}
        </Box>
      </Box>

      {/* Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs value={activeTab} onChange={(e, newValue) => setActiveTab(newValue)}>
          {tabData.map((tab, index) => (
            <Tab
              key={index}
              label={
                <Box display="flex" alignItems="center" gap={1}>
                  {tab.icon}
                  {tab.label}
                  <Badge badgeContent={tab.count} color="error" />
                </Box>
              }
            />
          ))}
        </Tabs>
      </Paper>

      {loading && <LinearProgress sx={{ mb: 2 }} />}

      {/* Tab Content */}
      {/* Open Alerts Tab */}
      {activeTab === 0 && (
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Open Alerts ({standardOpenAlerts.length})
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Message and call alerts awaiting review.
            </Typography>
            {standardOpenAlerts.length === 0 ? (
              <Alert severity="success">No unresolved alerts found matching your criteria.</Alert>
            ) : (
              <>
              <TableContainer sx={{
                overflowX: 'auto',
                overflowY: 'auto',
                maxHeight: 500,
                width: '100%',
                maxWidth: '100%',
                '&::-webkit-scrollbar': { width: '8px', height: '8px' },
                '&::-webkit-scrollbar-track': { backgroundColor: alpha(theme.palette.primary.main, 0.05), borderRadius: '10px' },
                '&::-webkit-scrollbar-thumb': { backgroundColor: alpha(theme.palette.primary.main, 0.3), borderRadius: '10px', '&:hover': { backgroundColor: alpha(theme.palette.primary.main, 0.5) } },
                '&::-webkit-scrollbar-corner': { backgroundColor: 'transparent' },
                scrollbarWidth: 'thin',
                scrollbarColor: `${alpha(theme.palette.primary.main, 0.3)} ${alpha(theme.palette.primary.main, 0.05)}`,
              }}>
                <Table sx={{
                  tableLayout: 'auto',
                  width: '100%',
                  minWidth: { xs: '600px', sm: '800px', md: '1000px' }
                }} stickyHeader>
                  <colgroup>
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '28%' }} />
                    <col style={{ width: '16%' }} />
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '8%' }} />
                    <col style={{ width: '8%' }} />
                  </colgroup>
                  <TableHead>
                    <TableRow>
                      <TableCell>Severity</TableCell>
                      <TableCell>Content</TableCell>
                      <TableCell>Reason</TableCell>
                      <TableCell>Alert Type</TableCell>
                      <TableCell>Teacher</TableCell>
                      <TableCell>Student</TableCell>
                      <TableCell>Timestamp</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {standardOpenAlerts
                      .slice(openPage * openRowsPerPage, openPage * openRowsPerPage + openRowsPerPage)
                      .map((alert, index) => (
                      <TableRow key={alert.id || index}>
                        <TableCell>
                          <Chip
                            icon={getSeverityIcon(alert.severity)}
                            label={alert.severity?.toUpperCase()}
                            color={getSeverityColor(alert.severity)}
                            size="small"
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ maxWidth: 320 }}>
                            {alert.displayContent?.length > 120
                              ? `${alert.displayContent.substring(0, 120)}...`
                              : alert.displayContent || '—'}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontSize: '0.8rem' }}>
                            {alert.reason || '—'}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={alert.displayAlertType}
                            size="small"
                            variant="outlined"
                            color={getAlertTypeColor(alert)}
                          />
                        </TableCell>
                        <TableCell>{alert.displayTeacher}</TableCell>
                        <TableCell>{alert.displayStudent}</TableCell>
                        <TableCell>{formatTimestamp(alert.timestamp)}</TableCell>
                        <TableCell>
                          <Chip
                            label={resolvingAlerts.has(alert.id) ? 'Resolving…' : 'Resolve'}
                            color={resolvingAlerts.has(alert.id) ? 'info' : 'warning'}
                            size="small"
                            clickable={!resolvingAlerts.has(alert.id)}
                            onClick={() => !resolvingAlerts.has(alert.id) && openResolveDialog(alert)}
                            sx={{
                              cursor: resolvingAlerts.has(alert.id) ? 'default' : 'pointer',
                              '&:hover': resolvingAlerts.has(alert.id) ? {} : { backgroundColor: 'rgba(25, 118, 210, 0.1)' }
                            }}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                component="div"
                count={standardOpenAlerts.length}
                page={openPage}
                onPageChange={(e, newPage) => setOpenPage(newPage)}
                rowsPerPage={openRowsPerPage}
                onRowsPerPageChange={(e) => {
                  setOpenRowsPerPage(parseInt(e.target.value, 10));
                  setOpenPage(0);
                }}
                rowsPerPageOptions={[5, 10, 25, 50]}
                sx={{ borderTop: `1px solid ${theme.palette.divider}` }}
              />
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Message Alerts Tab */}
      {activeTab === 1 && (
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Message Alerts ({messageOpenAlerts.length})
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Flagged messages requiring review.
            </Typography>
            {messageAlertsLoading && <LinearProgress sx={{ mb: 2 }} />}
            {messageOpenAlerts.length === 0 && !messageAlertsLoading ? (
              <Alert severity="info">No message alerts found matching your criteria.</Alert>
            ) : (
              <>
                <TableContainer sx={{
                  overflowX: 'auto',
                  overflowY: 'auto',
                  maxHeight: 500,
                  width: '100%',
                  maxWidth: '100%',
                  '&::-webkit-scrollbar': { width: '8px', height: '8px' },
                  '&::-webkit-scrollbar-track': { backgroundColor: alpha(theme.palette.primary.main, 0.05), borderRadius: '10px' },
                  '&::-webkit-scrollbar-thumb': { backgroundColor: alpha(theme.palette.primary.main, 0.3), borderRadius: '10px', '&:hover': { backgroundColor: alpha(theme.palette.primary.main, 0.5) } },
                  '&::-webkit-scrollbar-corner': { backgroundColor: 'transparent' },
                  scrollbarWidth: 'thin',
                  scrollbarColor: `${alpha(theme.palette.primary.main, 0.3)} ${alpha(theme.palette.primary.main, 0.05)}`,
                }}>
                  <Table sx={{
                    tableLayout: 'auto',
                    width: '100%',
                    minWidth: { xs: '600px', sm: '800px', md: '1000px' }
                  }} stickyHeader>
                    <colgroup>
                      <col style={{ width: '10%' }} />
                      <col style={{ width: '32%' }} />
                      <col style={{ width: '16%' }} />
                      <col style={{ width: '10%' }} />
                      <col style={{ width: '10%' }} />
                      <col style={{ width: '10%' }} />
                      <col style={{ width: '12%' }} />
                    </colgroup>
                    <TableHead>
                      <TableRow>
                        <TableCell>Severity</TableCell>
                        <TableCell>Content</TableCell>
                        <TableCell>Reason</TableCell>
                        <TableCell>Teacher</TableCell>
                        <TableCell>Student</TableCell>
                        <TableCell>Timestamp</TableCell>
                        <TableCell>Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {messageOpenAlerts
                        .slice(messagePage * messageRowsPerPage, messagePage * messageRowsPerPage + messageRowsPerPage)
                        .map((alert, index) => (
                        <TableRow key={alert.id || index}>
                          <TableCell>
                            <Chip
                              icon={getSeverityIcon(alert.severity)}
                              label={alert.severity?.toUpperCase()}
                              color={getSeverityColor(alert.severity)}
                              size="small"
                            />
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" sx={{ maxWidth: 360 }}>
                              {alert.displayContent?.length > 140
                                ? `${alert.displayContent.substring(0, 140)}...`
                                : alert.displayContent || '—'}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" sx={{ fontSize: '0.8rem' }}>
                              {alert.reason || '—'}
                            </Typography>
                          </TableCell>
                          <TableCell>{alert.displayTeacher}</TableCell>
                          <TableCell>{alert.displayStudent}</TableCell>
                          <TableCell>{formatTimestamp(alert.timestamp || alert.createdAt)}</TableCell>
                          <TableCell>
                            <Chip
                              label={resolvingAlerts.has(alert.id) ? 'Resolving…' : 'Resolve'}
                              color={resolvingAlerts.has(alert.id) ? 'info' : 'warning'}
                              size="small"
                              clickable={!resolvingAlerts.has(alert.id)}
                              onClick={() => !resolvingAlerts.has(alert.id) && openResolveDialog(alert)}
                              sx={{
                                cursor: resolvingAlerts.has(alert.id) ? 'default' : 'pointer',
                                '&:hover': resolvingAlerts.has(alert.id) ? {} : { backgroundColor: 'rgba(25, 118, 210, 0.1)' }
                              }}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
                <TablePagination
                  component="div"
                  count={messageOpenAlerts.length}
                  page={messagePage}
                  onPageChange={(e, newPage) => setMessagePage(newPage)}
                  rowsPerPage={messageRowsPerPage}
                  onRowsPerPageChange={(e) => {
                    setMessageRowsPerPage(parseInt(e.target.value, 10));
                    setMessagePage(0);
                  }}
                  rowsPerPageOptions={[5, 10, 25, 50]}
                  sx={{ borderTop: `1px solid ${theme.palette.divider}` }}
                />
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Resolved Cases Tab */}
      {activeTab === 2 && (
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Resolved Cases ({standardResolvedAlerts.length})
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Recently resolved message and call alerts.
            </Typography>
            {standardResolvedAlerts.length === 0 ? (
              <Alert severity="info">No resolved cases yet. Start resolving alerts to see them here.</Alert>
            ) : (
              <>
              <TableContainer sx={{
                overflowX: 'auto',
                overflowY: 'auto',
                maxHeight: 500,
                width: '100%',
                maxWidth: '100%',
                '&::-webkit-scrollbar': {
                  width: '8px',
                  height: '8px',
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
                '&::-webkit-scrollbar-corner': {
                  backgroundColor: 'transparent',
                },
                scrollbarWidth: 'thin',
                scrollbarColor: `${alpha(theme.palette.primary.main, 0.3)} ${alpha(theme.palette.primary.main, 0.05)}`,
              }}>
                <Table sx={{
                  tableLayout: 'auto',
                  width: '100%',
                  minWidth: { xs: '700px', sm: '900px', md: '1200px' }
                }} stickyHeader>
                  <colgroup>
                    <col style={{ width: '8%' }} />
                    <col style={{ width: '20%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '6%' }} />
                    <col style={{ width: '8%' }} />
                    <col style={{ width: '8%' }} />
                    <col style={{ width: '7%' }} />
                    <col style={{ width: '7%' }} />
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '14%' }} />
                  </colgroup>
                  <TableHead>
                    <TableRow>
                      <TableCell>Severity</TableCell>
                      <TableCell>Content</TableCell>
                      <TableCell>Reason</TableCell>
                      <TableCell>Type</TableCell>
                      <TableCell>Teacher</TableCell>
                      <TableCell>Student</TableCell>
                      <TableCell>Alert Time</TableCell>
                      <TableCell>Resolved Time</TableCell>
                      <TableCell>Category</TableCell>
                      <TableCell>Resolution Notes</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {standardResolvedAlerts
                      .slice(resolvedPage * resolvedRowsPerPage, resolvedPage * resolvedRowsPerPage + resolvedRowsPerPage)
                      .map((alert, index) => (
                      <TableRow key={alert.id || index}>
                        <TableCell>
                          <Chip
                            icon={getSeverityIcon(alert.severity)}
                            label={alert.severity?.toUpperCase()}
                            color={getSeverityColor(alert.severity)}
                            size="small"
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ wordBreak: 'break-word', lineHeight: 1.3 }}>
                            {alert.displayContent?.length > 100
                              ? `${alert.displayContent.substring(0, 100)}...`
                              : alert.displayContent || '—'}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontSize: '0.8rem' }}>
                            {alert.reason}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            {getAlertCategory(alert) === 'monitor' && (
                              <MicOffIcon fontSize="small" color="warning" />
                            )}
                            <Chip
                              label={alert.displayAlertType}
                              size="small"
                              variant="outlined"
                              color={getAlertTypeColor(alert)}
                            />
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontSize: '0.8rem' }}>
                            {alert.displayTeacher}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontSize: '0.8rem' }}>
                            {alert.displayStudent || '—'}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="caption" sx={{ fontSize: '0.7rem' }}>
                            {alert.timestamp ? new Date(alert.timestamp).toLocaleDateString() : '—'}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="caption" sx={{ fontSize: '0.7rem' }}>
                            {alert.reviewedAt ? new Date(alert.reviewedAt).toLocaleDateString() : '—'}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={alert.resolutionCategory?.replace('_', ' ') || 'Resolved'}
                            color={
                              alert.resolutionCategory === 'false_positive' ? 'info' :
                              alert.resolutionCategory === 'escalated' ? 'error' :
                              alert.resolutionCategory === 'pending' ? 'warning' : 'success'
                            }
                            size="small"
                            variant="outlined"
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="caption" sx={{ fontSize: '0.7rem' }}>
                            {alert.resolutionNotes ? (
                              alert.resolutionNotes.length > 50 
                                ? `${alert.resolutionNotes.substring(0, 50)}...`
                                : alert.resolutionNotes
                            ) : 'No notes provided'}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                component="div"
                count={standardResolvedAlerts.length}
                page={resolvedPage}
                onPageChange={(e, newPage) => setResolvedPage(newPage)}
                rowsPerPage={resolvedRowsPerPage}
                onRowsPerPageChange={(e) => {
                  setResolvedRowsPerPage(parseInt(e.target.value, 10));
                  setResolvedPage(0);
                }}
                rowsPerPageOptions={[5, 10, 25, 50]}
                sx={{ borderTop: `1px solid ${theme.palette.divider}` }}
              />
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Analytics Tab */}
      {activeTab === 3 && (() => {
        // Calculate analytics data
  const totalAlertCount = openMessageCount + openCallCount + resolvedMessageCount + resolvedCallCount;
        const messageTotal = openMessageCount + resolvedMessageCount;
        const callTotal = openCallCount + resolvedCallCount;
  const monitorTotal = 0;
        const maxTypeCount = Math.max(messageTotal, callTotal, monitorTotal, 1);
        const maxSeverityCount = Math.max(severityCounts.high, severityCounts.medium, severityCounts.low, 1);

        // Calculate trends by day (last 7 days)
        const getLast7DaysTrend = () => {
          const days = [];
          const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
          for (let i = 6; i >= 0; i--) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            date.setHours(0, 0, 0, 0);
            const nextDate = new Date(date);
            nextDate.setDate(nextDate.getDate() + 1);

            const count = allAlerts.filter(alert => {
              const alertTime = getTimestampMillis(alert.timestamp);
              return alertTime >= date.getTime() && alertTime < nextDate.getTime();
            }).length;

            days.push({
              day: dayNames[date.getDay()],
              date: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
              count
            });
          }
          return days;
        };

        const trendData = getLast7DaysTrend();
        const maxDayCount = Math.max(...trendData.map(d => d.count), 1);

        // Top teachers with most alerts
        const teacherAlertCounts = {};
        allAlerts.forEach(alert => {
          const teacherId = alert.teacherId;
          if (teacherId) {
            const teacherName = userMap[teacherId]?.name || alert.teacherName || teacherId;
            teacherAlertCounts[teacherName] = (teacherAlertCounts[teacherName] || 0) + 1;
          }
        });
        const topTeachers = Object.entries(teacherAlertCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5);
        const maxTeacherCount = topTeachers.length > 0 ? topTeachers[0][1] : 1;

        return (
          <Box>
            <Typography variant="h6" gutterBottom sx={{ mb: 3 }}>
              Analytics Dashboard
            </Typography>

            {/* Summary Stats Row */}
            <Grid container spacing={2} sx={{ mb: 3 }}>
              <Grid item xs={6} sm={3}>
                <Card sx={{ textAlign: 'center', p: 2, background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.1)}, ${alpha(theme.palette.primary.main, 0.05)})` }}>
                  <Typography variant="h3" fontWeight="bold" color="primary">{stats.totalAlerts}</Typography>
                  <Typography variant="body2" color="text.secondary">Total Alerts</Typography>
                </Card>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Card sx={{ textAlign: 'center', p: 2, background: `linear-gradient(135deg, ${alpha(theme.palette.warning.main, 0.1)}, ${alpha(theme.palette.warning.main, 0.05)})` }}>
                  <Typography variant="h3" fontWeight="bold" color="warning.main">{stats.activeAlerts}</Typography>
                  <Typography variant="body2" color="text.secondary">Open</Typography>
                </Card>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Card sx={{ textAlign: 'center', p: 2, background: `linear-gradient(135deg, ${alpha(theme.palette.success.main, 0.1)}, ${alpha(theme.palette.success.main, 0.05)})` }}>
                  <Typography variant="h3" fontWeight="bold" color="success.main">{stats.resolved}</Typography>
                  <Typography variant="body2" color="text.secondary">Resolved</Typography>
                </Card>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Card sx={{ textAlign: 'center', p: 2, background: `linear-gradient(135deg, ${alpha(theme.palette.info.main, 0.1)}, ${alpha(theme.palette.info.main, 0.05)})` }}>
                  <Typography variant="h3" fontWeight="bold" color="info.main">{stats.resolutionRate}%</Typography>
                  <Typography variant="body2" color="text.secondary">Resolution Rate</Typography>
                </Card>
              </Grid>
            </Grid>

            <Grid container spacing={3}>
              {/* Alert Type Distribution */}
              <Grid item xs={12} md={6}>
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="h6" gutterBottom>Alert Type Distribution</Typography>
                    <Box sx={{ mt: 2 }}>
                      <Box sx={{ mb: 2 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                          <Typography variant="body2">Message Alerts</Typography>
                          <Typography variant="body2" fontWeight="bold">{messageTotal}</Typography>
                        </Box>
                        <LinearProgress
                          variant="determinate"
                          value={(messageTotal / maxTypeCount) * 100}
                          sx={{ height: 10, borderRadius: 5, backgroundColor: alpha(theme.palette.primary.main, 0.1),
                            '& .MuiLinearProgress-bar': { backgroundColor: theme.palette.primary.main, borderRadius: 5 }
                          }}
                        />
                      </Box>
                      <Box sx={{ mb: 2 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                          <Typography variant="body2">Call Alerts</Typography>
                          <Typography variant="body2" fontWeight="bold">{callTotal}</Typography>
                        </Box>
                        <LinearProgress
                          variant="determinate"
                          value={(callTotal / maxTypeCount) * 100}
                          sx={{ height: 10, borderRadius: 5, backgroundColor: alpha(theme.palette.secondary.main, 0.1),
                            '& .MuiLinearProgress-bar': { backgroundColor: theme.palette.secondary.main, borderRadius: 5 }
                          }}
                        />
                      </Box>
                      <Box sx={{ mb: 2 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                          <Typography variant="body2">Monitor Alerts</Typography>
                          <Typography variant="body2" fontWeight="bold">{monitorTotal}</Typography>
                        </Box>
                        <LinearProgress
                          variant="determinate"
                          value={(monitorTotal / maxTypeCount) * 100}
                          sx={{ height: 10, borderRadius: 5, backgroundColor: alpha(theme.palette.warning.main, 0.1),
                            '& .MuiLinearProgress-bar': { backgroundColor: theme.palette.warning.main, borderRadius: 5 }
                          }}
                        />
                      </Box>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>

              {/* Severity Distribution */}
              <Grid item xs={12} md={6}>
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="h6" gutterBottom>Severity Distribution</Typography>
                    <Box sx={{ mt: 2 }}>
                      <Box sx={{ mb: 2 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                          <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Box sx={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: theme.palette.error.main }} />
                            High Priority
                          </Typography>
                          <Typography variant="body2" fontWeight="bold" color="error">{severityCounts.high}</Typography>
                        </Box>
                        <LinearProgress
                          variant="determinate"
                          value={(severityCounts.high / maxSeverityCount) * 100}
                          sx={{ height: 10, borderRadius: 5, backgroundColor: alpha(theme.palette.error.main, 0.1),
                            '& .MuiLinearProgress-bar': { backgroundColor: theme.palette.error.main, borderRadius: 5 }
                          }}
                        />
                      </Box>
                      <Box sx={{ mb: 2 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                          <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Box sx={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: theme.palette.warning.main }} />
                            Medium Priority
                          </Typography>
                          <Typography variant="body2" fontWeight="bold" color="warning.main">{severityCounts.medium}</Typography>
                        </Box>
                        <LinearProgress
                          variant="determinate"
                          value={(severityCounts.medium / maxSeverityCount) * 100}
                          sx={{ height: 10, borderRadius: 5, backgroundColor: alpha(theme.palette.warning.main, 0.1),
                            '& .MuiLinearProgress-bar': { backgroundColor: theme.palette.warning.main, borderRadius: 5 }
                          }}
                        />
                      </Box>
                      <Box sx={{ mb: 2 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                          <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Box sx={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: theme.palette.info.main }} />
                            Low Priority
                          </Typography>
                          <Typography variant="body2" fontWeight="bold" color="info.main">{severityCounts.low}</Typography>
                        </Box>
                        <LinearProgress
                          variant="determinate"
                          value={(severityCounts.low / maxSeverityCount) * 100}
                          sx={{ height: 10, borderRadius: 5, backgroundColor: alpha(theme.palette.info.main, 0.1),
                            '& .MuiLinearProgress-bar': { backgroundColor: theme.palette.info.main, borderRadius: 5 }
                          }}
                        />
                      </Box>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>

              {/* 7-Day Trend Chart */}
              <Grid item xs={12}>
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="h6" gutterBottom>Alert Trend (Last 7 Days)</Typography>
                    <Box sx={{ mt: 2, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', height: 200, gap: 1 }}>
                      {trendData.map((day, index) => (
                        <Box key={index} sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                          <Typography variant="caption" fontWeight="bold" sx={{ mb: 0.5 }}>{day.count}</Typography>
                          <Box
                            sx={{
                              width: '100%',
                              maxWidth: 60,
                              height: `${Math.max((day.count / maxDayCount) * 150, 4)}px`,
                              backgroundColor: day.count > 0 ? theme.palette.primary.main : alpha(theme.palette.primary.main, 0.2),
                              borderRadius: '4px 4px 0 0',
                              transition: 'height 0.3s ease',
                              '&:hover': {
                                backgroundColor: theme.palette.primary.dark,
                              }
                            }}
                          />
                          <Typography variant="caption" sx={{ mt: 1, fontWeight: 600 }}>{day.day}</Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem' }}>{day.date}</Typography>
                        </Box>
                      ))}
                    </Box>
                  </CardContent>
                </Card>
              </Grid>

              {/* Top Teachers with Alerts */}
              <Grid item xs={12} md={6}>
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="h6" gutterBottom>Top Teachers by Alerts</Typography>
                    {topTeachers.length === 0 ? (
                      <Typography variant="body2" color="text.secondary">No teacher data available</Typography>
                    ) : (
                      <Box sx={{ mt: 2 }}>
                        {topTeachers.map(([name, count], index) => (
                          <Box key={name} sx={{ mb: 2 }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                              <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Chip label={index + 1} size="small" sx={{ width: 24, height: 24, fontSize: '0.7rem' }} />
                                {name}
                              </Typography>
                              <Typography variant="body2" fontWeight="bold">{count}</Typography>
                            </Box>
                            <LinearProgress
                              variant="determinate"
                              value={(count / maxTeacherCount) * 100}
                              sx={{ height: 8, borderRadius: 4, backgroundColor: alpha(theme.palette.primary.main, 0.1),
                                '& .MuiLinearProgress-bar': {
                                  backgroundColor: index === 0 ? theme.palette.error.main :
                                    index === 1 ? theme.palette.warning.main : theme.palette.primary.main,
                                  borderRadius: 4
                                }
                              }}
                            />
                          </Box>
                        ))}
                      </Box>
                    )}
                  </CardContent>
                </Card>
              </Grid>

              {/* Resolution Stats */}
              <Grid item xs={12} md={6}>
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="h6" gutterBottom>Resolution Overview</Typography>
                    <Box sx={{ mt: 2 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', mb: 3 }}>
                        <Box sx={{ position: 'relative', display: 'inline-flex' }}>
                          <Box
                            sx={{
                              width: 120,
                              height: 120,
                              borderRadius: '50%',
                              background: `conic-gradient(
                                ${theme.palette.success.main} 0deg ${(stats.resolutionRate / 100) * 360}deg,
                                ${alpha(theme.palette.grey[300], 0.3)} ${(stats.resolutionRate / 100) * 360}deg 360deg
                              )`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Box sx={{
                              width: 90,
                              height: 90,
                              borderRadius: '50%',
                              backgroundColor: 'background.paper',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexDirection: 'column'
                            }}>
                              <Typography variant="h4" fontWeight="bold" color="success.main">{stats.resolutionRate}%</Typography>
                              <Typography variant="caption" color="text.secondary">Resolved</Typography>
                            </Box>
                          </Box>
                        </Box>
                      </Box>
                      <Divider sx={{ my: 2 }} />
                      <Grid container spacing={2}>
                        <Grid item xs={6}>
                          <Box textAlign="center">
                            <Typography variant="h5" fontWeight="bold" color="success.main">{stats.resolvedToday}</Typography>
                            <Typography variant="caption" color="text.secondary">Resolved Today</Typography>
                          </Box>
                        </Grid>
                        <Grid item xs={6}>
                          <Box textAlign="center">
                            <Typography variant="h5" fontWeight="bold" color="error.main">{stats.highPriority}</Typography>
                            <Typography variant="caption" color="text.secondary">High Priority</Typography>
                          </Box>
                        </Grid>
                      </Grid>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>
          </Box>
        );
      })()}

      {/* Resolution Dialog */}
      <Dialog 
        open={resolveDialog.open} 
        onClose={closeResolveDialog}
        maxWidth="md"
        fullWidth
        sx={{
          '& .MuiDialog-paper': {
            margin: { xs: 1, sm: 2 },
            width: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 32px)' },
            maxHeight: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 32px)' }
          }
        }}
      >
        <DialogTitle>
          <Box display="flex" alignItems="center" gap={1}>
            <CheckCircleIcon color="success" />
            Resolve Safety Alert
          </Box>
        </DialogTitle>
        <DialogContent>
          {resolveDialog.alert && (
            <Box>
              {/* Alert Summary */}
              <Card variant="outlined" sx={{ mb: 3 }}>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    Alert Details
                  </Typography>
                  <Grid container spacing={2}>
                    <Grid item xs={12} sm={6}>
                      <Typography variant="body2" color="text.secondary">
                        <strong>Type:</strong> {getAlertTypeLabel(resolveDialog.alert)}
                      </Typography>
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <Typography variant="body2" color="text.secondary">
                        <strong>Severity:</strong> {resolveDialog.alert.severity?.toUpperCase()}
                      </Typography>
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <Typography variant="body2" color="text.secondary">
                        <strong>Teacher:</strong> {getUserName(resolveDialog.alert.teacherId)}
                      </Typography>
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <Typography variant="body2" color="text.secondary">
                        <strong>Student:</strong> {getUserName(resolveDialog.alert.studentId)}
                      </Typography>
                    </Grid>
                    <Grid item xs={12}>
                      <Typography variant="body2" color="text.secondary">
                        <strong>Reason:</strong> {resolveDialog.alert.reason}
                      </Typography>
                    </Grid>
                    <Grid item xs={12}>
                      <Typography variant="body2" color="text.secondary">
                        <strong>Content:</strong> {(() => {
                          const rawContent = resolveDialog.alert.content || resolveDialog.alert.messageContent || resolveDialog.alert.transcript || '';
                          return rawContent?.toLowerCase() === 'no content available' ? '—' : rawContent || '—';
                        })()}
                      </Typography>
                    </Grid>
                  </Grid>
                </CardContent>
              </Card>

              {/* Resolution Category */}
              <Box sx={{ mb: 3 }}>
                <Typography variant="subtitle1" gutterBottom>
                  Resolution Category
                </Typography>
                <TextField
                  select
                  fullWidth
                  value={resolutionCategory}
                  onChange={(e) => setResolutionCategory(e.target.value)}
                  SelectProps={{ native: true }}
                >
                  <option value="resolved">Resolved - Valid Alert</option>
                  <option value="false_positive">False Positive - Not a Real Concern</option>
                  <option value="escalated">Escalated - Requires Further Action</option>
                  <option value="pending">Pending - Need More Information</option>
                </TextField>
              </Box>

              {/* Resolution Notes */}
              <Box sx={{ mb: 2 }}>
                <Typography variant="subtitle1" gutterBottom>
                  Resolution Notes
                </Typography>
                <TextField
                  multiline
                  rows={4}
                  fullWidth
                  placeholder="Add detailed notes about how this alert was resolved, any actions taken, or reasoning for the resolution category..."
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  variant="outlined"
                />
                <Typography variant="caption" color="text.secondary">
                  These notes will be saved with the resolution for audit and review purposes.
                </Typography>
              </Box>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={closeResolveDialog}>
            Cancel
          </Button>
          <Button 
            onClick={confirmResolution}
            variant="contained"
            color="success"
            disabled={!resolutionNotes.trim()}
          >
            Confirm Resolution
          </Button>
        </DialogActions>
      </Dialog>

    </Box>
  );
}

export default ModernPatternReports;
