import React, { useState, useEffect } from 'react';
import ApiClient from '../services/ApiClient';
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
} from '@mui/material';
import {
  Search as SearchIcon,
  Warning as WarningIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
  Security as SecurityIcon,
  TrendingUp as TrendingUpIcon,
  Analytics as AnalyticsIcon,
  Visibility as ViewIcon,
  Flag as FlagIcon,
  Shield as ShieldIcon,
  Psychology as AIIcon,
  Audiotrack as AudioIcon,
  Psychology as BehaviorIcon,
  Timeline as TimelineIcon,
  FilterList as FilterIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
} from '@mui/icons-material';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import { API_BASE_URL } from '../config/environment';

function AlertCard({ alert, onView, onResolve }) {
  const theme = useTheme();
  
  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'critical': return theme.palette.error.main;
      case 'high': return theme.palette.warning.main;
      case 'medium': return theme.palette.info.main;
      case 'low': return theme.palette.success.main;
      default: return theme.palette.text.secondary;
    }
  };

  const getSeverityIcon = (severity) => {
    switch (severity) {
      case 'critical': return <ErrorIcon />;
      case 'high': return <WarningIcon />;
      case 'medium': return <InfoIcon />;
      case 'low': return <CheckCircleIcon />;
      default: return <InfoIcon />;
    }
  };

  return (
    <Card
      sx={{
        background: `linear-gradient(135deg, ${alpha(getSeverityColor(alert.severity), 0.1)} 0%, ${alpha(getSeverityColor(alert.severity), 0.05)} 100%)`,
        border: `1px solid ${alpha(getSeverityColor(alert.severity), 0.2)}`,
        transition: 'all 0.3s ease-in-out',
        '&:hover': {
          transform: 'translateY(-2px)',
          boxShadow: `0 8px 32px ${alpha(getSeverityColor(alert.severity), 0.3)}`,
        },
      }}
    >
      <CardContent>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Avatar
              sx={{
                bgcolor: getSeverityColor(alert.severity),
                width: 48,
                height: 48,
              }}
            >
              {getSeverityIcon(alert.severity)}
            </Avatar>
            <Box>
              <Typography variant="h6" fontWeight={600}>
                {alert.title}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Detected: {new Date(alert.timestamp).toLocaleString()}
              </Typography>
            </Box>
          </Box>
          
          <Chip
            label={alert.severity}
            size="small"
            sx={{
              backgroundColor: alpha(getSeverityColor(alert.severity), 0.1),
              color: getSeverityColor(alert.severity),
              border: `1px solid ${alpha(getSeverityColor(alert.severity), 0.3)}`,
              fontWeight: 600,
              textTransform: 'uppercase',
            }}
          />
        </Box>

        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {alert.description}
        </Typography>

        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Box>
              <Typography variant="caption" color="text.secondary">Confidence</Typography>
              <Typography variant="body2" fontWeight={600}>
                {alert.confidence}%
              </Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">Type</Typography>
              <Typography variant="body2" fontWeight={600}>
                {alert.type}
              </Typography>
            </Box>
            {alert.affectedUsers && (
              <Box>
                <Typography variant="caption" color="text.secondary">Users</Typography>
                <Typography variant="body2" fontWeight={600}>
                  {alert.affectedUsers}
                </Typography>
              </Box>
            )}
          </Box>
        </Box>

        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
          <Button
            size="small"
            startIcon={<ViewIcon />}
            onClick={() => onView(alert)}
            variant="outlined"
          >
            Details
          </Button>
          
          {alert.status === 'pending' && (
            <>
              <Button
                size="small"
                startIcon={<CheckCircleIcon />}
                onClick={() => onResolve(alert, 'resolved')}
                variant="contained"
                color="success"
              >
                Resolve
              </Button>
              <Button
                size="small"
                startIcon={<CancelIcon />}
                onClick={() => onResolve(alert, 'dismissed')}
                variant="contained"
                color="error"
              >
                Dismiss
              </Button>
            </>
          )}
        </Box>
      </CardContent>
    </Card>
  );
}

