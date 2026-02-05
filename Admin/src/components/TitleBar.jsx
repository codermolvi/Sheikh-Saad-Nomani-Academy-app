import React, { useState, useEffect } from 'react';
import { Box, IconButton, Typography, useTheme } from '@mui/material';
import {
  Minimize as MinimizeIcon,
  CropSquare as MaximizeIcon,
  FilterNone as RestoreIcon,
  Close as CloseIcon
} from '@mui/icons-material';
import { useCall } from '../contexts/CallContext';

function TitleBar({ title = "Sheikh Saad Nomani Academy Admin" }) {
  const theme = useTheme();
  const [isMaximized, setIsMaximized] = useState(false);
  const [isMouseNearTop, setIsMouseNearTop] = useState(false);
  const { isCallActive } = useCall() || {};

  // Check initial window state and listen for changes
  useEffect(() => {
    const checkWindowState = async () => {
      if (window.electronAPI && window.electronAPI.getWindowState) {
        try {
          const state = await window.electronAPI.getWindowState();
          setIsMaximized(state.isMaximized);
        } catch (error) {
          console.log('Window state API not available, using fallback detection');
        }
      }
    };

    // Check initial state
    checkWindowState();

    // Listen for window state changes from main process
    const handleWindowStateChange = (event, state) => {
      setIsMaximized(state.isMaximized);
    };

    // Listen for window state changes
    const handleResize = () => {
      // Fallback: detect maximized state by comparing screen dimensions
      const isFullScreen = window.innerWidth === window.screen.width &&
                          window.innerHeight === window.screen.height;
      setIsMaximized(isFullScreen);
    };

    // Register listeners
    if (window.electronAPI && window.electronAPI.onWindowStateChange) {
      window.electronAPI.onWindowStateChange(handleWindowStateChange);
    }
    window.addEventListener('resize', handleResize);

    return () => {
      if (window.electronAPI && window.electronAPI.removeWindowStateChangeListener) {
        window.electronAPI.removeWindowStateChangeListener(handleWindowStateChange);
      }
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  useEffect(() => {
    const handleMouseMove = (event) => {
      setIsMouseNearTop(event.clientY <= 40);
    };

    window.addEventListener('mousemove', handleMouseMove);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, []);

  const handleMinimize = async () => {
    try {
      if (window.electronAPI) {
        await window.electronAPI.minimize();
      }
    } catch (error) {
      console.error('Failed to minimize window:', error);
    }
  };

  const handleMaximize = async () => {
    try {
      if (window.electronAPI) {
        await window.electronAPI.maximize();
      }
    } catch (error) {
      console.error('Failed to maximize/restore window:', error);
    }
  };

  const handleClose = async () => {
    try {
      if (window.electronAPI) {
        await window.electronAPI.close();
      }
    } catch (error) {
      console.error('Failed to close window:', error);
    }
  };

  const shouldHide = isCallActive && !isMouseNearTop;

  return (
    <Box
      sx={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        width: '100vw',
        height: 32,
        background: theme.palette.mode === 'dark'
          ? 'rgba(32, 32, 32, 0.85)'
          : 'rgba(243, 243, 243, 0.85)',
        backdropFilter: 'blur(50px) saturate(180%)',
        WebkitBackdropFilter: 'blur(50px) saturate(180%)',
        borderBottom: theme.palette.mode === 'dark'
          ? '1px solid rgba(255, 255, 255, 0.05)'
          : '1px solid rgba(0, 0, 0, 0.05)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        px: 0,
        zIndex: 10003,
        transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
        cursor: 'default',
        userSelect: 'none',
        WebkitAppRegion: 'drag',
        transform: shouldHide ? 'translateY(-100%)' : 'translateY(0)',
        opacity: shouldHide ? 0 : 1,
        pointerEvents: shouldHide ? 'none' : 'auto',
        boxSizing: 'border-box',
      }}
    >
      {/* Left Section - Logo and Title */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          pl: 1.5,
          height: '100%',
          WebkitAppRegion: 'drag',
        }}
      >
        {/* App Icon */}
        <Box
          component="img"
          src="./logo.svg"
          alt="Sheikh Saad Nomani Academy Logo"
          sx={{
            width: 20,
            height: 20,
            objectFit: 'contain',
          }}
        />

        {/* App Title */}
        <Typography
          variant="caption"
          sx={{
            fontSize: 12,
            fontWeight: 400,
            color: theme.palette.mode === 'dark'
              ? 'rgba(255, 255, 255, 0.9)'
              : 'rgba(0, 0, 0, 0.9)',
            letterSpacing: '0.01em',
            lineHeight: '32px',
          }}
        >
          {title}
        </Typography>
      </Box>

      {/* Right Section - Window Controls */}
      <Box
        sx={{
          display: 'flex',
          height: '100%',
          WebkitAppRegion: 'no-drag',
        }}
      >
        {/* Minimize Button */}
        <IconButton
          size="small"
          onClick={handleMinimize}
          disableRipple
          sx={{
            width: 46,
            height: 32,
            borderRadius: 0,
            padding: 0,
            backgroundColor: 'transparent',
            color: theme.palette.mode === 'dark'
              ? 'rgba(255, 255, 255, 0.7)'
              : 'rgba(0, 0, 0, 0.7)',
            '&:hover': {
              backgroundColor: theme.palette.mode === 'dark'
                ? 'rgba(255, 255, 255, 0.06)'
                : 'rgba(0, 0, 0, 0.06)',
              color: theme.palette.mode === 'dark'
                ? 'rgba(255, 255, 255, 0.9)'
                : 'rgba(0, 0, 0, 0.9)',
            },
            '&:active': {
              backgroundColor: theme.palette.mode === 'dark'
                ? 'rgba(255, 255, 255, 0.03)'
                : 'rgba(0, 0, 0, 0.03)',
            },
            transition: 'background-color 0.1s ease, color 0.1s ease',
          }}
        >
          <MinimizeIcon sx={{ fontSize: 10, strokeWidth: 1 }} />
        </IconButton>

        {/* Maximize/Restore Button */}
        <IconButton
          size="small"
          onClick={handleMaximize}
          disableRipple
          sx={{
            width: 46,
            height: 32,
            borderRadius: 0,
            padding: 0,
            backgroundColor: 'transparent',
            color: theme.palette.mode === 'dark'
              ? 'rgba(255, 255, 255, 0.7)'
              : 'rgba(0, 0, 0, 0.7)',
            '&:hover': {
              backgroundColor: theme.palette.mode === 'dark'
                ? 'rgba(255, 255, 255, 0.06)'
                : 'rgba(0, 0, 0, 0.06)',
              color: theme.palette.mode === 'dark'
                ? 'rgba(255, 255, 255, 0.9)'
                : 'rgba(0, 0, 0, 0.9)',
            },
            '&:active': {
              backgroundColor: theme.palette.mode === 'dark'
                ? 'rgba(255, 255, 255, 0.03)'
                : 'rgba(0, 0, 0, 0.03)',
            },
            transition: 'background-color 0.1s ease, color 0.1s ease',
          }}
        >
          {isMaximized ? (
            <RestoreIcon sx={{ fontSize: 10, strokeWidth: 1 }} />
          ) : (
            <MaximizeIcon sx={{ fontSize: 10, strokeWidth: 1 }} />
          )}
        </IconButton>

        {/* Close Button */}
        <IconButton
          size="small"
          onClick={handleClose}
          disableRipple
          sx={{
            width: 46,
            height: 32,
            borderRadius: 0,
            padding: 0,
            backgroundColor: 'transparent',
            color: theme.palette.mode === 'dark'
              ? 'rgba(255, 255, 255, 0.7)'
              : 'rgba(0, 0, 0, 0.7)',
            '&:hover': {
              backgroundColor: '#C42B1C',
              color: '#FFFFFF',
            },
            '&:active': {
              backgroundColor: '#A52313',
              color: '#FFFFFF',
            },
            transition: 'background-color 0.1s ease, color 0.1s ease',
          }}
        >
          <CloseIcon sx={{ fontSize: 10, strokeWidth: 1 }} />
        </IconButton>
      </Box>
    </Box>
  );
}

export default TitleBar;
