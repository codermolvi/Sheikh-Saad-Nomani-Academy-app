import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  IconButton,
  TextField,
  MenuItem,
  Grid,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  CircularProgress,
  Alert,
  TablePagination
} from '@mui/material';
import {
  Visibility as VisibilityIcon,
  Call as CallIcon,
  CallEnd as CallEndIcon,
  CallMade as CallMadeIcon,
  CallReceived as CallReceivedIcon,
  AccessTime as AccessTimeIcon,
  FilterList as FilterListIcon,
  Refresh as RefreshIcon
} from '@mui/icons-material';
import { collection, query, where, orderBy, limit, getDocs, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';

const CallLogsHistory = ({ teacherId = null }) => {
  const [callLogs, setCallLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filterTeacher, setFilterTeacher] = useState(teacherId || 'all');
  const [filterType, setFilterType] = useState('all'); // all, incoming, outgoing, missed
  const [filterDuration, setFilterDuration] = useState('all'); // all, today, week, month
  const [teachers, setTeachers] = useState([]);
  const [selectedCall, setSelectedCall] = useState(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  // Pagination state
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // Fetch teachers list for filter
  useEffect(() => {
    const fetchTeachers = async () => {
      try {
        const teachersQuery = query(
          collection(db, 'users'),
          where('role', '==', 'teacher')
        );
        const teachersSnapshot = await getDocs(teachersQuery);
        const teachersList = teachersSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        setTeachers(teachersList);
      } catch (err) {
        console.error('Error fetching teachers:', err);
      }
    };

    fetchTeachers();
  }, []);

  // Fetch call logs with real-time updates
  useEffect(() => {
    setLoading(true);
    setError(null);

    try {
      // Build query based on filters
      let callsQuery = collection(db, 'call_logs');
      const constraints = [orderBy('startTime', 'desc')];

      // Filter by teacher
      if (filterTeacher && filterTeacher !== 'all') {
        constraints.push(where('teacherId', '==', filterTeacher));
      }

      // Filter by duration
      if (filterDuration && filterDuration !== 'all') {
        const now = new Date();
        let startDate;

        switch (filterDuration) {
          case 'today':
            startDate = new Date(now.setHours(0, 0, 0, 0));
            break;
          case 'week':
            startDate = new Date(now.setDate(now.getDate() - 7));
            break;
          case 'month':
            startDate = new Date(now.setMonth(now.getMonth() - 1));
            break;
          default:
            startDate = null;
        }

        if (startDate) {
          constraints.push(where('startTime', '>=', startDate.toISOString()));
        }
      }

      constraints.push(limit(100)); // Limit to 100 most recent calls

      callsQuery = query(callsQuery, ...constraints);

      // Set up real-time listener
      const unsubscribe = onSnapshot(
        callsQuery,
        (snapshot) => {
          const logs = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
          }));

          // Filter by call type if needed
          let filteredLogs = logs;
          if (filterType && filterType !== 'all') {
            filteredLogs = logs.filter(log => {
              switch (filterType) {
                case 'incoming':
                  return log.direction === 'incoming';
                case 'outgoing':
                  return log.direction === 'outgoing';
                case 'missed':
                  return log.status === 'missed' || log.status === 'rejected';
                default:
                  return true;
              }
            });
          }

          setCallLogs(filteredLogs);
          setLoading(false);
        },
        (err) => {
          console.error('Error fetching call logs:', err);
          setError('Failed to load call logs');
          setLoading(false);
        }
      );

      return () => unsubscribe();
    } catch (err) {
      console.error('Error setting up call logs listener:', err);
      setError('Failed to setup call logs');
      setLoading(false);
    }
  }, [filterTeacher, filterType, filterDuration]);

  const handleViewDetails = (call) => {
    setSelectedCall(call);
    setDetailsOpen(true);
  };

  const handleCloseDetails = () => {
    setDetailsOpen(false);
    setSelectedCall(null);
  };

  const formatDuration = (seconds) => {
    if (!seconds || seconds === 0) return 'N/A';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatDateTime = (timestamp) => {
    if (!timestamp) return 'N/A';
    try {
      const date = new Date(timestamp);
      return date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return 'Invalid date';
    }
  };

  const getStatusChip = (status) => {
    const statusConfig = {
      completed: { color: 'success', label: 'Completed' },
      missed: { color: 'error', label: 'Missed' },
      rejected: { color: 'warning', label: 'Rejected' },
      ongoing: { color: 'info', label: 'Ongoing' },
      failed: { color: 'error', label: 'Failed' }
    };

    const config = statusConfig[status] || { color: 'default', label: status };
    return <Chip label={config.label} color={config.color} size="small" />;
  };

  const getDirectionIcon = (direction) => {
    return direction === 'outgoing' ? (
      <CallMadeIcon color="primary" fontSize="small" />
    ) : (
      <CallReceivedIcon color="secondary" fontSize="small" />
    );
  };

  // Pagination handlers
  const handleChangePage = (event, newPage) => {
    setPage(newPage);
  };

  const handleChangeRowsPerPage = (event) => {
    setRowsPerPage(parseInt(event.target.value, 10));
    setPage(0);
  };

  // Get paginated data
  const paginatedCallLogs = callLogs.slice(
    page * rowsPerPage,
    page * rowsPerPage + rowsPerPage
  );

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ m: 2 }}>
        {error}
      </Alert>
    );
  }

  return (
    <Box>
      <Card>
        <CardContent>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
            <Typography variant="h5" component="h2" fontWeight="bold">
              Call Logs & History
            </Typography>
            <Tooltip title="Refresh">
              <IconButton onClick={() => window.location.reload()}>
                <RefreshIcon />
              </IconButton>
            </Tooltip>
          </Box>

          {/* Filters */}
          <Grid container spacing={2} mb={3}>
            <Grid item xs={12} md={4}>
              <TextField
                select
                fullWidth
                label="Teacher"
                value={filterTeacher}
                onChange={(e) => setFilterTeacher(e.target.value)}
                size="small"
              >
                <MenuItem value="all">All Teachers</MenuItem>
                {teachers.map((teacher) => (
                  <MenuItem key={teacher.id} value={teacher.id}>
                    {teacher.name || teacher.email}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>

            <Grid item xs={12} md={4}>
              <TextField
                select
                fullWidth
                label="Call Type"
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                size="small"
              >
                <MenuItem value="all">All Types</MenuItem>
                <MenuItem value="outgoing">Outgoing</MenuItem>
                <MenuItem value="incoming">Incoming</MenuItem>
                <MenuItem value="missed">Missed/Rejected</MenuItem>
              </TextField>
            </Grid>

            <Grid item xs={12} md={4}>
              <TextField
                select
                fullWidth
                label="Time Period"
                value={filterDuration}
                onChange={(e) => setFilterDuration(e.target.value)}
                size="small"
              >
                <MenuItem value="all">All Time</MenuItem>
                <MenuItem value="today">Today</MenuItem>
                <MenuItem value="week">Last 7 Days</MenuItem>
                <MenuItem value="month">Last Month</MenuItem>
              </TextField>
            </Grid>
          </Grid>

          {/* Call Logs Table */}
          <TableContainer component={Paper} variant="outlined">
            <Table>
              <TableHead>
                <TableRow sx={{ backgroundColor: 'grey.100' }}>
                  <TableCell><strong>Direction</strong></TableCell>
                  <TableCell><strong>Teacher</strong></TableCell>
                  <TableCell><strong>Student</strong></TableCell>
                  <TableCell><strong>Start Time</strong></TableCell>
                  <TableCell><strong>Duration</strong></TableCell>
                  <TableCell><strong>Status</strong></TableCell>
                  <TableCell align="center"><strong>Actions</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {callLogs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                      <Typography color="text.secondary">
                        No call logs found
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedCallLogs.map((call) => (
                    <TableRow key={call.id} hover>
                      <TableCell>
                        <Box display="flex" alignItems="center" gap={1}>
                          {getDirectionIcon(call.direction)}
                          <Typography variant="body2" textTransform="capitalize">
                            {call.direction}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>{call.teacherName || 'Unknown'}</TableCell>
                      <TableCell>{call.studentName || 'Unknown'}</TableCell>
                      <TableCell>{formatDateTime(call.startTime)}</TableCell>
                      <TableCell>
                        <Box display="flex" alignItems="center" gap={0.5}>
                          <AccessTimeIcon fontSize="small" color="action" />
                          <Typography variant="body2">
                            {formatDuration(call.duration)}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>{getStatusChip(call.status)}</TableCell>
                      <TableCell align="center">
                        <Tooltip title="View Details">
                          <IconButton
                            size="small"
                            color="primary"
                            onClick={() => handleViewDetails(call)}
                          >
                            <VisibilityIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>

          {/* Pagination */}
          {callLogs.length > 0 && (
            <TablePagination
              rowsPerPageOptions={[10, 25, 50, 100]}
              component="div"
              count={callLogs.length}
              rowsPerPage={rowsPerPage}
              page={page}
              onPageChange={handleChangePage}
              onRowsPerPageChange={handleChangeRowsPerPage}
            />
          )}

          {/* Summary Statistics */}
          <Grid container spacing={2} mt={3}>
            <Grid item xs={6} md={3}>
              <Paper sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="h4" color="primary">
                  {callLogs.length}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Total Calls
                </Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} md={3}>
              <Paper sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="h4" color="success.main">
                  {callLogs.filter(c => c.status === 'completed').length}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Completed
                </Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} md={3}>
              <Paper sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="h4" color="error.main">
                  {callLogs.filter(c => c.status === 'missed' || c.status === 'rejected').length}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Missed/Rejected
                </Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} md={3}>
              <Paper sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="h4" color="text.primary">
                  {formatDuration(
                    callLogs.reduce((sum, call) => sum + (call.duration || 0), 0)
                  )}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Total Duration
                </Typography>
              </Paper>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Call Details Dialog */}
      <Dialog open={detailsOpen} onClose={handleCloseDetails} maxWidth="md" fullWidth>
        <DialogTitle>Call Details</DialogTitle>
        <DialogContent dividers>
          {selectedCall && (
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <Typography variant="subtitle2" color="text.secondary">Call ID</Typography>
                <Typography variant="body1">{selectedCall.id}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="subtitle2" color="text.secondary">Direction</Typography>
                <Box display="flex" alignItems="center" gap={1}>
                  {getDirectionIcon(selectedCall.direction)}
                  <Typography variant="body1" textTransform="capitalize">
                    {selectedCall.direction}
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="subtitle2" color="text.secondary">Teacher</Typography>
                <Typography variant="body1">{selectedCall.teacherName || 'Unknown'}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {selectedCall.teacherEmail || selectedCall.teacherId}
                </Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="subtitle2" color="text.secondary">Student</Typography>
                <Typography variant="body1">{selectedCall.studentName || 'Unknown'}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {selectedCall.studentEmail || selectedCall.studentId}
                </Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="subtitle2" color="text.secondary">Start Time</Typography>
                <Typography variant="body1">{formatDateTime(selectedCall.startTime)}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="subtitle2" color="text.secondary">End Time</Typography>
                <Typography variant="body1">
                  {selectedCall.endTime ? formatDateTime(selectedCall.endTime) : 'N/A'}
                </Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="subtitle2" color="text.secondary">Duration</Typography>
                <Typography variant="body1">{formatDuration(selectedCall.duration)}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="subtitle2" color="text.secondary">Status</Typography>
                {getStatusChip(selectedCall.status)}
              </Grid>
              {selectedCall.endReason && (
                <Grid item xs={12}>
                  <Typography variant="subtitle2" color="text.secondary">End Reason</Typography>
                  <Typography variant="body1">{selectedCall.endReason}</Typography>
                </Grid>
              )}
              {selectedCall.quality && (
                <Grid item xs={12}>
                  <Typography variant="subtitle2" color="text.secondary">Call Quality</Typography>
                  <Typography variant="body1">{selectedCall.quality}</Typography>
                </Grid>
              )}
            </Grid>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDetails} color="primary">
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CallLogsHistory;
