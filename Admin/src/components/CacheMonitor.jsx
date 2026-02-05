import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Chip,
  Grid,
  IconButton,
  Collapse,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Tooltip
} from '@mui/material';
import {
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  Cache as CacheIcon,
  Speed as SpeedIcon,
  Storage as StorageIcon,
  Timeline as TimelineIcon
} from '@mui/icons-material';
import { useCache } from '../contexts/CacheContext';

export default function CacheMonitor() {
  const cache = useCache();
  const [expanded, setExpanded] = useState(false);
  const [cacheStats, setCacheStats] = useState(null);
  const [alertsStats, setAlertsStats] = useState(null);

  useEffect(() => {
    const updateStats = () => {
      if (cache) {
        setCacheStats(cache.getCacheStats());
        setAlertsStats(cache.getAlertsStats());
      }
    };

    updateStats();
    const interval = setInterval(updateStats, 5000); // Update every 5 seconds

    return () => clearInterval(interval);
  }, [cache]);

  const formatTimestamp = (timestamp) => {
    if (!timestamp) return 'N/A';
    return new Date(timestamp).toLocaleTimeString();
  };

  const formatBytes = (bytes) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  if (!cacheStats || !alertsStats) {
    return null;
  }

  return (
    <Card sx={{ mb: 2, backgroundColor: 'rgba(255, 255, 255, 0.05)' }}>
      <CardContent sx={{ pb: expanded ? 2 : 1 }}>
        <Box display="flex" alignItems="center" justifyContent="space-between">
          <Box display="flex" alignItems="center" gap={1}>
            <CacheIcon color="primary" />
            <Typography variant="h6" component="div">
              Cache & Real-time Status
            </Typography>
          </Box>
          <Box display="flex" alignItems="center" gap={1}>
            <Chip
              icon={<StorageIcon />}
              label={`${cacheStats.totalItems} cached`}
              size="small"
              color="primary"
              variant="outlined"
            />
            <Chip
              icon={<TimelineIcon />}
              label={`${alertsStats.totalCached} alerts`}
              size="small"
              color="secondary"
              variant="outlined"
            />
            <Chip
              icon={<SpeedIcon />}
              label={`${alertsStats.activeListeners} listeners`}
              size="small"
              color="success"
              variant="outlined"
            />
            <IconButton
              onClick={() => setExpanded(!expanded)}
              size="small"
            >
              {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            </IconButton>
          </Box>
        </Box>

        <Collapse in={expanded}>
          <Box mt={2}>
            <Grid container spacing={2}>
              {/* Cache Stats */}
              <Grid item xs={12} md={6}>
                <Typography variant="subtitle2" gutterBottom>
                  Cache Statistics
                </Typography>
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Metric</TableCell>
                        <TableCell align="right">Value</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      <TableRow>
                        <TableCell>Total Items</TableCell>
                        <TableCell align="right">{cacheStats.totalItems}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Valid Items</TableCell>
                        <TableCell align="right">
                          <Chip
                            label={cacheStats.validItems}
                            size="small"
                            color="success"
                            variant="outlined"
                          />
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Expired Items</TableCell>
                        <TableCell align="right">
                          <Chip
                            label={cacheStats.expiredItems}
                            size="small"
                            color={cacheStats.expiredItems > 0 ? "warning" : "default"}
                            variant="outlined"
                          />
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Loading Items</TableCell>
                        <TableCell align="right">
                          <Chip
                            label={cacheStats.loadingItems}
                            size="small"
                            color={cacheStats.loadingItems > 0 ? "info" : "default"}
                            variant="outlined"
                          />
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
              </Grid>

              {/* Alerts Stats */}
              <Grid item xs={12} md={6}>
                <Typography variant="subtitle2" gutterBottom>
                  Real-time Alerts
                </Typography>
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Metric</TableCell>
                        <TableCell align="right">Value</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      <TableRow>
                        <TableCell>Total Cached</TableCell>
                        <TableCell align="right">{alertsStats.totalCached}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Active Listeners</TableCell>
                        <TableCell align="right">
                          <Chip
                            label={alertsStats.activeListeners}
                            size="small"
                            color="primary"
                            variant="outlined"
                          />
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Oldest Alert</TableCell>
                        <TableCell align="right">
                          {formatTimestamp(alertsStats.oldestAlert)}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Newest Alert</TableCell>
                        <TableCell align="right">
                          {formatTimestamp(alertsStats.newestAlert)}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
              </Grid>

              {/* Severity Breakdown */}
              {alertsStats.severityBreakdown && Object.keys(alertsStats.severityBreakdown).length > 0 && (
                <Grid item xs={12}>
                  <Typography variant="subtitle2" gutterBottom>
                    Alert Severity Breakdown
                  </Typography>
                  <Box display="flex" gap={1} flexWrap="wrap">
                    {Object.entries(alertsStats.severityBreakdown).map(([severity, count]) => (
                      <Chip
                        key={severity}
                        label={`${severity}: ${count}`}
                        size="small"
                        color={
                          severity === 'high' ? 'error' :
                          severity === 'medium' ? 'warning' :
                          'default'
                        }
                        variant="outlined"
                      />
                    ))}
                  </Box>
                </Grid>
              )}

              {/* Cache Keys */}
              <Grid item xs={12}>
                <Typography variant="subtitle2" gutterBottom>
                  Active Cache Keys ({cacheStats.cacheKeys.length})
                </Typography>
                <Box display="flex" gap={0.5} flexWrap="wrap" maxHeight={100} overflow="auto">
                  {cacheStats.cacheKeys.map((key) => (
                    <Tooltip key={key} title={key}>
                      <Chip
                        label={key.length > 20 ? `${key.substring(0, 20)}...` : key}
                        size="small"
                        variant="outlined"
                        sx={{ fontSize: '0.7rem' }}
                      />
                    </Tooltip>
                  ))}
                </Box>
              </Grid>
            </Grid>
          </Box>
        </Collapse>
      </CardContent>
    </Card>
  );
}