import React, { useState, useEffect } from 'react';
import { Chip } from '@mui/material';
import { Circle as CircleIcon } from '@mui/icons-material';
import { API_BASE_URL } from '../config/environment';

function ConnectionStatus() {
  const [isConnected, setIsConnected] = useState(false);
  const [lastCheck, setLastCheck] = useState(null);

  const checkConnection = async () => {
    try {
      const response = await fetch(`${API_BASE_URL.replace('/api', '')}/health`, {
        method: 'GET',
        timeout: 5000
      });
      
      if (response.ok) {
        setIsConnected(true);
        setLastCheck(new Date().toLocaleTimeString());
      } else {
        setIsConnected(false);
      }
    } catch (error) {
      setIsConnected(false);
    }
  };

  useEffect(() => {
    // Check immediately
    checkConnection();
    
    // Check every 2 minutes (reduced from 30s to save quota)
    const interval = setInterval(checkConnection, 120000);
    
    return () => clearInterval(interval);
  }, []);

  return (
    <Chip
      icon={<CircleIcon sx={{ fontSize: 12 }} />}
      label={isConnected ? `Backend Online` : 'Backend Offline'}
      color={isConnected ? 'success' : 'error'}
      variant="outlined"
      size="small"
      sx={{ 
        mr: 2,
        '& .MuiChip-icon': {
          color: isConnected ? '#4caf50' : '#f44336'
        }
      }}
      title={lastCheck ? `Last checked: ${lastCheck}` : 'Checking...'}
    />
  );
}

export default ConnectionStatus;