import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  Grid,
  Card,
  CardContent,
  CardActions,
  Button,
  Chip,
  Avatar,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Divider,
  TextField,
  InputAdornment,
  useTheme,
  alpha,
} from '@mui/material';
import {
  VideoCall as VideoIcon,
  AccessTime as TimeIcon,
  Person as PersonIcon,
  School as SchoolIcon,
  Visibility as ObserverIcon,
  AdminPanelSettings as InterventionIcon,
  CallEnd as TerminateIcon,
  Search as SearchIcon,
  Refresh as RefreshIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';
import AdminVideoCallWindow from './AdminVideoCallWindow';

function VideoCallMonitoringDashboard({ socketManager, turnConfig }) {
  const theme = useTheme();
  const [activeCalls, setActiveCalls] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [interventionDialog, setInterventionDialog] = useState(false);
  const [selectedCall, setSelectedCall] = useState(null);
  const [joinMode, setJoinMode] = useState('observer');
  const [activeCall, setActiveCall] = useState(null);
  const [lastRefresh, setLastRefresh] = useState(new Date());
  const [connectionStatus, setConnectionStatus] = useState('checking');

  useEffect(() => {
    if (!socketManager) {
      setConnectionStatus('no-socket');
      return;
    }
    
    if (!socketManager.connected) {
      setConnectionStatus('disconnected');
      return;
    }
    
    setConnectionStatus('connected');

    // Listen for real-time call updates
    const handleCallStarted = (callData) => {
      console.log('📺 Admin: New call started', callData);
      setActiveCalls(prev => {
        // Remove if exists, then add updated
        const filtered = prev.filter(call => call.id !== callData.id);
        return [...filtered, callData];
      });
      setLastRefresh(new Date());
    };

    const handleCallEnded = (endData) => {
      console.log('📺 Admin: Call ended', endData);
      console.log('📺 Admin: Current active calls:', activeCalls.map(c => ({
        id: c.id,
        callId: c.callId,
        teacher: c.teacher?.name,
        student: c.student?.name,
        parent: c.parent?.name
      })));
      console.log('📺 Admin: endData.callId:', endData.callId, '(type:', typeof endData.callId + ')');

      setActiveCalls(prev => {
        console.log('📺 Admin: Filtering calls, before:', prev.length);
        const filtered = prev.filter(call => {
          // Check both call.id and call.callId fields
          const matchesId = call.id === endData.callId;
          const matchesCallId = call.callId === endData.callId;
          const shouldRemove = matchesId || matchesCallId;

          console.log(`📺 Admin: Comparing call:`, {
            'call.id': call.id,
            'call.callId': call.callId,
            'endData.callId': endData.callId,
            'matchesId': matchesId,
            'matchesCallId': matchesCallId,
            'shouldRemove': shouldRemove
          });

          return !shouldRemove; // Keep if NOT matching
        });
        console.log('📺 Admin: After filter:', filtered.length);
        return filtered;
      });
      setLastRefresh(new Date());
    };

    const handleCallPending = (callData) => {
      console.log('📺 Admin: Call pending', callData);
      setActiveCalls(prev => {
        const filtered = prev.filter(call => call.id !== callData.id);
        return [...filtered, callData];
      });
    };

    const handleActiveCallsList = (calls) => {
      console.log('📺 Admin: Received active calls list', calls);
      setActiveCalls(calls || []);
      setLastRefresh(new Date());
    };

    const handlePatternAlert = (alertData) => {
      console.log('🚨 Admin: Pattern alert received', alertData);
      
      // If alert is from an active call, highlight the call
      if (alertData.activeCall) {
        setActiveCalls(prev => prev.map(call => 
          call.id === alertData.activeCall.callId 
            ? { ...call, hasAlert: true, lastAlert: alertData }
            : call
        ));
        
        // Show browser notification for high severity
        if (alertData.severity === 'high' && 'Notification' in window && Notification.permission === 'granted') {
          new Notification('🚨 High Priority Alert in Active Call', {
            body: `${alertData.activeCall.teacher} → ${alertData.activeCall.student}: ${alertData.reason}`,
            tag: 'video-call-alert',
            requireInteraction: true
          });
        }
      }
    };

    // Handle admin call join approval
    const handleCallJoinApproved = (joinData) => {
      console.log('✅ Admin: Call join approved', joinData);

      // Transform the join data to match expected structure
      const callData = {
        callId: joinData.callId,
        id: joinData.callId,
        mode: joinData.mode,
        teacher: joinData.participants?.teacher,
        student: joinData.participants?.student,
        parent: joinData.participants?.parent,
        approved: joinData.approved,
        timestamp: joinData.timestamp
      };

      setActiveCall(callData);
      setInterventionDialog(false);
    };

    const handleCallJoinDenied = (denyData) => {
      console.log('❌ Admin: Call join denied', denyData);
      alert(`Join request denied: ${denyData.reason || 'Unknown reason'}`);
      setInterventionDialog(false);
    };

    // Debug: Log socket manager status
    console.log('📡 Admin: Setting up socket listeners', {
      hasSocketManager: !!socketManager,
      connected: socketManager?.connected,
      socketId: socketManager?.socket?.id
    });

    // Register event listeners using socketManager
    socketManager.on('admin-call-started', handleCallStarted);
    socketManager.on('admin-call-ended', handleCallEnded);
    socketManager.on('admin-call-pending', handleCallPending);
    socketManager.on('active-video-calls', handleActiveCallsList);
    socketManager.on('ai-alert', handlePatternAlert);
    socketManager.on('admin-join-approved', handleCallJoinApproved);
    socketManager.on('admin-join-denied', handleCallJoinDenied);

    // Request current active calls on mount
    socketManager.requestActiveCalls();

    return () => {
      socketManager.off('admin-call-started', handleCallStarted);
      socketManager.off('admin-call-ended', handleCallEnded);
      socketManager.off('admin-call-pending', handleCallPending);
      socketManager.off('active-video-calls', handleActiveCallsList);
      socketManager.off('ai-alert', handlePatternAlert);
      socketManager.off('admin-join-approved', handleCallJoinApproved);
      socketManager.off('admin-join-denied', handleCallJoinDenied);
    };
  }, [socketManager]);

  const formatDuration = (startTime) => {
    const now = new Date();
    const start = new Date(startTime);
    const diffMs = now - start;
    const diffMins = Math.floor(diffMs / 60000);
    const diffSecs = Math.floor((diffMs % 60000) / 1000);
    
    if (diffMins > 0) {
      return `${diffMins}m ${diffSecs}s`;
    }
    return `${diffSecs}s`;
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'connected': return theme.palette.success.main;
      case 'pending': return theme.palette.warning.main;
      default: return theme.palette.grey[500];
    }
  };

  const handleJoinCall = (call, mode) => {
    setSelectedCall(call);
    setJoinMode(mode);
    setInterventionDialog(true);
  };

  const confirmJoinCall = () => {
    if (!selectedCall || !socketManager?.connected) return;

    console.log(`👩‍💼 Sending join request for call ${selectedCall.id} in ${joinMode} mode`);
    console.log('📡 Socket Manager Status:', {
      connected: socketManager.connected,
      hasSocket: !!socketManager.socket,
      socketId: socketManager.socket?.id
    });

    // Use the socketManager method to join the call
    socketManager.joinCall(selectedCall.id, joinMode);

    console.log(`👩‍💼 Join request sent for call ${selectedCall.id}`);
  };

  const handleTerminateCall = (call) => {
    if (!socketManager?.connected) return;

    const defaultReason = 'Administrative intervention';

    // Use the socketManager method to terminate the call
    socketManager.terminateCall(call.id, defaultReason);

    console.log(`🚨 Terminating call ${call.id} - Reason: ${defaultReason}`);
  };

  const filteredCalls = activeCalls.filter(call => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      call.teacher?.name?.toLowerCase().includes(term) ||
      call.student?.name?.toLowerCase().includes(term) ||
      call.parent?.name?.toLowerCase().includes(term) ||
      call.id?.toLowerCase().includes(term)
    );
  });

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
            Real-Time Monitoring
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Monitor live video calls between teachers and students/parents
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <TextField
            size="small"
            placeholder="Search calls..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            }}
            sx={{ width: 250 }}
          />
          <Chip
            label={`${activeCalls.length} Active Call${activeCalls.length !== 1 ? 's' : ''}`}
            color="primary"
            icon={<VideoIcon />}
          />
        </Box>
      </Box>

      {/* Active Calls Grid */}
      {filteredCalls.length === 0 ? (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="h6" color="text.secondary" gutterBottom>
            No Active Video Calls
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Active calls will appear here in real-time when teachers connect with students or parents
          </Typography>
        </Paper>
      ) : (
        <Grid container spacing={2}>
          {filteredCalls.map((call, index) => (
            <Grid item xs={12} md={6} lg={4} key={call.id || `call-${index}`}>
              <Card 
                sx={{ 
                  border: call.hasAlert 
                    ? `2px solid ${theme.palette.error.main}` 
                    : `2px solid ${alpha(getStatusColor(call.status), 0.3)}`,
                  backgroundColor: call.hasAlert
                    ? alpha(theme.palette.error.main, 0.1)
                    : alpha(getStatusColor(call.status), 0.05),
                  animation: call.hasAlert ? 'pulse 2s infinite' : 'none',
                  '@keyframes pulse': {
                    '0%': { boxShadow: `0 0 0 0 ${alpha(theme.palette.error.main, 0.4)}` },
                    '70%': { boxShadow: `0 0 0 10px ${alpha(theme.palette.error.main, 0)}` },
                    '100%': { boxShadow: `0 0 0 0 ${alpha(theme.palette.error.main, 0)}` },
                  }
                }}
              >
                <CardContent>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                    <Typography variant="h6" sx={{ fontSize: '1rem' }}>
                      Call #{call.id?.slice(-6) || 'Unknown'}
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 0.5 }}>
                      {call.hasAlert && (
                        <Chip
                          label="ALERT"
                          size="small"
                          color="error"
                          icon={<WarningIcon />}
                          sx={{ fontWeight: 600, animation: 'blink 1s infinite' }}
                        />
                      )}
                      <Chip
                        label={call.status}
                        size="small"
                        sx={{ 
                          backgroundColor: alpha(getStatusColor(call.status), 0.1),
                          color: getStatusColor(call.status),
                          fontWeight: 600
                        }}
                      />
                    </Box>
                  </Box>

                  {/* Participants */}
                  <List dense sx={{ mb: 1 }}>
                    <ListItem sx={{ px: 0 }}>
                      <ListItemIcon sx={{ minWidth: 32 }}>
                        <Avatar sx={{ width: 24, height: 24, bgcolor: theme.palette.primary.main }}>
                          <SchoolIcon sx={{ fontSize: 14 }} />
                        </Avatar>
                      </ListItemIcon>
                      <ListItemText
                        primary={call.teacher?.name || 'Unknown Teacher'}
                        secondary="Teacher"
                        primaryTypographyProps={{ variant: 'body2' }}
                        secondaryTypographyProps={{ variant: 'caption' }}
                      />
                    </ListItem>
                    <ListItem sx={{ px: 0 }}>
                      <ListItemIcon sx={{ minWidth: 32 }}>
                        <Avatar sx={{ width: 24, height: 24, bgcolor: theme.palette.secondary.main }}>
                          <PersonIcon sx={{ fontSize: 14 }} />
                        </Avatar>
                      </ListItemIcon>
                      <ListItemText
                        primary={call.student?.name || call.parent?.name || 'Unknown'}
                        secondary={call.student ? 'Student' : call.parent ? 'Parent' : 'Recipient'}
                        primaryTypographyProps={{ variant: 'body2' }}
                        secondaryTypographyProps={{ variant: 'caption' }}
                      />
                    </ListItem>
                  </List>

                  {/* Duration */}
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                    <TimeIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                    <Typography variant="body2" color="text.secondary">
                      Duration: {call.startTime ? formatDuration(call.startTime) : 'Unknown'}
                    </Typography>
                  </Box>

                  {/* Admin participants if any */}
                  {call.adminParticipants && call.adminParticipants.length > 0 && (
                    <Box sx={{ mb: 2 }}>
                      <Typography variant="caption" color="text.secondary">
                        Admin Monitoring:
                      </Typography>
                      {call.adminParticipants.map((admin, idx) => (
                        <Chip
                          key={idx}
                          label={`${admin.name} (${admin.mode})`}
                          size="small"
                          variant="outlined"
                          sx={{ ml: 0.5, mt: 0.5 }}
                        />
                      ))}
                    </Box>
                  )}
                </CardContent>

                <CardActions sx={{ justifyContent: 'space-between', px: 2, pb: 2 }}>
                  <Box>
                    <Button
                      size="small"
                      startIcon={<ObserverIcon />}
                      onClick={() => handleJoinCall(call, 'observer')}
                      disabled={call.status !== 'connected'}
                    >
                      Observe
                    </Button>
                  </Box>

                  <IconButton
                    size="small"
                    color="error"
                    onClick={() => handleTerminateCall(call)}
                    disabled={call.status !== 'connected'}
                  >
                    <TerminateIcon />
                  </IconButton>
                </CardActions>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      {/* Active Admin Call Window */}
      {activeCall && (
        <AdminVideoCallWindow
          callData={activeCall}
          mode={joinMode}
          socketManager={socketManager}
          turnConfig={turnConfig}
          onCallEnd={() => setActiveCall(null)}
        />
      )}

      {/* Join Call Confirmation Dialog */}
      <Dialog open={interventionDialog} onClose={() => setInterventionDialog(false)}>
        <DialogTitle>
          Join Video Call
        </DialogTitle>
        <DialogContent>
          {selectedCall && (
            <Box>
              <Alert 
                severity={joinMode === 'observer' ? 'info' : 'warning'} 
                sx={{ mb: 2 }}
              >
                {joinMode === 'observer' 
                  ? 'You will join as a silent observer. Participants will not see you.'
                  : 'You will join visibly and can take control of the meeting.'
                }
              </Alert>
              
              <Typography variant="body1" gutterBottom>
                <strong>Call:</strong> {selectedCall.teacher?.name || 'Unknown'} → {selectedCall.student?.name || selectedCall.parent?.name || 'Unknown'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                <strong>Duration:</strong> {selectedCall.startTime ? formatDuration(selectedCall.startTime) : 'Unknown'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                <strong>Mode:</strong> {joinMode === 'observer' ? 'Silent Observer' : 'Active Intervention'}
              </Typography>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setInterventionDialog(false)}>
            Cancel
          </Button>
          <Button 
            variant="contained" 
            onClick={confirmJoinCall}
            color={joinMode === 'observer' ? 'primary' : 'warning'}
          >
            Join Call
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default VideoCallMonitoringDashboard;