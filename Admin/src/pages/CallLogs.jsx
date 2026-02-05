import React from 'react';
import { Box, Container } from '@mui/material';
import CallLogsHistory from '../components/CallLogsHistory';

const CallLogs = () => {
  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <CallLogsHistory />
    </Container>
  );
};

export default CallLogs;
