import React from 'react';
import { Stack, IconButton, Tooltip, Typography, Box } from '@mui/material';
import {
  Mic as MicIcon,
  MicOff as MicOffIcon,
  Videocam as VideocamIcon,
  VideocamOff as VideocamOffIcon,
  CallEnd as CallEndIcon,
  ScreenShare as ScreenShareIcon,
  StopScreenShare as StopScreenShareIcon
} from '@mui/icons-material';
import { useCall } from '../../contexts/CallContext';

/**
 * CallControls - Reusable control bar for call actions
 * Can be used in ActiveCallInterface, minimized call view, or other contexts
 *
 * Props:
 * - size: 'small' | 'medium' | 'large' (default: 'medium')
 * - orientation: 'horizontal' | 'vertical' (default: 'horizontal')
 * - showLabels: boolean (default: false)
 * - onEndCall: optional callback when call ends
 */
const CallControls = ({
  size = 'medium',
  orientation = 'horizontal',
  showLabels = false,
  onEndCall,
  ...props
}) => {
  const {
    isAudioEnabled,
    isVideoEnabled,
    isScreenSharing,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    endCall
  } = useCall();

  // Button sizes
  const buttonSizes = {
    small: 40,
    medium: 56,
    large: 64
  };

  const buttonSize = buttonSizes[size] || buttonSizes.medium;

  // Icon sizes
  const iconSizes = {
    small: 'small',
    medium: 'medium',
    large: 'large'
  };

  const iconSize = iconSizes[size] || iconSizes.medium;

  // Handle end call
  const handleEndCall = () => {
    endCall();
    if (onEndCall) {
      onEndCall();
    }
  };

  // Handle screen share with error handling
  const handleScreenShare = async () => {
    try {
      await toggleScreenShare();
    } catch (error) {
      console.error('❌ CallControls: Screen share failed:', error);
    }
  };

  // Render a single control button
  const renderButton = (icon, label, onClick, isActive, isDestructive = false) => (
    <Box
      key={label}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 0.5
      }}
    >
      <Tooltip title={label}>
        <IconButton
          onClick={onClick}
          sx={{
            width: buttonSize,
            height: buttonSize,
            backgroundColor: isDestructive
              ? 'error.main'
              : isActive
              ? 'primary.main'
              : 'rgba(255,255,255,0.1)',
            color: 'white',
            '&:hover': {
              backgroundColor: isDestructive
                ? 'error.dark'
                : isActive
                ? 'primary.dark'
                : 'rgba(255,255,255,0.2)',
            },
          }}
        >
          {React.cloneElement(icon, { fontSize: iconSize })}
        </IconButton>
      </Tooltip>
      {showLabels && (
        <Typography
          variant="caption"
          color="white"
          sx={{ fontSize: size === 'small' ? '0.65rem' : '0.75rem' }}
        >
          {label}
        </Typography>
      )}
    </Box>
  );

  const controls = [
    {
      icon: isAudioEnabled ? <MicIcon /> : <MicOffIcon />,
      label: isAudioEnabled ? 'Mute' : 'Unmute',
      onClick: toggleAudio,
      isActive: !isAudioEnabled,
      isDestructive: !isAudioEnabled
    },
    {
      icon: isVideoEnabled ? <VideocamIcon /> : <VideocamOffIcon />,
      label: isVideoEnabled ? 'Turn off camera' : 'Turn on camera',
      onClick: toggleVideo,
      isActive: !isVideoEnabled,
      isDestructive: !isVideoEnabled
    },
    {
      icon: isScreenSharing ? <StopScreenShareIcon /> : <ScreenShareIcon />,
      label: isScreenSharing ? 'Stop sharing' : 'Share screen',
      onClick: handleScreenShare,
      isActive: isScreenSharing,
      isDestructive: false
    },
    {
      icon: <CallEndIcon />,
      label: 'End call',
      onClick: handleEndCall,
      isActive: false,
      isDestructive: true
    }
  ];

  return (
    <Stack
      direction={orientation === 'horizontal' ? 'row' : 'column'}
      spacing={2}
      alignItems="center"
      justifyContent="center"
      {...props}
    >
      {controls.map((control) =>
        renderButton(
          control.icon,
          control.label,
          control.onClick,
          control.isActive,
          control.isDestructive
        )
      )}
    </Stack>
  );
};

export default CallControls;
