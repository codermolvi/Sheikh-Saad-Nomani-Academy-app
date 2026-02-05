import React, { useState } from 'react';
import { IconButton, Tooltip, CircularProgress } from '@mui/material';
import { Phone as PhoneIcon } from '@mui/icons-material';
import { useCall } from '../../contexts/CallContext';

const CallButton = ({ user, size = 'medium', disabled = false, ...props }) => {
  const { initiateCall, isCallActive } = useCall();
  const [isInitiating, setIsInitiating] = useState(false);

  const handleCallClick = async (e) => {
    e.stopPropagation(); // Prevent row click if in table

    if (!user || isCallActive || disabled) {
      return;
    }

    setIsInitiating(true);

    try {
      console.log(`📞 CallButton: Initiating call to ${user.name || user.email}...`);

      const result = await initiateCall(
        user.id,
        user.name || user.email,
        user.role
      );

      if (!result.success) {
        console.error('❌ CallButton: Failed to initiate call:', result.error);
        // You could show a toast notification here
      }
    } catch (error) {
      console.error('❌ CallButton: Error initiating call:', error);
    } finally {
      setIsInitiating(false);
    }
  };

  // Determine if button should be disabled
  const isDisabled = disabled || isCallActive || !user?.isOnline || isInitiating;

  // Tooltip text
  let tooltipText = 'Call';
  if (isCallActive) {
    tooltipText = 'Already in a call';
  } else if (!user?.isOnline) {
    tooltipText = 'User is offline';
  } else if (isInitiating) {
    tooltipText = 'Connecting...';
  }

  return (
    <Tooltip title={tooltipText}>
      <span>
        <IconButton
          onClick={handleCallClick}
          disabled={isDisabled}
          size={size}
          sx={{
            color: isDisabled ? 'text.disabled' : 'success.main',
            '&:hover': {
              backgroundColor: isDisabled ? 'transparent' : 'success.light',
              opacity: isDisabled ? 0.5 : 0.1,
            }
          }}
          {...props}
        >
          {isInitiating ? (
            <CircularProgress size={size === 'small' ? 16 : 24} />
          ) : (
            <PhoneIcon fontSize={size} />
          )}
        </IconButton>
      </span>
    </Tooltip>
  );
};

export default CallButton;
