import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  Button,
  TextField,
  Alert,
  Chip,
  List,
  ListItem,
  ListItemText,
  Divider,
  IconButton,
  Collapse,
} from '@mui/material';
import {
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  Send as SendIcon,
  Clear as ClearIcon,
} from '@mui/icons-material';

function AdminSocketDebugger({ socketManager }) {
  const [expanded, setExpanded] = useState(false);
  const [logs, setLogs] = useState([]);
  const [customEvent, setCustomEvent] = useState('');
  const [customData, setCustomData] = useState('{}');

  useEffect(() => {
    if (!socketManager?.socket) return;

    let isIntercepting = false;
    
    // Prevent duplicate interception
    if (socketManager.socket._debugIntercepted) {
      return;
    }
    socketManager.socket._debugIntercepted = true;

    // Intercept socket events for debugging
    const originalEmit = socketManager.socket.emit;

    socketManager.socket.emit = function(event, data) {
      if (!isIntercepting) {
        isIntercepting = true;
        addLog(`📤 EMIT: ${event}`, data, 'outgoing');
        isIntercepting = false;
      }
      return originalEmit.call(this, event, data);
    };

    // Listen to all incoming events
    const eventHandlers = new Map();
    
    const interceptIncoming = (event) => {
      const handler = (data) => {
        if (!isIntercepting) {
          isIntercepting = true;
          addLog(`📥 RECEIVE: ${event}`, data, 'incoming');
          isIntercepting = false;
        }
      };
      eventHandlers.set(event, handler);
      socketManager.socket.on(event, handler);
    };

    // Common admin events to monitor
    const adminEvents = [
      'admin-join-approved',
      'admin-join-denied', 
      'admin-call-started',
      'admin-call-ended',
      'admin-call-pending',
      'active-video-calls',
      'connection',
      'disconnect',
      'connect_error',
      'admin-webrtc-offer',
      'admin-webrtc-answer',
      'admin-ice-candidate'
    ];

    adminEvents.forEach(interceptIncoming);

    return () => {
      // Cleanup interceptors
      if (socketManager.socket) {
        socketManager.socket._debugIntercepted = false;
        socketManager.socket.emit = originalEmit;
      }
      
      eventHandlers.forEach((handler, event) => {
        socketManager.socket?.off(event, handler);
      });
    };
  }, [socketManager]);

  const addLog = (type, data, direction) => {
    const logEntry = {
      id: `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`, // Unique ID
      timestamp: new Date().toLocaleTimeString(),
      type,
      data: JSON.stringify(data, null, 2),
      direction
    };
    
    setLogs(prev => [logEntry, ...prev.slice(0, 49)]); // Keep last 50 logs
  };

  const sendCustomEvent = () => {
    if (!socketManager?.socket || !customEvent.trim()) return;
    
    try {
      const data = JSON.parse(customData);
      socketManager.socket.emit(customEvent, data);
      setCustomEvent('');
      setCustomData('{}');
    } catch (error) {
      alert('Invalid JSON data: ' + error.message);
    }
  };

  const testAdminEvents = () => {
    if (!socketManager?.connected) return;
    
    // Test various admin events
    const testEvents = [
      { event: 'admin-get-active-calls', data: {} },
      { event: 'admin-ping', data: { timestamp: Date.now() } },
      { event: 'admin-status-check', data: { requestId: `test_${Date.now()}` } }
    ];
    
    testEvents.forEach(({ event, data }) => {
      socketManager.socket.emit(event, data);
    });
  };

  const clearLogs = () => setLogs([]);

  if (!socketManager) {
    return (
      <Alert severity="error" sx={{ mt: 2 }}>
        No Socket Manager available for debugging
      </Alert>
    );
  }

  return (
    <Box sx={{ mt: 2 }}>
      <Paper sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="h6">
            Socket Debugger
          </Typography>
          <IconButton onClick={() => setExpanded(!expanded)}>
            {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          </IconButton>
        </Box>

        <Collapse in={expanded}>
          <Box sx={{ mt: 2 }}>
            {/* Connection Status */}
            <Box sx={{ mb: 2 }}>
              <Typography variant="subtitle2" gutterBottom>
                Connection Status:
              </Typography>
              <Chip 
                label={socketManager.connected ? 'Connected' : 'Disconnected'} 
                color={socketManager.connected ? 'success' : 'error'}
                sx={{ mr: 1 }}
              />
              <Chip 
                label={`Socket ID: ${socketManager.socket?.id || 'N/A'}`} 
                variant="outlined"
                size="small"
              />
            </Box>

            {/* Test Controls */}
            <Box sx={{ mb: 2 }}>
              <Typography variant="subtitle2" gutterBottom>
                Test Controls:
              </Typography>
              <Button 
                size="small" 
                onClick={testAdminEvents}
                disabled={!socketManager.connected}
                sx={{ mr: 1 }}
              >
                Test Admin Events
              </Button>
              <Button 
                size="small" 
                onClick={() => socketManager.requestActiveCalls()}
                disabled={!socketManager.connected}
                sx={{ mr: 1 }}
              >
                Request Active Calls
              </Button>
              <Button 
                size="small" 
                onClick={clearLogs}
                startIcon={<ClearIcon />}
              >
                Clear Logs
              </Button>
            </Box>

            {/* Custom Event Sender */}
            <Box sx={{ mb: 2, p: 2, backgroundColor: 'grey.50', borderRadius: 1 }}>
              <Typography variant="subtitle2" gutterBottom>
                Send Custom Event:
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
                <TextField
                  size="small"
                  placeholder="Event name"
                  value={customEvent}
                  onChange={(e) => setCustomEvent(e.target.value)}
                  sx={{ flexGrow: 1 }}
                />
                <Button
                  size="small"
                  onClick={sendCustomEvent}
                  disabled={!socketManager.connected || !customEvent.trim()}
                  startIcon={<SendIcon />}
                >
                  Send
                </Button>
              </Box>
              <TextField
                size="small"
                placeholder="Event data (JSON)"
                value={customData}
                onChange={(e) => setCustomData(e.target.value)}
                multiline
                rows={2}
                fullWidth
              />
            </Box>

            {/* Event Logs */}
            <Typography variant="subtitle2" gutterBottom>
              Event Logs ({logs.length}/50):
            </Typography>
            <Box sx={{ maxHeight: 300, overflow: 'auto', border: 1, borderColor: 'grey.300' }}>
              {logs.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
                  No events logged yet. Socket events will appear here.
                </Typography>
              ) : (
                <List dense>
                  {logs.map((log, index) => (
                    <React.Fragment key={log.id}>
                      <ListItem sx={{ 
                        backgroundColor: log.direction === 'outgoing' 
                          ? 'rgba(25, 118, 210, 0.08)' 
                          : 'rgba(76, 175, 80, 0.08)' 
                      }}>
                        <ListItemText
                          primary={
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                [{log.timestamp}] {log.type}
                              </Typography>
                              <Chip 
                                label={log.direction} 
                                size="small" 
                                color={log.direction === 'outgoing' ? 'primary' : 'success'}
                              />
                            </Box>
                          }
                          secondary={
                            <Typography 
                              variant="caption" 
                              component="pre" 
                              sx={{ 
                                fontFamily: 'monospace',
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-word'
                              }}
                            >
                              {log.data}
                            </Typography>
                          }
                        />
                      </ListItem>
                      {index < logs.length - 1 && <Divider />}
                    </React.Fragment>
                  ))}
                </List>
              )}
            </Box>
          </Box>
        </Collapse>
      </Paper>
    </Box>
  );
}

export default AdminSocketDebugger;