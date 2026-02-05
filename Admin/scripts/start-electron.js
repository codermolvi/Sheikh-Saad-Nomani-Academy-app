#!/usr/bin/env node

// Wait 4 seconds then start Electron in development mode
setTimeout(() => {
  const { spawn } = require('child_process');
  
  // Set environment variables
  process.env.NODE_ENV = 'development';
  process.env.ELECTRON_IS_DEV = 'true';
  
  // Start Electron
  const electron = spawn('electron', ['.'], {
    stdio: 'inherit',
    shell: true
  });
  
  electron.on('error', (err) => {
    console.error('Failed to start Electron:', err);
  });
  
}, 4000);