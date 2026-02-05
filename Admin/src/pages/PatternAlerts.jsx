import React from 'react';
import { Box, Typography, Container } from '@mui/material';
import PatternDetectionAlerts from '../components/PatternDetectionAlerts';

function PatternAlerts() {
  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" gutterBottom>
          🚨 Pattern Detection Alerts
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Real-time monitoring of suspicious patterns detected during teacher video calls
        </Typography>
      </Box>

      <PatternDetectionAlerts maxAlerts={50} />
    </Container>
  );
}

export default PatternAlerts;
