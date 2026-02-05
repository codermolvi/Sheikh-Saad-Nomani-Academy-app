import React, { useState, useEffect } from 'react';
import {
  Box,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
  IconButton,
  Avatar,
  Menu,
  MenuItem,
  Chip,
  Divider,
  Tooltip,
  Badge,
  Paper,
  useTheme,
  useMediaQuery,
  alpha,
} from '@mui/material';
import {
  Dashboard as DashboardIcon,
  People as PeopleIcon,
  Message as MessageIcon,
  Analytics as AnalyticsIcon,
  Settings as SettingsIcon,
  Logout as LogoutIcon,
  Notifications as NotificationsIcon,
  Circle as CircleIcon,
  ExpandLess,
  ExpandMore,
  Close as CloseIcon,
  Minimize as MinimizeIcon,
  CropSquare as MaximizeIcon,
  Visibility as VisibilityIcon,
  AdminPanelSettings as AdminIcon,
  Menu as MenuIcon,
  LibraryMusic as RecordingsIcon,
  Warning as WarningIcon,
  History as HistoryIcon,
} from '@mui/icons-material';
import { useNavigate, useLocation } from 'react-router-dom';
import ConnectionStatus from './ConnectionStatus';
import { useCache } from '../contexts/CacheContext';
import MessagingService from '../services/MessagingService';

const drawerWidth = 280;

// Base menu items - badges will be populated dynamically
const baseMenuItems = [
  {
    path: '/dashboard',
    label: 'Dashboard',
    icon: <DashboardIcon />,
    description: 'Overview and metrics'
  },
  {
    path: '/users',
    label: 'User Management',
    icon: <PeopleIcon />,
    description: 'Manage users and permissions'
  },
  {
    path: '/messages',
    label: 'Messages',
    icon: <MessageIcon />,
    description: 'Monitor conversations'
  },
  {
    path: '/monitoring',
    label: 'Real-Time Monitoring',
    icon: <VisibilityIcon />,
    description: 'Live video call supervision'
  },
  {
    path: '/call-logs',
    label: 'Call Logs & History',
    icon: <HistoryIcon />,
    description: 'View call history and logs for each teacher'
  },
  {
    path: '/ai-reports',
    label: 'Alert Reports',
    icon: <AnalyticsIcon />,
    description: 'Alert-based monitoring and alerts'
  },
  {
    path: '/settings',
    label: 'Settings',
    icon: <SettingsIcon />,
    description: 'System configuration'
  },
];

// Modern Window Controls Component
function WindowControls() {
  const theme = useTheme();
  
  const handleMinimize = async () => {
    try {
      if (window.electronAPI) {
        await window.electronAPI.minimize();
      }
    } catch (error) {
      console.error('Failed to minimize window:', error);
    }
  };

  const handleMaximize = async () => {
    try {
      if (window.electronAPI) {
        await window.electronAPI.maximize();
      }
    } catch (error) {
      console.error('Failed to maximize window:', error);
    }
  };

  const handleClose = async () => {
    try {
      if (window.electronAPI) {
        await window.electronAPI.close();
      }
    } catch (error) {
      console.error('Failed to close window:', error);
    }
  };

  return (
    <Box sx={{ 
      display: 'flex', 
      gap: 0,
      '-webkit-app-region': 'no-drag',
    }}>
      <IconButton
        size="small"
        onClick={handleMinimize}
        sx={{
          width: 46,
          height: 32,
          borderRadius: 0,
          backgroundColor: 'transparent',
          color: 'rgba(255, 255, 255, 0.7)',
          '&:hover': {
            backgroundColor: 'rgba(255, 255, 255, 0.1)',
            color: 'rgba(255, 255, 255, 0.9)',
          },
        }}
      >
        <MinimizeIcon fontSize="small" />
      </IconButton>
      
      <IconButton
        size="small"
        onClick={handleMaximize}
        sx={{
          width: 46,
          height: 32,
          borderRadius: 0,
          backgroundColor: 'transparent',
          color: 'rgba(255, 255, 255, 0.7)',
          '&:hover': {
            backgroundColor: 'rgba(255, 255, 255, 0.1)',
            color: 'rgba(255, 255, 255, 0.9)',
          },
        }}
      >
        <MaximizeIcon fontSize="small" />
      </IconButton>
      
      <IconButton
        size="small"
        onClick={handleClose}
        sx={{
          width: 46,
          height: 32,
          borderRadius: 0,
          backgroundColor: 'transparent',
          color: 'rgba(255, 255, 255, 0.7)',
          '&:hover': {
            backgroundColor: '#E81123',
            color: '#FFFFFF',
          },
        }}
      >
        <CloseIcon fontSize="small" />
      </IconButton>
    </Box>
  );
}