function ReportsTable({ reports, onView }) {
  const theme = useTheme();

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'critical': return theme.palette.error.main;
      case 'high': return theme.palette.warning.main;
      case 'medium': return theme.palette.info.main;
      case 'low': return theme.palette.success.main;
      default: return theme.palette.text.secondary;
    }
  };

  return (
    <TableContainer>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell>Alert</TableCell>
            <TableCell>Severity</TableCell>
            <TableCell>Type</TableCell>
            <TableCell>Confidence</TableCell>
            <TableCell>Status</TableCell>
            <TableCell>Timestamp</TableCell>
            <TableCell align="right">Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {reports.map((report) => (
            <TableRow key={report.id} hover>
              <TableCell>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Avatar sx={{ width: 32, height: 32, bgcolor: getSeverityColor(report.severity) }}>
                    <SecurityIcon fontSize="small" />
                  </Avatar>
                  <Box>
                    <Typography variant="body2" fontWeight={600}>
                      {report.title}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {report.description.substring(0, 50)}...
                    </Typography>
                  </Box>
                </Box>
              </TableCell>
              <TableCell>
                <Chip
                  label={report.severity}
                  size="small"
                  sx={{
                    backgroundColor: alpha(getSeverityColor(report.severity), 0.1),
                    color: getSeverityColor(report.severity),
                    border: `1px solid ${alpha(getSeverityColor(report.severity), 0.3)}`,
                  }}
                />
              </TableCell>
              <TableCell>{report.type}</TableCell>
              <TableCell>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <LinearProgress 
                    variant="determinate" 
                    value={report.confidence} 
                    sx={{ 
                      width: 60, 
                      height: 6, 
                      borderRadius: 3,
                      backgroundColor: alpha(theme.palette.primary.main, 0.1),
                      '& .MuiLinearProgress-bar': {
                        backgroundColor: theme.palette.primary.main,
                      }
                    }} 
                  />
                  <Typography variant="caption">
                    {report.confidence}%
                  </Typography>
                </Box>
              </TableCell>
              <TableCell>
                <Chip
                  label={report.status}
                  size="small"
                  color={report.status === 'resolved' ? 'success' : report.status === 'pending' ? 'warning' : 'default'}
                  variant="outlined"
                />
              </TableCell>
              <TableCell>
                <Typography variant="caption">
                  {new Date(report.timestamp).toLocaleString()}
                </Typography>
              </TableCell>
              <TableCell align="right">
                <IconButton size="small" onClick={() => onView(report)}>
                  <ViewIcon fontSize="small" />
                </IconButton>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function ModernAIReports() {
  const theme = useTheme();
  const [activeTab, setActiveTab] = useState(0);
  const [alerts, setAlerts] = useState([]);
  const [reports, setReports] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalAlerts: 0,
    criticalAlerts: 0,
    resolvedToday: 0,
    accuracy: 0,
  });

  // Chart data
  const [chartData, setChartData] = useState({
    alertTrend: {
      labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      datasets: [{
        label: 'AI Alerts',
        data: [12, 19, 8, 15, 22, 18, 14],
        borderColor: theme.palette.warning.main,
        backgroundColor: alpha(theme.palette.warning.main, 0.1),
        tension: 0.4,
        fill: true,
      }]
    },
    severityDistribution: {
      labels: ['Critical', 'High', 'Medium', 'Low'],
      datasets: [{
        data: [5, 15, 25, 35],
        backgroundColor: [
          alpha(theme.palette.error.main, 0.8),
          alpha(theme.palette.warning.main, 0.8),
          alpha(theme.palette.info.main, 0.8),
          alpha(theme.palette.success.main, 0.8),
        ],
        borderWidth: 0,
      }]
    },
    typeDistribution: {
      labels: ['Inappropriate Content', 'Bullying', 'Spam', 'Suspicious Activity', 'Other'],
      datasets: [{
        data: [30, 20, 15, 25, 10],
        backgroundColor: [
          theme.palette.error.main,
          theme.palette.warning.main,
          theme.palette.info.main,
          theme.palette.success.main,
          theme.palette.secondary.main,
        ],
      }]
    }
  });

  useEffect(() => {
    loadAIReports();
  }, []);

  const loadAIReports = async () => {
    try {
      // AI monitoring is handled via Socket.io in the backend
      // For now, show placeholder until AI endpoints are implemented
      console.log('AI monitoring is active via Socket.io, but no REST endpoints yet');
      
      // Set empty states - AI features will be populated via Socket.io events
      setAlerts([]);
      setReports([]);
      setStats({
        totalAlerts: 0,
        criticalAlerts: 0,
        resolvedToday: 0,
        accuracy: 0,
      });

    } catch (error) {
      console.error('Failed to load AI reports:', error);
      setAlerts([]);
      setReports([]);
      setStats({
        totalAlerts: 0,
        criticalAlerts: 0,
        resolvedToday: 0,
        accuracy: 0,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleViewAlert = (alert) => {
    console.log('Viewing alert:', alert);
  };

  const handleResolveAlert = (alert, action) => {
    console.log(`${action} alert:`, alert.id);
    setAlerts(prev => prev.map(a => 
      a.id === alert.id ? { ...a, status: action } : a
    ));
  };

  const filteredAlerts = alerts.filter(alert =>
    alert.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    alert.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const pendingAlerts = alerts.filter(alert => alert.status === 'pending');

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
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: theme.palette.text.secondary },
      },
      y: {
        grid: { color: alpha(theme.palette.divider, 0.5) },
        ticks: { color: theme.palette.text.secondary },
      },
    },
  };

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
            AI Safety Reports
          </Typography>
          <Typography variant="body2" color="text.secondary">
            AI-powered content moderation and safety monitoring
          </Typography>
        </Box>
        
        <Box sx={{ display: 'flex', gap: 2 }}>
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
            sx={{ width: 300 }}
          />
        </Box>
      </Box>

      {/* Stats Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ 
            background: `linear-gradient(135deg, ${alpha(theme.palette.warning.main, 0.1)} 0%, ${alpha(theme.palette.warning.main, 0.05)} 100%)`,
            border: `1px solid ${alpha(theme.palette.warning.main, 0.2)}`,
          }}>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Avatar sx={{ 
                  background: `linear-gradient(135deg, ${theme.palette.warning.main} 0%, ${alpha(theme.palette.warning.main, 0.8)} 100%)`,
                }}>
                  <WarningIcon />
                </Avatar>
                <Box>
                  <Typography variant="h5" fontWeight={700}>
                    {stats.totalAlerts}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Total Alerts
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
        
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ 
            background: `linear-gradient(135deg, ${alpha(theme.palette.error.main, 0.1)} 0%, ${alpha(theme.palette.error.main, 0.05)} 100%)`,
            border: `1px solid ${alpha(theme.palette.error.main, 0.2)}`,
          }}>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Avatar sx={{ 
                  background: `linear-gradient(135deg, ${theme.palette.error.main} 0%, ${alpha(theme.palette.error.main, 0.8)} 100%)`,
                }}>
                  <ErrorIcon />
                </Avatar>
                <Box>
                  <Typography variant="h5" fontWeight={700}>
                    {stats.criticalAlerts}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Critical
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
        
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ 
            background: `linear-gradient(135deg, ${alpha(theme.palette.success.main, 0.1)} 0%, ${alpha(theme.palette.success.main, 0.05)} 100%)`,
            border: `1px solid ${alpha(theme.palette.success.main, 0.2)}`,
          }}>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Avatar sx={{ 
                  background: `linear-gradient(135deg, ${theme.palette.success.main} 0%, ${alpha(theme.palette.success.main, 0.8)} 100%)`,
                }}>
                  <CheckCircleIcon />
                </Avatar>
                <Box>
                  <Typography variant="h5" fontWeight={700}>
                    {stats.resolvedToday}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Resolved Today
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
        
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ 
            background: `linear-gradient(135deg, ${alpha(theme.palette.info.main, 0.1)} 0%, ${alpha(theme.palette.info.main, 0.05)} 100%)`,
            border: `1px solid ${alpha(theme.palette.info.main, 0.2)}`,
          }}>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Avatar sx={{ 
                  background: `linear-gradient(135deg, ${theme.palette.info.main} 0%, ${alpha(theme.palette.info.main, 0.8)} 100%)`,
                }}>
                  <AIIcon />
                </Avatar>
                <Box>
                  <Typography variant="h5" fontWeight={700}>
                    {stats.accuracy}%
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    AI Accuracy
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Charts Row */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} md={8}>
          <Card sx={{ height: 400 }}>
            <CardContent>
              <Typography variant="h6" fontWeight={600} sx={{ mb: 3 }}>
                Alert Trend (Last 7 Days)
              </Typography>
              <Box sx={{ height: 300 }}>
                <Line data={chartData.alertTrend} options={chartOptions} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
        
        <Grid item xs={12} md={4}>
          <Card sx={{ height: 400 }}>
            <CardContent>
              <Typography variant="h6" fontWeight={600} sx={{ mb: 3 }}>
                Severity Distribution
              </Typography>
              <Box sx={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Doughnut 
                  data={chartData.severityDistribution} 
                  options={{
                    ...chartOptions,
                    cutout: '60%',
                    plugins: {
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

      {/* Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs
          value={activeTab}
          onChange={(e, newValue) => setActiveTab(newValue)}
          sx={{
            '& .MuiTab-root': {
              textTransform: 'none',
              fontWeight: 600,
            },
          }}
        >
          <Tab label={
            <Badge badgeContent={pendingAlerts.length} color="error">
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                Active Alerts
              </Box>
            </Badge>
          } />
          <Tab label={`All Reports (${reports.length})`} />
          <Tab label="Analytics" />
        </Tabs>
      </Paper>

      {/* Content */}
      {activeTab === 0 && (
        <Box>
          {filteredAlerts.length === 0 ? (
            <Card>
              <CardContent sx={{ textAlign: 'center', py: 8 }}>
                <ShieldIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
                <Typography variant="h6" color="text.secondary">
                  No Active Alerts
                </Typography>
                <Typography variant="body2" color="text.disabled">
                  All systems are running smoothly. New alerts will appear here.
                </Typography>
              </CardContent>
            </Card>
          ) : (
            <Grid container spacing={3}>
              {filteredAlerts.map((alert) => (
                <Grid item xs={12} lg={6} key={alert.id}>
                  <AlertCard
                    alert={alert}
                    onView={handleViewAlert}
                    onResolve={handleResolveAlert}
                  />
                </Grid>
              ))}
            </Grid>
          )}
        </Box>
      )}

      {activeTab === 1 && (
        <Card>
          <CardContent>
            <ReportsTable
              reports={reports}
              onView={handleViewAlert}
            />
          </CardContent>
        </Card>
      )}

      {activeTab === 2 && (
        <Grid container spacing={3}>
          <Grid item xs={12} md={6}>
            <Card sx={{ height: 400 }}>
              <CardContent>
                <Typography variant="h6" fontWeight={600} sx={{ mb: 3 }}>
                  Alert Types Distribution
                </Typography>
                <Box sx={{ height: 300 }}>
                  <Bar 
                    data={chartData.typeDistribution} 
                    options={{
                      ...chartOptions,
                      indexAxis: 'y',
                    }} 
                  />
                </Box>
              </CardContent>
            </Card>
          </Grid>
          
          <Grid item xs={12} md={6}>
            <Card sx={{ height: 400 }}>
              <CardContent>
                <Typography variant="h6" fontWeight={600} sx={{ mb: 3 }}>
                  Response Time Metrics
                </Typography>
                <Box sx={{ p: 2 }}>
                  <Box sx={{ mb: 3 }}>
                    <Typography variant="body2" color="text.secondary">Average Response Time</Typography>
                    <Typography variant="h4" fontWeight={700}>12m 34s</Typography>
                  </Box>
                  <Box sx={{ mb: 3 }}>
                    <Typography variant="body2" color="text.secondary">False Positive Rate</Typography>
                    <Typography variant="h4" fontWeight={700}>2.3%</Typography>
                  </Box>
                  <Box>
                    <Typography variant="body2" color="text.secondary">Resolution Rate</Typography>
                    <Typography variant="h4" fontWeight={700}>97.8%</Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}
    </Box>
  );
}

export default ModernAIReports;
