import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  Box,
  Typography,
  Avatar,
  Button,
  Stack,
  IconButton
} from '@mui/material';
import {
  Phone as PhoneIcon,
  PhoneDisabled as PhoneDisabledIcon,
  Videocam as VideocamIcon
} from '@mui/icons-material';
import { useCall } from '../../contexts/CallContext';

const IncomingCallModal = () => {
  const { incomingCall, isRinging, acceptCall, rejectCall } = useCall();
  const [isAccepting, setIsAccepting] = useState(false);

  // Reset accepting state when a new call comes in
  useEffect(() => {
    if (incomingCall) {
      setIsAccepting(false);
      console.log('🔄 IncomingCallModal: Reset accepting state for new call');
    }
  }, [incomingCall?.callId]); // Reset when callId changes

  // Auto-dismiss after 30 seconds
  useEffect(() => {
    if (isRinging && incomingCall) {
      const timer = setTimeout(() => {
        console.log('⏰ IncomingCallModal: Auto-rejecting call after 30 seconds');
        rejectCall();
      }, 30000);

      return () => clearTimeout(timer);
    }
  }, [isRinging, incomingCall, rejectCall]);

  const handleAccept = async () => {
    setIsAccepting(true);

    try {
      console.log('✅ IncomingCallModal: Accepting call');
      const result = await acceptCall();

      if (!result.success) {
        console.error('❌ IncomingCallModal: Failed to accept call:', result.error);
        setIsAccepting(false);
      }
      // Don't set isAccepting to false on success - modal will close
    } catch (error) {
      console.error('❌ IncomingCallModal: Error accepting call:', error);
      setIsAccepting(false);
    }
  };

  const handleReject = () => {
    console.log('❌ IncomingCallModal: Rejecting call');
    rejectCall();
  };

  if (!isRinging || !incomingCall) {
    return null;
  }

  const caller = incomingCall.caller;

  return (
    <Dialog
      open={isRinging}
      onClose={handleReject}
      maxWidth="sm"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 4,
          backgroundColor: 'background.paper',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
        }
      }}
    >
      <DialogContent sx={{ p: 4 }}>
        <Stack spacing={3} alignItems="center">
          {/* Animated video icon */}
          <Box
            sx={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Box
              sx={{
                position: 'absolute',
                width: 80,
                height: 80,
                borderRadius: '50%',
                backgroundColor: 'primary.main',
                opacity: 0.2,
                animation: 'pulse 1.5s ease-in-out infinite',
                '@keyframes pulse': {
                  '0%': {
                    transform: 'scale(1)',
                    opacity: 0.2,
                  },
                  '50%': {
                    transform: 'scale(1.2)',
                    opacity: 0.1,
                  },
                  '100%': {
                    transform: 'scale(1)',
                    opacity: 0.2,
                  },
                },
              }}
            />
            <VideocamIcon
              sx={{
                fontSize: 48,
                color: 'primary.main',
                zIndex: 1,
              }}
            />
          </Box>

          {/* Caller info */}
          <Stack spacing={1} alignItems="center">
            <Typography variant="h6" fontWeight="500">
              Incoming Call
            </Typography>
            <Avatar
              sx={{
                width: 80,
                height: 80,
                bgcolor: 'primary.main',
                fontSize: '2rem',
              }}
            >
              {(caller.name || 'U').charAt(0).toUpperCase()}
            </Avatar>
            <Typography variant="h5" fontWeight="600">
              {caller.name || 'Unknown User'}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {caller.role ? caller.role.charAt(0).toUpperCase() + caller.role.slice(1) : 'User'}
            </Typography>
            {incomingCall.caller.relationship && (
              <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                ({incomingCall.caller.relationship})
              </Typography>
            )}
          </Stack>

          {/* Action buttons */}
          <Stack direction="row" spacing={3} sx={{ mt: 2 }}>
            {/* Reject button */}
            <Box textAlign="center">
              <IconButton
                onClick={handleReject}
                disabled={isAccepting}
                sx={{
                  width: 64,
                  height: 64,
                  backgroundColor: 'error.main',
                  color: 'white',
                  '&:hover': {
                    backgroundColor: 'error.dark',
                  },
                  '&:disabled': {
                    backgroundColor: 'error.light',
                    color: 'white',
                    opacity: 0.5,
                  },
                }}
              >
                <PhoneDisabledIcon fontSize="large" />
              </IconButton>
              <Typography variant="caption" display="block" sx={{ mt: 1 }}>
                Reject
              </Typography>
            </Box>

            {/* Accept button */}
            <Box textAlign="center">
              <IconButton
                onClick={handleAccept}
                disabled={isAccepting}
                sx={{
                  width: 64,
                  height: 64,
                  backgroundColor: 'success.main',
                  color: 'white',
                  '&:hover': {
                    backgroundColor: 'success.dark',
                  },
                  '&:disabled': {
                    backgroundColor: 'success.light',
                    color: 'white',
                    opacity: 0.5,
                  },
                }}
              >
                {isAccepting ? (
                  <Box
                    sx={{
                      width: 24,
                      height: 24,
                      border: '3px solid white',
                      borderTopColor: 'transparent',
                      borderRadius: '50%',
                      animation: 'spin 1s linear infinite',
                      '@keyframes spin': {
                        '0%': { transform: 'rotate(0deg)' },
                        '100%': { transform: 'rotate(360deg)' },
                      },
                    }}
                  />
                ) : (
                  <PhoneIcon fontSize="large" />
                )}
              </IconButton>
              <Typography variant="caption" display="block" sx={{ mt: 1 }}>
                {isAccepting ? 'Connecting...' : 'Accept'}
              </Typography>
            </Box>
          </Stack>
        </Stack>
      </DialogContent>
    </Dialog>
  );
};

export default IncomingCallModal;