// Modern Sidebar Component
function ModernSidebar({ user, onLogout, mobileOpen, handleDrawerToggle }) {
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [badges, setBadges] = useState({
    messages: 0,
    patternReports: 0,
    patternAlerts: 0,
  });
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const cache = useCache();

  useEffect(() => {
    loadBadgeData();

    // Refresh badge data periodically to catch changes when messages are marked as seen
    const refreshInterval = setInterval(() => {
      loadBadgeData();
    }, 10000); // Refresh every 10 seconds

    // Listen for custom event when conversation is seen by admin
    const handleConversationSeen = () => {
      loadBadgeData();
    };
    window.addEventListener('conversationSeenByAdmin', handleConversationSeen);

    return () => {
      clearInterval(refreshInterval);
      window.removeEventListener('conversationSeenByAdmin', handleConversationSeen);
    };
  }, []);

  // Update badges when real-time alerts change
  useEffect(() => {
    if (cache && cache.realTimeAlerts) {
      const unresolvedAlertsCount = cache.realTimeAlerts.filter(alert => !alert.reviewed).length;
      setBadges(prev => ({
        ...prev,
        patternReports: unresolvedAlertsCount
      }));
    }
  }, [cache?.realTimeAlerts]);

  // Also refresh badge when navigating to messages page (they might have viewed messages)
  useEffect(() => {
    if (location.pathname === '/messages') {
      // Slight delay to allow marking as seen to complete
      const timer = setTimeout(() => {
        loadBadgeData();
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [location.pathname]);

  const loadBadgeData = async () => {
    try {
      if (!cache) return;

      // Load UNSEEN flagged messages count (only messages not yet viewed by admin)
      const unseenMessagesResponse = await MessagingService.getUnseenFlaggedMessagesCount();
      const unseenFlaggedMessages = unseenMessagesResponse.success ? unseenMessagesResponse.count : 0;

      // Load unresolved alerts count from real-time alerts
      const unresolvedAlertsCount = cache.realTimeAlerts
        ? cache.realTimeAlerts.filter(alert => !alert.reviewed).length
        : 0;

      // Load unread pattern detection alerts count from Firestore
      let unreadPatternAlerts = 0;
      try {
        const { collection, query, where, getDocs } = await import('firebase/firestore');
        const { db } = await import('../config/firebase');

        const patternAlertsQuery = query(
          collection(db, 'safety_alerts'),
          where('alertType', '==', 'pattern_detection'),
          where('reviewed', '==', false)
        );

        const snapshot = await getDocs(patternAlertsQuery);
        unreadPatternAlerts = snapshot.size;
      } catch (error) {
        console.error('Failed to load pattern alerts count:', error);
      }

      setBadges({
        messages: unseenFlaggedMessages,
        patternReports: unresolvedAlertsCount,
        patternAlerts: unreadPatternAlerts,
      });
    } catch (error) {
      console.error('Failed to load badge data:', error);
    }
  };

  // Create menu items with dynamic badges
  const menuItems = baseMenuItems.map(item => ({
    ...item,
    badge: item.path === '/messages' ? badges.messages :
           item.path === '/ai-reports' ? badges.patternReports :
           item.path === '/pattern-alerts' ? badges.patternAlerts :
           null
  }));

  const handleLogout = () => {
    onLogout();
  };

  const handleNavigation = (path) => {
    navigate(path);
  };

  const drawerContent = (
    <>
      {/* Header */}
      <Box sx={{ 
        p: 3, 
        backgroundColor: '#FFFFFF',
      }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
          <AdminIcon sx={{ color: 'primary.main', fontSize: 32 }} />
          <Typography
            variant="h5"
            sx={{
              fontWeight: 700,
              color: theme.palette.primary.main,
            }}
          >
            Admin Panel
          </Typography>
        </Box>
        <Typography variant="caption" sx={{ color: theme.palette.primary.main, fontWeight: 500 }}>
          Video Call Management System
        </Typography>
      </Box>

      {/* Navigation - Scrollable */}
      <Box sx={{ 
        flex: 1, 
        p: 2,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}>
        <Box sx={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          // Hide scrollbar completely
          '&::-webkit-scrollbar': {
            display: 'none',
          },
          // Hide scrollbar for Firefox
          scrollbarWidth: 'none',
          // Hide scrollbar for IE and Edge
          msOverflowStyle: 'none',
        }}>
          <List sx={{ gap: 1 }}>
          {menuItems.map((item) => {
            const isSelected = location.pathname === item.path;
            
            return (
              <Tooltip
                key={item.path}
                title={item.description}
                placement="right"
                arrow
              >
                <ListItemButton
                  selected={isSelected}
                  onClick={() => handleNavigation(item.path)}
                  sx={{
                    borderRadius: 2,
                    mb: 1,
                    minHeight: 56,
                    px: 2,
                    position: 'relative',
                    overflow: 'hidden',
                    '&::before': isSelected ? {
                      content: '""',
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: 4,
                      backgroundColor: theme.palette.primary.main,
                      borderRadius: '0 4px 4px 0',
                    } : {},
                    '&:hover': {
                      backgroundColor: `rgba(${theme.palette.primary.main.replace('#', '').match(/.{2}/g).map(hex => parseInt(hex, 16)).join(', ')}, 0.08)`,
                      transform: 'translateX(4px)',
                      '& .MuiListItemIcon-root': {
                        color: theme.palette.primary.main,
                      },
                    },
                  }}
                >
                  <ListItemIcon
                    sx={{
                      color: isSelected ? theme.palette.primary.main : 'text.secondary',
                      minWidth: 40,
                      transition: 'all 0.2s ease-in-out',
                    }}
                  >
                    {item.badge ? (
                      <Badge badgeContent={item.badge} color="error">
                        {item.icon}
                      </Badge>
                    ) : (
                      item.icon
                    )}
                  </ListItemIcon>
                  <ListItemText
                    primary={item.label}
                    primaryTypographyProps={{
                      fontSize: '0.875rem',
                      fontWeight: isSelected ? 600 : 500,
                      color: isSelected ? 'primary.main' : 'text.primary',
                    }}
                  />
                </ListItemButton>
              </Tooltip>
            );
          })}
          </List>
        </Box>
      </Box>

      {/* User Profile */}
      <Box sx={{ 
        p: 2, 
        backgroundColor: '#FFFFFF',
      }}>

        {/* Professional Logout Button */}
        <Box
          onClick={handleLogout}
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            p: 1.5,
            borderRadius: 2,
            cursor: 'pointer',
            background: 'linear-gradient(135deg, #f5f5f5 0%, #e8e8e8 100%)',
            border: `1px solid ${theme.palette.divider}`,
            boxShadow: '0 3px 8px rgba(0, 0, 0, 0.12)',
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            position: 'relative',
            overflow: 'hidden',
            '&:before': {
              content: '""',
              position: 'absolute',
              top: 0,
              left: '-100%',
              width: '100%',
              height: '100%',
              background: 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)',
              transition: 'left 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
              zIndex: 0,
            },
            '&:hover': {
              transform: 'translateY(-2px)',
              boxShadow: '0 8px 25px rgba(220, 38, 38, 0.25)',
              borderColor: '#dc2626',
              '&:before': {
                left: 0,
              },
              '& .MuiTypography-root': {
                color: '#FFFFFF',
                fontWeight: 700,
                transform: 'scale(1.05)',
              },
            },
          }}
        >
          <Typography
            variant="body1"
            sx={{
              fontWeight: 600,
              color: theme.palette.text.primary,
              transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
              position: 'relative',
              zIndex: 1,
              letterSpacing: '0.5px',
              textTransform: 'uppercase',
              fontSize: '0.8rem',
            }}
          >
            Sign Out
          </Typography>
        </Box>
      </Box>
    </>
  );

  return (
    <Box component="nav" sx={{ 
      width: { md: drawerWidth + 24 }, // Account for floating margins (16px left + 8px right)
      flexShrink: { md: 0 },
    }}>
      {/* Mobile drawer */}
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={handleDrawerToggle}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': {
            width: drawerWidth,
            boxSizing: 'border-box',
            border: 'none',
            backgroundColor: '#FFFFFF',
            borderRadius: '0 24px 24px 0',
            
            // Deep inset shadow effects from top and bottom using theme color
            boxShadow: `
              inset 0 6px 12px ${theme.palette.primary.main}40,
              inset 0 3px 6px ${theme.palette.primary.main}26,
              inset 0 1px 3px ${theme.palette.primary.main}1A,
              inset 0 -6px 12px ${theme.palette.primary.main}40,
              inset 0 -3px 6px ${theme.palette.primary.main}26,
              inset 0 -1px 3px ${theme.palette.primary.main}1A
            `,
            
            // Glass morphism effect
            backdropFilter: 'blur(40px) saturate(180%)',
            WebkitBackdropFilter: 'blur(40px) saturate(180%)',
            
            // Scrollable content
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          },
        }}
      >
        {drawerContent}
      </Drawer>
      
      {/* Desktop drawer - Fancy Floating Style */}
      <Drawer
        variant="permanent"
        sx={{
          display: { xs: 'none', md: 'block' },
          '& .MuiDrawer-paper': {
            width: drawerWidth,
            boxSizing: 'border-box',
            border: 'none',
            
            // Fancy floating sidebar with margins and curves
            backgroundColor: '#FFFFFF',
            marginTop: '48px', // Space from top for title bar (32px) + margin (16px)
            marginLeft: '16px', // Left margin for floating
            marginBottom: '16px', // Bottom margin for floating
            marginRight: '8px', // Small right margin
            height: 'calc(100vh - 80px)', // Adjust height for title bar (32px) + margins (48px)
            borderRadius: '24px', // More rounded corners for fancy look
            
            // Deep inset shadow effects from top and bottom using theme color
            boxShadow: `
              inset 0 6px 12px ${theme.palette.primary.main}40,
              inset 0 3px 6px ${theme.palette.primary.main}26,
              inset 0 1px 3px ${theme.palette.primary.main}1A,
              inset 0 -6px 12px ${theme.palette.primary.main}40,
              inset 0 -3px 6px ${theme.palette.primary.main}26,
              inset 0 -1px 3px ${theme.palette.primary.main}1A
            `,
            
            // Glass morphism effect
            backdropFilter: 'blur(40px) saturate(180%)',
            WebkitBackdropFilter: 'blur(40px) saturate(180%)',
            
            // Remove fancy hover animation
            transition: 'none',
            
            // Scrollable content
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          },
        }}
        open
      >
        {drawerContent}
      </Drawer>
    </Box>
  );
}

