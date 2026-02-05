import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Box,
  Paper,
  Typography,
  Avatar,
  Stack,
  IconButton,
  Tooltip,
  Chip
} from '@mui/material';
import {
  Mic as MicIcon,
  MicOff as MicOffIcon,
  Videocam as VideocamIcon,
  VideocamOff as VideocamOffIcon,
  CallEnd as CallEndIcon,
  Fullscreen as FullscreenIcon,
  FullscreenExit as FullscreenExitIcon
} from '@mui/icons-material';
import { useCall } from '../../contexts/CallContext';

const ActiveCallInterface = () => {
  const {
    currentCall,
    isCallActive,
    localStream,
    remoteStream,
    isAudioEnabled,
    isVideoEnabled,
    connectionState,
    iceConnectionState,
    endCall,
    toggleAudio,
    toggleVideo
  } = useCall();

  const localVideoRef = useRef(null);
  const [callDuration, setCallDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isRemoteVideoPlaying, setIsRemoteVideoPlaying] = useState(false);

  // Use callback ref to handle video element creation
  const remoteVideoRef = useRef(null);
  const setRemoteVideoRef = useCallback((element) => {
    if (element && remoteStream) {
      console.log('🎬 ActiveCallInterface: Video element mounted, attaching stream immediately');
      remoteVideoRef.current = element;

      // Attach stream immediately
      element.srcObject = remoteStream;
      element.volume = 1.0;

      element.play().then(() => {
        console.log('✅ ActiveCallInterface: Remote video playing (callback ref)');
        setIsRemoteVideoPlaying(true);
      }).catch(err => {
        console.error('❌ ActiveCallInterface: Failed to play (callback ref):', err);
        element.muted = true;
        element.play().then(() => {
          console.log('⚠️ ActiveCallInterface: Playing muted (callback ref)');
          setTimeout(() => {
            element.muted = false;
            console.log('🔊 ActiveCallInterface: Unmuted (callback ref)');
          }, 100);
        });
      });
    }
  }, [remoteStream]);

  // Set up local video stream
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
      console.log('🎥 ActiveCallInterface: Local stream attached');
    }
  }, [localStream]);

  // Set up remote video stream - with retry logic
  useEffect(() => {
    const attachRemoteStream = async () => {
      if (!remoteVideoRef.current || !remoteStream) {
        console.log('⏳ ActiveCallInterface: Waiting for video element or stream...', {
          hasVideoElement: !!remoteVideoRef.current,
          hasStream: !!remoteStream
        });
        return;
      }

      console.log('🎥 ActiveCallInterface: Attaching remote stream:', {
        streamId: remoteStream.id,
        audioTracks: remoteStream.getAudioTracks().length,
        videoTracks: remoteStream.getVideoTracks().length,
        audioTrackEnabled: remoteStream.getAudioTracks()[0]?.enabled,
        videoTrackEnabled: remoteStream.getVideoTracks()[0]?.enabled,
      });

      // Force clear any existing stream first
      if (remoteVideoRef.current.srcObject) {
        console.log('🧹 ActiveCallInterface: Clearing old stream');
        remoteVideoRef.current.srcObject = null;
      }

      // Small delay to ensure cleanup
      await new Promise(resolve => setTimeout(resolve, 50));

      remoteVideoRef.current.srcObject = remoteStream;
      remoteVideoRef.current.volume = 1.0;

      // Try to play
      try {
        await remoteVideoRef.current.play();
        console.log('✅ ActiveCallInterface: Remote video playing', {
          paused: remoteVideoRef.current.paused,
          volume: remoteVideoRef.current.volume,
          muted: remoteVideoRef.current.muted,
          readyState: remoteVideoRef.current.readyState
        });
        setIsRemoteVideoPlaying(true);
      } catch (err) {
        console.error('❌ ActiveCallInterface: Failed to play remote video:', err);
        // Try to play muted as fallback
        try {
          remoteVideoRef.current.muted = true;
          await remoteVideoRef.current.play();
          console.log('⚠️ ActiveCallInterface: Playing muted as fallback');

          // Unmute after a brief moment
          setTimeout(() => {
            if (remoteVideoRef.current) {
              remoteVideoRef.current.muted = false;
              console.log('🔊 ActiveCallInterface: Unmuted remote video');
            }
          }, 100);
        } catch (mutedErr) {
          console.error('❌ ActiveCallInterface: Failed to play even when muted:', mutedErr);
        }
      }
    };

    attachRemoteStream();
  }, [remoteStream]);


  // Call duration timer
  useEffect(() => {
    if (!isCallActive || !currentCall) {
      setCallDuration(0);
      return;
    }

    const startTime = currentCall.startTime || new Date();
    const interval = setInterval(() => {
      const now = new Date();
      const duration = Math.floor((now - startTime) / 1000);
      setCallDuration(duration);
    }, 1000);

    return () => clearInterval(interval);
  }, [isCallActive, currentCall]);

  // Auto-hide controls after 3 seconds of inactivity
  useEffect(() => {
    if (isCallActive) {
      setShowControls(true);
    }
  }, [isCallActive]);

  // Handle fullscreen toggle
  const handleFullscreen = () => {
    if (!isFullscreen) {
      document.documentElement.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  // Format call duration
  const formatDuration = (seconds) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Get connection status
  const getConnectionStatus = () => {
    if (iceConnectionState === 'connected' || iceConnectionState === 'completed') {
      return { text: 'Connected', color: 'success' };
    }
    if (iceConnectionState === 'checking' || connectionState === 'connecting') {
      return { text: 'Connecting...', color: 'warning' };
    }
    if (iceConnectionState === 'disconnected') {
      return { text: 'Reconnecting...', color: 'warning' };
    }
    if (iceConnectionState === 'failed') {
      return { text: 'Connection Failed', color: 'error' };
    }
    return { text: 'Initializing...', color: 'default' };
  };

  if (!isCallActive || !currentCall) {
    return null;
  }

  const participant = currentCall.participant;
  const connectionStatus = getConnectionStatus();

  return (
    <Box
      sx={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: '#000',
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Top bar - Participant info and status */}
      <Box
        sx={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          p: 2,
          background: 'linear-gradient(to bottom, rgba(0,0,0,0.7), transparent)',
          zIndex: 2,
          opacity: showControls ? 1 : 0,
          transition: 'opacity 0.3s ease',
        }}
      >
        <Stack direction="row" alignItems="center" spacing={2}>
          <Avatar
            sx={{
              width: 40,
              height: 40,
              bgcolor: 'primary.main',
            }}
          >
            {(participant?.name || 'U').charAt(0).toUpperCase()}
          </Avatar>
          <Box flex={1}>
            <Typography variant="subtitle1" color="white" fontWeight="500">
              {participant?.name || 'Unknown User'}
            </Typography>
            {participant?.role && (
              <Typography variant="caption" color="rgba(255,255,255,0.7)" display="block">
                {participant.role}
              </Typography>
            )}
            <Stack direction="row" spacing={1} alignItems="center">
              <Chip
                label={connectionStatus.text}
                color={connectionStatus.color}
                size="small"
                sx={{ height: 20 }}
              />
              <Typography variant="caption" color="rgba(255,255,255,0.7)">
                {formatDuration(callDuration)}
              </Typography>
            </Stack>
          </Box>
          <Tooltip title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}>
            <IconButton onClick={handleFullscreen} sx={{ color: 'white' }}>
              {isFullscreen ? <FullscreenExitIcon /> : <FullscreenIcon />}
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>

      {/* Remote video - Main display */}
      <Box
        sx={{
          position: 'relative',
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {remoteStream ? (
          <video
            key={remoteStream.id} // Force re-render when stream changes
            ref={setRemoteVideoRef}
            autoPlay
            playsInline
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
            }}
          />
        ) : (
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 2,
            }}
          >
            <Avatar
              sx={{
                width: 120,
                height: 120,
                bgcolor: 'primary.main',
                fontSize: '3rem',
              }}
            >
              {(participant?.name || 'U').charAt(0).toUpperCase()}
            </Avatar>
            <Typography variant="h6" color="white">
              {connectionStatus.text}
            </Typography>
          </Box>
        )}

        {/* Local video - Picture in Picture */}
        <Paper
          elevation={8}
          sx={{
            position: 'absolute',
            bottom: 100,
            right: 20,
            width: 240,
            height: 180,
            borderRadius: 2,
            overflow: 'hidden',
            backgroundColor: '#1a1a1a',
            border: '2px solid rgba(255,255,255,0.2)',
            opacity: showControls ? 1 : 0.3,
            transition: 'opacity 0.3s ease',
            zIndex: 1,
          }}
        >
          {localStream ? (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: 'scaleX(-1)', // Mirror local video
              }}
            />
          ) : (
            <Box
              sx={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Avatar
                sx={{
                  width: 60,
                  height: 60,
                  bgcolor: 'primary.main',
                }}
              >
                A
              </Avatar>
            </Box>
          )}

          {/* Video off indicator */}
          {!isVideoEnabled && (
            <Box
              sx={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(0,0,0,0.8)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <VideocamOffIcon sx={{ color: 'white', fontSize: 40 }} />
            </Box>
          )}
        </Paper>
      </Box>

      {/* Bottom controls */}
      <Box
        sx={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          p: 3,
          background: 'linear-gradient(to top, rgba(0,0,0,0.8), transparent)',
          zIndex: 2,
          opacity: showControls ? 1 : 0,
          transition: 'opacity 0.3s ease',
        }}
      >
        <Stack
          direction="row"
          spacing={2}
          justifyContent="center"
          alignItems="center"
        >
          {/* Microphone toggle */}
          <Tooltip title={isAudioEnabled ? 'Mute' : 'Unmute'}>
            <IconButton
              onClick={toggleAudio}
              sx={{
                width: 56,
                height: 56,
                backgroundColor: isAudioEnabled ? 'rgba(255,255,255,0.1)' : 'error.main',
                color: 'white',
                '&:hover': {
                  backgroundColor: isAudioEnabled ? 'rgba(255,255,255,0.2)' : 'error.dark',
                },
              }}
            >
              {isAudioEnabled ? <MicIcon /> : <MicOffIcon />}
            </IconButton>
          </Tooltip>

          {/* Video toggle */}
          <Tooltip title={isVideoEnabled ? 'Turn off camera' : 'Turn on camera'}>
            <IconButton
              onClick={toggleVideo}
              sx={{
                width: 56,
                height: 56,
                backgroundColor: isVideoEnabled ? 'rgba(255,255,255,0.1)' : 'error.main',
                color: 'white',
                '&:hover': {
                  backgroundColor: isVideoEnabled ? 'rgba(255,255,255,0.2)' : 'error.dark',
                },
              }}
            >
              {isVideoEnabled ? <VideocamIcon /> : <VideocamOffIcon />}
            </IconButton>
          </Tooltip>

          {/* End call button */}
          <Tooltip title="End call">
            <IconButton
              onClick={endCall}
              sx={{
                width: 56,
                height: 56,
                backgroundColor: 'error.main',
                color: 'white',
                '&:hover': {
                  backgroundColor: 'error.dark',
                },
              }}
            >
              <CallEndIcon />
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>
    </Box>
  );
};

export default ActiveCallInterface;
