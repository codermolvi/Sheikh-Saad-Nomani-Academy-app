import React from 'react';
import { Box } from '@mui/material';
import VideoCallMonitoringDashboard from '../components/VideoCallMonitoringDashboard';

function Monitoring({ socketManager, turnConfig }) {
  return (
    <Box sx={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <VideoCallMonitoringDashboard socketManager={socketManager} turnConfig={turnConfig} />
    </Box>
  );
}

export default Monitoring;