// Modern Title Bar Component
function ModernTitleBar({ currentPath, handleDrawerToggle }) {
  const theme = useTheme();
  const location = useLocation();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  
  const getPageTitle = () => {
    const path = currentPath || location.pathname;
    const menuItem = baseMenuItems.find(item => item.path === path);
    return menuItem ? menuItem.label : 'Dashboard';
  };
  
  return (
    <>
    {isMobile && (
    <Paper
      elevation={2}
      sx={{
        height: 64,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        px: 3,
        backgroundColor: '#FFFFFF',
        backdropFilter: 'blur(20px)',
        borderRadius: 0,
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.3)',
        WebkitAppRegion: 'drag',
        position: 'absolute',
        top: 32,
        left: { xs: 0, md: 0 },
        right: 0,
        zIndex: theme.zIndex.appBar + 1,
        '&::before': {
          content: '""',
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '1px',
          background: 'linear-gradient(90deg, transparent 0%, rgba(51, 150, 211, 0.5) 50%, transparent 100%)',
        },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <IconButton
          color="inherit"
          aria-label="open drawer"
          edge="start"
          onClick={handleDrawerToggle}
          sx={{ mr: 2, WebkitAppRegion: 'no-drag' }}
        >
          <MenuIcon />
        </IconButton>
      </Box>
    </Paper>
    )}
    </>
  );
}

// Main Layout Component
function ModernLayout({ children, user, onLogout, socketManager }) {
  const theme = useTheme();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  return (
    <Box sx={{ 
      display: 'flex',
      minHeight: '100vh',
      backgroundColor: theme.palette.background.default,
      padding: 0, // Remove all padding
    }}>
      {/* Sidebar */}
      <ModernSidebar 
        user={user} 
        onLogout={onLogout} 
        mobileOpen={mobileOpen}
        handleDrawerToggle={handleDrawerToggle}
      />
      
      {/* Main Content Area */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100vh',
          width: { xs: '100%', md: `calc(100% - ${drawerWidth + 24}px)` }, // Account for floating sidebar margins
          marginLeft: { xs: 0, md: 0 }, // No margin, let flexbox handle positioning
          position: 'relative',
          transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)', // Smooth transitions
        }}
      >
        {/* Custom Title Bar */}
        <ModernTitleBar handleDrawerToggle={handleDrawerToggle} />
        
        {/* Content */}
        <Box
          sx={{
            flex: 1,
            mt: '48px', // Match sidebar top position (32px title bar + 16px margin)
            p: { xs: 2, sm: 3 }, // Responsive padding
            overflow: 'auto',
            position: 'relative', // Ensure proper stacking context
            minHeight: 'calc(100vh - 48px)', // Ensure minimum height
            '&::-webkit-scrollbar': {
              width: '10px',
              height: '10px',
            },
            '&::-webkit-scrollbar-track': {
              backgroundColor: alpha(theme.palette.primary.main, 0.05),
            },
            '&::-webkit-scrollbar-thumb': {
              backgroundColor: alpha(theme.palette.primary.main, 0.25),
              borderRadius: '10px',
              border: '2px solid transparent',
              backgroundClip: 'padding-box',
              '&:hover': {
                backgroundColor: alpha(theme.palette.primary.main, 0.4),
              },
            },
            scrollbarWidth: 'thin',
            scrollbarColor: `${alpha(theme.palette.primary.main, 0.25)} ${alpha(theme.palette.primary.main, 0.05)}`,
          }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  );
}

export default ModernLayout;
