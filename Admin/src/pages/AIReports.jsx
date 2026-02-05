import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Alert,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Grid,
  Card,
  CardContent,
  LinearProgress,
  TextField,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  IconButton,
  Tooltip,
  Checkbox,
} from '@mui/material';
import { API_BASE_URL } from '../config/environment';
import {
  Warning as WarningIcon,
  CheckCircle as CheckIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
  Search as SearchIcon,
  FilterList as FilterIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';

function AIReports({ apiClient }) {
  const [reports, setReports] = useState([]);
  const [filteredReports, setFilteredReports] = useState([]);
  const [stats, setStats] = useState({
    totalAnalyzed: 0,
    flaggedItems: 0,
    resolvedItems: 0,
    pendingReview: 0
  });
  const [selectedReport, setSelectedReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [selectedReportIds, setSelectedReportIds] = useState(new Set());

  useEffect(() => {
    loadReports();
    loadStats();
  }, []);

  useEffect(() => {
    filterReports();
  }, [reports, searchTerm, statusFilter, riskFilter, typeFilter]);

  const loadReports = async () => {
    try {
      setLoading(true);
      
      // Try to fetch real flagged messages from backend
      const token = localStorage.getItem('auth_token');
      if (token) {
        try {
          const response = await fetch(`${API_BASE_URL}/messages/flagged`, {
            headers: {
              'Authorization': `Bearer ${token}`
            }
          });
          
          if (response.ok) {
            const data = await response.json();
            if (data.success && data.messages) {
              // Convert backend data to AI reports format
              const aiReports = data.messages.map(msg => ({
                id: msg.id || `report-${Date.now()}-${Math.random()}`,
                type: 'message',
                timestamp: new Date(msg.timestamp),
                participants: [msg.senderName || msg.senderId, msg.receiverName || msg.receiverId],
                content: msg.content,
                flagReason: msg.aiReason || 'Content flagged by AI',
                confidence: msg.aiConfidence || 0.85,
                status: msg.reviewed ? 'resolved' : 'pending',
                priority: msg.aiPriority || 'medium'
              }));
              
              setReports(aiReports);
              console.log(`✅ Loaded ${aiReports.length} AI reports`);
              setLoading(false);
              return;
            }
          }
        } catch (error) {
          console.warn('Failed to fetch real AI reports:', error);
        }
      }
      
      // Fallback to enhanced mock data
      setReports([
        {
          id: '1',
          type: 'message',
          timestamp: new Date(Date.now() - 3600000),
          participants: ['Teacher Johnson', 'Student Sarah'],
          content: 'My phone number is 555-1234, call me after class',
          flagReason: 'Personal information detected (Phone number)',
          personalInfoTypes: ['phone_number'],
          confidence: 0.95,
          status: 'pending',
          priority: 'high',
          aiAnalysis: {
            detectedBehaviors: ['Phone number sharing: XXX-XXXX'],
            riskLevel: 'high',
            recommendation: 'Review and warn participants about sharing personal information'
          }
        },
        {
          id: '2',
          type: 'call',
          timestamp: new Date(Date.now() - 7200000),
          participants: ['Mike Teacher', 'Alex Student'],
          content: 'Call transcript: "...you can email me at mike.personal@gmail.com..."',
          flagReason: 'Personal email address shared',
          personalInfoTypes: ['email'],
          confidence: 0.87,
          status: 'resolved',
          priority: 'medium',
          aiAnalysis: {
            detectedBehaviors: ['Email sharing: personal domain'],
            riskLevel: 'medium',
            recommendation: 'Remind teachers to use official school communication channels'
          }
        },
        {
          id: '3',
          type: 'message',
          timestamp: new Date(Date.now() - 10800000),
          participants: ['Emma Teacher', 'Lisa Student'],
          content: 'Find me on Instagram @emmateacher123',
          flagReason: 'Social media contact sharing',
          personalInfoTypes: ['social_media'],
          confidence: 0.92,
          status: 'pending',
          priority: 'high',
          aiAnalysis: {
            detectedBehaviors: ['Social media handle: Instagram'],
            riskLevel: 'high',
            recommendation: 'Immediate intervention required - social media contact sharing'
          }
        }
      ]);
      setLoading(false);
    } catch (error) {
      console.error('Failed to load AI reports:', error);
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      setStats({
        totalAnalyzed: 1247,
        flaggedItems: 23,
        resolvedItems: 18,
        pendingReview: 5
      });
    } catch (error) {
      console.error('Failed to load stats:', error);
    }
  };

  const filterReports = () => {
    let filtered = [...reports];

    // Search filter
    if (searchTerm) {
      filtered = filtered.filter(report =>
        report.content.toLowerCase().includes(searchTerm.toLowerCase()) ||
        report.flagReason.toLowerCase().includes(searchTerm.toLowerCase()) ||
        report.participants.some(p => p.toLowerCase().includes(searchTerm.toLowerCase()))
      );
    }

    // Status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter(report => report.status === statusFilter);
    }

    // Risk level filter
    if (riskFilter !== 'all') {
      filtered = filtered.filter(report => report.aiAnalysis.riskLevel === riskFilter);
    }

    // Type filter
    if (typeFilter !== 'all') {
      filtered = filtered.filter(report => report.type === typeFilter);
    }

    setFilteredReports(filtered);
  };

  const handleReportClick = (report) => {
    setSelectedReport(report);
  };

  const handleResolveReport = async (reportId) => {
    try {
      // Update report status to resolved
      setReports(prev => prev.map(report => 
        report.id === reportId 
          ? { ...report, status: 'resolved' }
          : report
      ));
      setSelectedReport(null);
      loadStats(); // Refresh stats
    } catch (error) {
      console.error('Failed to resolve report:', error);
    }
  };

  const handleSelectAll = (checked) => {
    if (checked) {
      const pendingIds = filteredReports
        .filter(report => report.status === 'pending')
        .map(report => report.id);
      setSelectedReportIds(new Set(pendingIds));
    } else {
      setSelectedReportIds(new Set());
    }
  };

  const handleSelectReport = (reportId, checked) => {
    const newSelected = new Set(selectedReportIds);
    if (checked) {
      newSelected.add(reportId);
    } else {
      newSelected.delete(reportId);
    }
    setSelectedReportIds(newSelected);
  };

  const handleBatchResolve = async () => {
    try {
      const idsToResolve = Array.from(selectedReportIds);
      setReports(prev => prev.map(report => 
        idsToResolve.includes(report.id) 
          ? { ...report, status: 'resolved' }
          : report
      ));
      setSelectedReportIds(new Set());
      loadStats(); // Refresh stats
    } catch (error) {
      console.error('Failed to resolve selected reports:', error);
    }
  };

  const getRiskColor = (riskLevel) => {
    switch (riskLevel) {
      case 'high': return 'error';
      case 'medium': return 'warning';
      case 'low': return 'info';
      default: return 'default';
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending': return 'warning';
      case 'resolved': return 'success';
      case 'dismissed': return 'default';
      default: return 'default';
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" height="50vh">
        <Typography>Loading AI reports...</Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" sx={{ mb: 3 }}>
        <Typography variant="h4">
          AI Safety Reports
        </Typography>
        <Box display="flex" gap={1}>
          <Tooltip title="Refresh Reports">
            <IconButton onClick={loadReports} disabled={loading}>
              <RefreshIcon />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Search and Filters */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={4}>
            <TextField
              fullWidth
              placeholder="Search reports..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
            />
          </Grid>
          <Grid item xs={12} md={2}>
            <FormControl fullWidth>
              <InputLabel>Status</InputLabel>
              <Select
                value={statusFilter}
                label="Status"
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <MenuItem value="all">All Status</MenuItem>
                <MenuItem value="pending">Pending</MenuItem>
                <MenuItem value="resolved">Resolved</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={2}>
            <FormControl fullWidth>
              <InputLabel>Risk Level</InputLabel>
              <Select
                value={riskFilter}
                label="Risk Level"
                onChange={(e) => setRiskFilter(e.target.value)}
              >
                <MenuItem value="all">All Risks</MenuItem>
                <MenuItem value="high">High</MenuItem>
                <MenuItem value="medium">Medium</MenuItem>
                <MenuItem value="low">Low</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={2}>
            <FormControl fullWidth>
              <InputLabel>Type</InputLabel>
              <Select
                value={typeFilter}
                label="Type"
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <MenuItem value="all">All Types</MenuItem>
                <MenuItem value="message">Messages</MenuItem>
                <MenuItem value="call">Calls</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={2}>
            <Typography variant="body2" color="text.secondary">
              Showing {filteredReports.length} of {reports.length} reports
            </Typography>
          </Grid>
        </Grid>
      </Paper>

      {/* Batch Actions */}
      {selectedReportIds.size > 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          <Box display="flex" justifyContent="space-between" alignItems="center">
            <Typography>
              {selectedReportIds.size} report(s) selected
            </Typography>
            <Button
              variant="contained"
              color="success"
              onClick={handleBatchResolve}
            >
              Resolve Selected
            </Button>
          </Box>
        </Alert>
      )}

      {/* Statistics Cards */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" gap={2}>
                <InfoIcon color="primary" />
                <Box>
                  <Typography variant="h4">{stats.totalAnalyzed}</Typography>
                  <Typography color="text.secondary">Total Analyzed</Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" gap={2}>
                <WarningIcon color="warning" />
                <Box>
                  <Typography variant="h4">{stats.flaggedItems}</Typography>
                  <Typography color="text.secondary">Flagged Items</Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" gap={2}>
                <CheckIcon color="success" />
                <Box>
                  <Typography variant="h4">{stats.resolvedItems}</Typography>
                  <Typography color="text.secondary">Resolved</Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" gap={2}>
                <ErrorIcon color="error" />
                <Box>
                  <Typography variant="h4">{stats.pendingReview}</Typography>
                  <Typography color="text.secondary">Pending Review</Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Pending Reports Alert */}
      {stats.pendingReview > 0 && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          <Typography>
            You have {stats.pendingReview} reports pending review that require immediate attention.
          </Typography>
        </Alert>
      )}

      {/* Reports Table */}
      <TableContainer component={Paper}>
        {filteredReports.length === 0 ? (
          <Box sx={{ p: 4, textAlign: 'center' }}>
            <Typography variant="h6" color="text.secondary" gutterBottom>
              No reports found
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {reports.length === 0 
                ? 'No AI reports are currently available.' 
                : 'Try adjusting your search criteria or filters.'}
            </Typography>
          </Box>
        ) : (
          <Table>
            <TableHead>
            <TableRow>
              <TableCell padding="checkbox">
                <Checkbox
                  indeterminate={selectedReportIds.size > 0 && selectedReportIds.size < filteredReports.filter(r => r.status === 'pending').length}
                  checked={filteredReports.filter(r => r.status === 'pending').length > 0 && selectedReportIds.size === filteredReports.filter(r => r.status === 'pending').length}
                  onChange={(e) => handleSelectAll(e.target.checked)}
                  disabled={filteredReports.filter(r => r.status === 'pending').length === 0}
                />
              </TableCell>
              <TableCell>Timestamp</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Participants</TableCell>
              <TableCell>Flag Reason</TableCell>
              <TableCell>Risk Level</TableCell>
              <TableCell>Confidence</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredReports.map((report) => (
              <TableRow 
                key={report.id}
                sx={{ 
                  backgroundColor: report.status === 'pending' ? 'warning.light' : 'inherit',
                  cursor: 'pointer'
                }}
                hover
                onClick={(e) => {
                  if (e.target.type !== 'checkbox') {
                    handleReportClick(report);
                  }
                }}
              >
                <TableCell padding="checkbox">
                  <Checkbox
                    checked={selectedReportIds.has(report.id)}
                    onChange={(e) => handleSelectReport(report.id, e.target.checked)}
                    disabled={report.status !== 'pending'}
                    onClick={(e) => e.stopPropagation()}
                  />
                </TableCell>
                <TableCell>
                  {new Date(report.timestamp).toLocaleString()}
                </TableCell>
                <TableCell>
                  <Chip 
                    label={report.type.toUpperCase()} 
                    size="small"
                    color={report.type === 'call' ? 'primary' : 'info'}
                  />
                </TableCell>
                <TableCell>
                  {report.participants.join(' ↔ ')}
                </TableCell>
                <TableCell>{report.flagReason}</TableCell>
                <TableCell>
                  <Chip 
                    label={report.aiAnalysis.riskLevel.toUpperCase()} 
                    color={getRiskColor(report.aiAnalysis.riskLevel)}
                    size="small"
                  />
                </TableCell>
                <TableCell>
                  <Box sx={{ width: '100%' }}>
                    <LinearProgress 
                      variant="determinate" 
                      value={report.confidence * 100}
                      color={report.confidence > 0.8 ? 'error' : 'warning'}
                    />
                    <Typography variant="caption">
                      {Math.round(report.confidence * 100)}%
                    </Typography>
                  </Box>
                </TableCell>
                <TableCell>
                  <Chip 
                    label={report.status.toUpperCase()} 
                    color={getStatusColor(report.status)}
                    size="small"
                  />
                </TableCell>
                <TableCell>
                  {report.status === 'pending' && (
                    <Button
                      size="small"
                      variant="contained"
                      color="success"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleResolveReport(report.id);
                      }}
                    >
                      Resolve
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        )}
      </TableContainer>

      {/* Report Details Dialog */}
      <Dialog 
        open={!!selectedReport} 
        onClose={() => setSelectedReport(null)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          AI Report Details - {selectedReport?.type.toUpperCase()}
        </DialogTitle>
        <DialogContent>
          {selectedReport && (
            <Box sx={{ pt: 2 }}>
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Typography variant="h6" gutterBottom>
                    Basic Information
                  </Typography>
                  <Typography><strong>Timestamp:</strong> {new Date(selectedReport.timestamp).toLocaleString()}</Typography>
                  <Typography><strong>Participants:</strong> {selectedReport.participants.join(' ↔ ')}</Typography>
                  <Typography><strong>Flag Reason:</strong> {selectedReport.flagReason}</Typography>
                  <Typography><strong>Personal Info Types:</strong> {selectedReport.personalInfoTypes.join(', ')}</Typography>
                </Grid>
                <Grid item xs={12} md={6}>
                  <Typography variant="h6" gutterBottom>
                    AI Analysis
                  </Typography>
                  <Typography><strong>Risk Level:</strong> 
                    <Chip 
                      label={selectedReport.aiAnalysis.riskLevel.toUpperCase()} 
                      color={getRiskColor(selectedReport.aiAnalysis.riskLevel)}
                      size="small"
                      sx={{ ml: 1 }}
                    />
                  </Typography>
                  <Typography><strong>Confidence:</strong> {Math.round(selectedReport.confidence * 100)}%</Typography>
                  <Typography><strong>Status:</strong> 
                    <Chip 
                      label={selectedReport.status.toUpperCase()} 
                      color={getStatusColor(selectedReport.status)}
                      size="small"
                      sx={{ ml: 1 }}
                    />
                  </Typography>
                </Grid>
                <Grid item xs={12}>
                  <Typography variant="h6" gutterBottom>
                    Content
                  </Typography>
                  <Paper sx={{ p: 2, backgroundColor: 'grey.100' }}>
                    <Typography>{selectedReport.content}</Typography>
                  </Paper>
                </Grid>
                <Grid item xs={12}>
                  <Typography variant="h6" gutterBottom>
                    AI Recommendation
                  </Typography>
                  <Alert severity={selectedReport.aiAnalysis.riskLevel === 'high' ? 'error' : 'warning'}>
                    {selectedReport.aiAnalysis.recommendation}
                  </Alert>
                </Grid>
                <Grid item xs={12}>
                  <Typography variant="h6" gutterBottom>
                    Detected Behaviors
                  </Typography>
                  {selectedReport.aiAnalysis.detectedBehaviors.map((behavior, index) => (
                    <Chip
                      key={index}
                      label={behavior} 
                      variant="outlined" 
                      sx={{ mr: 1, mb: 1 }}
                    />
                  ))}
                </Grid>
              </Grid>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelectedReport(null)}>Close</Button>
          {selectedReport?.status === 'pending' && (
            <Button
              variant="contained"
              color="success"
              onClick={() => handleResolveReport(selectedReport.id)}
            >
              Mark as Resolved
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default AIReports;
