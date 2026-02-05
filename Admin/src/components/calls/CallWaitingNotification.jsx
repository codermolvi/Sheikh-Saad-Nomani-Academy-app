import React from 'react';
import {
  Box,
  Paper,
  Typography,
  Avatar,
  Button,
  Stack,
  IconButton,
  Slide,
  Chip
} from '@mui/material';
import {
  Phone as PhoneIcon,
  PhoneDisabled as PhoneDisabledIcon,
  Close as CloseIcon
} from '@mui/icons-material';
import { useCall } from '../../contexts/CallContext';

/**
 * CallWaitingNotification
 *
 * Small popup notification (not full-screen modal) that appears when:
 * - Admin is already in an active call on THIS device
 * - A new incoming call arrives
 *
 * Shows:
 * - Current call participant info
 * - New caller info
 * - Options: "End & Accept" or "Decline"
 */
const CallWaitingNotification = () => {
  const {
    currentCall,
    waitingCalls,
    switchToWaitingCall,
    declineWaitingCall
  } = useCall();

  // Only show if there are waiting calls and we're in an active call
  if (!currentCall || !waitingCalls || waitingCalls.length === 0) {
    return null;
  }

  // Show the most recent waiting call
  const waitingCall = waitingCalls[waitingCalls.length - 1];

  const handleSwitchCall = () => {
    switchToWaitingCall(waitingCall.callId);
  };

  const handleDecline = () => {
    declineWaitingCall(waitingCall.callId);
  };

  return (
    <Slide direction="left" in={true} mountOnEnter unmountOnExit>
      <Paper
        elevation={8}
        sx={{
          position: 'fixed',
          top: 80,
          right: 20,
          width: 360,
          maxWidth: 'calc(100vw - 40px)',
          backgroundColor: 'background.paper',
          borderRadius: 3,
          overflow: 'hidden',
          zIndex: 10000,
          border: '2px solid',
          borderColor: 'primary.main',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
        }}
      >
        {/* Header */}
        <Box
          sx={{
            backgroundColor: 'primary.main',
            px: 2,
            py: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Typography variant="subtitle2" color="white" fontWeight={600}>
            Incoming Call
          </Typography>
          {waitingCalls.length > 1 && (
            <Chip
              label={`+${waitingCalls.length - 1} more`}
              size="small"
              sx={{
                height: 20,
                backgroundColor: 'rgba(255,255,255,0.2)',
                color: 'white',
                fontSize: '0.7rem',
              }}
            />
          )}
        </Box>

        {/* Content */}
        <Box sx={{ p: 2 }}>
          {/* Current call info */}
          <Box
            sx={{
              mb: 2,
              pb: 2,
              borderBottom: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
              Currently in call with:
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Avatar
                sx={{
                  width: 32,
                  height: 32,
                  bgcolor: 'grey.400',
                  fontSize: '0.9rem',
                }}
              >
                {(currentCall.participant?.name || 'U').charAt(0).toUpperCase()}
              </Avatar>
              <Box>
                <Typography variant="body2" fontWeight={500}>
                  {currentCall.participant?.name || 'Unknown User'}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {currentCall.participant?.role || 'User'}
                </Typography>
              </Box>
            </Box>
          </Box>

          {/* New caller info */}
          <Box sx={{ mb: 2 }}>
            <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
              New caller:
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Avatar
                sx={{
                  width: 40,
                  height: 40,
                  bgcolor: 'primary.main',
                  fontSize: '1.1rem',
                  // Pulsing animation
                  animation: 'pulse 1.5s ease-in-out infinite',
                  '@keyframes pulse': {
                    '0%': {
                      boxShadow: '0 0 0 0 rgba(25, 118, 210, 0.7)',
                    },
                    '70%': {
                      boxShadow: '0 0 0 10px rgba(25, 118, 210, 0)',
                    },
                    '100%': {
                      boxShadow: '0 0 0 0 rgba(25, 118, 210, 0)',
                    },
                  },
                }}
              >
                {(waitingCall.caller?.name || 'U').charAt(0).toUpperCase()}
              </Avatar>
              <Box>
                <Typography variant="body1" fontWeight={600}>
                  {waitingCall.caller?.name || 'Unknown User'}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {waitingCall.caller?.role ?
                    waitingCall.caller.role.charAt(0).toUpperCase() + waitingCall.caller.role.slice(1)
                    : 'User'}
                </Typography>
              </Box>
            </Box>
          </Box>

          {/* Action buttons */}
          <Stack direction="row" spacing={1}>
            <Button
              fullWidth
              variant="outlined"
              color="error"
              startIcon={<PhoneDisabledIcon />}
              onClick={handleDecline}
              sx={{
                borderRadius: 2,
                textTransform: 'none',
                fontWeight: 600,
              }}
            >
              Decline
            </Button>
            <Button
              fullWidth
              variant="contained"
              color="success"
              startIcon={<PhoneIcon />}
              onClick={handleSwitchCall}
              sx={{
                borderRadius: 2,
                textTransform: 'none',
                fontWeight: 600,
                boxShadow: '0 4px 12px rgba(46, 125, 50, 0.3)',
              }}
            >
              End & Accept
            </Button>
          </Stack>

          {/* Info message */}
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{
              mt: 1.5,
              display: 'block',
              textAlign: 'center',
              fontSize: '0.7rem',
            }}
          >
            Your current call will end when you accept this call
          </Typography>
        </Box>
      </Paper>
    </Slide>
  );
};

export default CallWaitingNotification;
