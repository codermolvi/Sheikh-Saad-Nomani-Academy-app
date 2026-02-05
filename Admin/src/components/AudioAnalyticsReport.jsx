import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Paper,
  LinearProgress,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  DatePicker,
  useTheme,
  alpha,
} from '@mui/material';
import {
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  Language as LanguageIcon,
  MicNone as AudioIcon,
  Warning as WarningIcon,
  Timeline as TimelineIcon,
  Assessment as ReportIcon,
  FilterList as FilterIcon,
} from '@mui/icons-material';
// Charts removed to prevent dependency issues - would need chart.js installed
// import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement } from 'chart.js';
// import { Bar, Doughnut } from 'react-chartjs-2';

// ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement);

function AudioAnalyticsReport({ apiClient }) {
  const theme = useTheme();
  const [analytics, setAnalytics] = useState({
    overview: {
      totalCalls: 0,
      audioMonitored: 0,
      chunksProcessed: 0,
      alertsGenerated: 0,
      averageProcessingTime: 0,
      totalProcessingHours: 0,
    },
    languageDistribution: {},
    alertTrends: [],
    processingMetrics: {},
    topAlertTypes: [],
    recentActivity: [],
  });
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState('7d');
  const [selectedLanguages, setSelectedLanguages] = useState([]);

  useEffect(() => {
    loadAnalytics();
  }, [dateRange, selectedLanguages]);

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      
      // Mock data - in production this would come from backend
      const mockData = {
        overview: {
          totalCalls: 156,
          audioMonitored: 142,
          chunksProcessed: 2847,
          alertsGenerated: 23,
          averageProcessingTime: 2.3,
          totalProcessingHours: 18.5,
        },
        languageDistribution: {
          'English': 45,
          'Hindi': 30,
          'Roman Urdu/Hindi': 20,
          'Unknown': 5,
        },
        alertTrends: [
          { date: '2024-01-01', alerts: 3 },
          { date: '2024-01-02', alerts: 5 },
          { date: '2024-01-03', alerts: 2 },
          { date: '2024-01-04', alerts: 7 },
          { date: '2024-01-05', alerts: 4 },
          { date: '2024-01-06', alerts: 1 },
          { date: '2024-01-07', alerts: 6 },
        ],
        processingMetrics: {
          successRate: 94.2,
          averageChunkSize: 1.2,
          failedChunks: 47,
          retryRate: 12.3,
        },
        topAlertTypes: [
          { type: 'phone_number', count: 8, percentage: 34.8 },
          { type: 'contact_request', count: 6, percentage: 26.1 },
          { type: 'social_media', count: 4, percentage: 17.4 },
          { type: 'email', count: 3, percentage: 13.0 },
          { type: 'private_meeting', count: 2, percentage: 8.7 },
        ],
        recentActivity: [
          { timestamp: new Date(), callId: 'call_123', type: 'phone_number', language: 'English', severity: 'high' },
          { timestamp: new Date(Date.now() - 3600000), callId: 'call_124', type: 'contact_request', language: 'Hindi', severity: 'medium' },
          { timestamp: new Date(Date.now() - 7200000), callId: 'call_125', type: 'social_media', language: 'Roman Urdu/Hindi', severity: 'medium' },
        ],
      };

      setAnalytics(mockData);
    } catch (error) {
      console.error('Error loading analytics:', error);
    } finally {
      setLoading(false);
    }
  };

  // Removed chart data objects since charts are disabled

  if (loading) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography variant="h6" gutterBottom>Loading analytics...</Typography>
        <LinearProgress />
      </Box>
    );
  }

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h5" gutterBottom>
            Audio Monitoring Analytics
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Comprehensive analysis of audio monitoring performance and alerts
          </Typography>
        </Box>
        
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>Date Range</InputLabel>
            <Select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              label="Date Range"
            >
              <MenuItem value="1d">Last 24 Hours</MenuItem>
              <MenuItem value="7d">Last 7 Days</MenuItem>
              <MenuItem value="30d">Last 30 Days</MenuItem>
              <MenuItem value="90d">Last 90 Days</MenuItem>
            </Select>
          </FormControl>
        </Box>
      </Box>

      {/* Overview Cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={2}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h4" color="primary">
                    {analytics.overview.totalCalls}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Total Calls
                  </Typography>
                </Box>
                <AudioIcon color="primary" />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={2}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h4" color="success.main">
                    {analytics.overview.audioMonitored}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Monitored
                  </Typography>
                </Box>
                <TrendingUpIcon color="success" />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={2}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h4">
                    {analytics.overview.chunksProcessed.toLocaleString()}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Chunks Processed
                  </Typography>
                </Box>
                <TimelineIcon color="info" />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={2}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h4" color="error">
                    {analytics.overview.alertsGenerated}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Alerts Generated
                  </Typography>
                </Box>
                <WarningIcon color="error" />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={2}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h4">
                    {analytics.overview.averageProcessingTime}s
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Avg Processing
                  </Typography>
                </Box>
                <ReportIcon color="info" />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={2}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h4">
                    {analytics.overview.totalProcessingHours}h
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Processing Time
                  </Typography>
                </Box>
                <TimelineIcon color="secondary" />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Charts */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={8}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              Alert Trends (Last 7 Days)
            </Typography>
            <Box sx={{ height: 300, p: 2 }}>
              {analytics.alertTrends.map((item, idx) => (
                <Box key={idx} sx={{ mb: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="body2">
                      {new Date(item.date).toLocaleDateString()}
                    </Typography>
                    <Typography variant="body2" fontWeight="bold">
                      {item.alerts} alerts
                    </Typography>
                  </Box>
                  <LinearProgress
                    variant="determinate"
                    value={(item.alerts / Math.max(...analytics.alertTrends.map(a => a.alerts))) * 100}
                    sx={{ height: 8, borderRadius: 4 }}
                  />
                </Box>
              ))}
            </Box>
          </Paper>
        </Grid>

        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              Language Distribution
            </Typography>
            <Box sx={{ height: 300, p: 2 }}>
              {Object.entries(analytics.languageDistribution).map(([language, count], idx) => (
                <Box key={idx} sx={{ mb: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="body2">
                      {language}
                    </Typography>
                    <Typography variant="body2" fontWeight="bold">
                      {count}%
                    </Typography>
                  </Box>
                  <LinearProgress
                    variant="determinate"
                    value={count}
                    sx={{ 
                      height: 12, 
                      borderRadius: 6,
                      backgroundColor: alpha(theme.palette.primary.main, 0.1),
                      '& .MuiLinearProgress-bar': {
                        backgroundColor: idx === 0 ? theme.palette.primary.main :
                                        idx === 1 ? theme.palette.secondary.main :
                                        idx === 2 ? theme.palette.warning.main :
                                        theme.palette.grey[400]
                      }
                    }}
                  />
                </Box>
              ))}
            </Box>
          </Paper>
        </Grid>
      </Grid>

      {/* Processing Metrics */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              Processing Performance
            </Typography>
            <Box sx={{ mb: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="body2">Success Rate</Typography>
                <Typography variant="body2">{analytics.processingMetrics.successRate}%</Typography>
              </Box>
              <LinearProgress 
                variant="determinate" 
                value={analytics.processingMetrics.successRate} 
                sx={{ height: 8, borderRadius: 4 }}
              />
            </Box>
            
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <Typography variant="body2" color="text.secondary">Failed Chunks</Typography>
                <Typography variant="h6">{analytics.processingMetrics.failedChunks}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="body2" color="text.secondary">Retry Rate</Typography>
                <Typography variant="h6">{analytics.processingMetrics.retryRate}%</Typography>
              </Grid>
            </Grid>
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              Top Alert Types
            </Typography>
            <Box>
              {analytics.topAlertTypes.map((alert, idx) => (
                <Box key={idx} sx={{ mb: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="body2" sx={{ textTransform: 'capitalize' }}>
                      {alert.type.replace('_', ' ')}
                    </Typography>
                    <Typography variant="body2">{alert.count} ({alert.percentage}%)</Typography>
                  </Box>
                  <LinearProgress 
                    variant="determinate" 
                    value={alert.percentage} 
                    sx={{ height: 6, borderRadius: 3 }}
                  />
                </Box>
              ))}
            </Box>
          </Paper>
        </Grid>
      </Grid>

      {/* Recent Activity */}
      <Paper sx={{ p: 3 }}>
        <Typography variant="h6" gutterBottom>
          Recent Audio Alerts
        </Typography>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Time</TableCell>
                <TableCell>Call ID</TableCell>
                <TableCell>Alert Type</TableCell>
                <TableCell>Language</TableCell>
                <TableCell>Severity</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {analytics.recentActivity.map((activity, idx) => (
                <TableRow key={idx}>
                  <TableCell>
                    {activity.timestamp.toLocaleString()}
                  </TableCell>
                  <TableCell>
                    <Chip label={activity.callId} size="small" variant="outlined" />
                  </TableCell>
                  <TableCell>
                    {activity.type.replace('_', ' ')}
                  </TableCell>
                  <TableCell>
                    <Chip 
                      icon={<LanguageIcon />}
                      label={activity.language} 
                      size="small" 
                    />
                  </TableCell>
                  <TableCell>
                    <Chip 
                      label={activity.severity}
                      size="small"
                      color={activity.severity === 'high' ? 'error' : 'warning'}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
    </Box>
  );
}

export default AudioAnalyticsReport;
