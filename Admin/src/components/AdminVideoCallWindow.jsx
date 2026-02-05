import React, { useState, useEffect, useRef } from 'react';
import {
  Box,
  Paper,
  Typography,
  IconButton,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  Chip,
  Avatar,
  Tooltip,
  useTheme,
  alpha,
} from '@mui/material';
import {
  Mic as MicIcon,
  MicOff as MicOffIcon,
  Videocam as VideocamIcon,
  VideocamOff as VideocamOffIcon,
  VolumeUp as VolumeUpIcon,
  VolumeOff as VolumeOffIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
  Warning as WarningIcon,
  Close as CloseIcon,
} from '@mui/icons-material';

function AdminVideoCallWindow({ callData, mode, socketManager, onCallEnd, turnConfig = null }) {
  const theme = useTheme();
  const localVideoRef = useRef(null);
  const teacherVideoRef = useRef(null);
  const recipientVideoRef = useRef(null); // Student or Parent
  const teacherPeerConnectionRef = useRef(null);
  const recipientPeerConnectionRef = useRef(null); // Student or Parent

  const [isConnected, setIsConnected] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [teacherStream, setTeacherStream] = useState(null);
  const [recipientStream, setRecipientStream] = useState(null); // Student or Parent
  const [recipientType, setRecipientType] = useState(() => {
    // Initialize recipientType immediately based on callData
    if (callData?.parent) return 'parent';
    if (callData?.student) return 'student';
    return null;
  }); // 'student' or 'parent'
  const [recipientName, setRecipientName] = useState(() => {
    // Initialize recipientName immediately based on callData
    return callData?.parent?.name || callData?.student?.name || '';
  }); // Display name
  const [isObserverMode, setIsObserverMode] = useState(mode === 'observer');
  const [isMuted, setIsMuted] = useState(isObserverMode); // Start muted in observer mode
  const [isVideoOff, setIsVideoOff] = useState(isObserverMode); // Start camera off in observer mode
  const [connectionError, setConnectionError] = useState(null);
  const [teacherDisconnected, setTeacherDisconnected] = useState(false);
  const [recipientDisconnected, setRecipientDisconnected] = useState(false);

  useEffect(() => {
    if (!socketManager?.socket || !callData) return;

    initializeCall();

    // Listen for call-ended events to auto-close observer window
    const handleCallEnded = (data) => {
      console.log('👩‍💼 Admin: Call ended event received:', data);
      if (data.callId === callData.callId || data.callId === callData.id) {
        console.log('👩‍💼 Admin: Closing observer window - call ended');
        cleanup();
        if (onCallEnd) onCallEnd();
      }
    };

    const handleCallTerminated = (data) => {
      console.log('👩‍💼 Admin: Call terminated event received:', data);
      if (data.callId === callData.callId || data.callId === callData.id) {
        console.log('👩‍💼 Admin: Closing observer window - call terminated');
        cleanup();
        if (onCallEnd) onCallEnd();
      }
    };

    const handleAdminCallEnded = (data) => {
      console.log('👩‍💼 Admin: Admin call ended event received:', data);
      if (data.callId === callData.callId || data.callId === callData.id) {
        console.log('👩‍💼 Admin: Closing observer window - admin call ended');
        cleanup();
        if (onCallEnd) onCallEnd();
      }
    };

    const handleWebRTCCallEnd = (data) => {
      console.log('👩‍💼 Admin: WebRTC call end event received:', data);
      // This event might come from teacher/student directly
      if (data.callId === callData.callId || data.callId === callData.id) {
        console.log('👩‍💼 Admin: Closing observer window - WebRTC call ended');
        cleanup();
        if (onCallEnd) onCallEnd();
      }
    };

    // Subscribe to call end events
    socketManager.socket.on('call-ended', handleCallEnded);
    socketManager.socket.on('call-terminated', handleCallTerminated);
    socketManager.socket.on('admin-call-ended', handleAdminCallEnded);
    socketManager.socket.on('webrtc-call-end', handleWebRTCCallEnd);

    return () => {
      cleanup();
      // Unsubscribe from call end events
      socketManager.socket.off('call-ended', handleCallEnded);
      socketManager.socket.off('call-terminated', handleCallTerminated);
      socketManager.socket.off('admin-call-ended', handleAdminCallEnded);
      socketManager.socket.off('webrtc-call-end', handleWebRTCCallEnd);
    };
  }, [callData, socketManager, onCallEnd]);

  // Auto-close when both participants disconnect
  useEffect(() => {
    if (teacherDisconnected && recipientDisconnected) {
      console.log('👩‍💼 Admin: Both participants disconnected - closing observer window');
      cleanup();
      if (onCallEnd) onCallEnd();
    }
  }, [teacherDisconnected, recipientDisconnected, onCallEnd]);

  const connectToParticipants = async () => {
    try {
      console.log('👩‍💼 Admin: Creating WebRTC connections to participants');
      console.log('👩‍💼 Admin: Call data received:', callData);
      console.log('👩‍💼 Admin: Socket manager userId:', socketManager?.userId);

      // Determine recipient type (student or parent)
      const isParentCall = !!callData.parent;
      const isStudentCall = !!callData.student;

      if (!isParentCall && !isStudentCall) {
        console.error('❌ Admin: No student or parent found in call data', callData);
        setConnectionError('Unable to identify call recipient (student or parent)');
        return;
      }

      const recipientData = isParentCall ? callData.parent : callData.student;
      const type = isParentCall ? 'parent' : 'student';
      setRecipientType(type);
      setRecipientName(recipientData?.name || 'Unknown');

      // Get participant info from server call structure
      const teacherId = callData.teacher?.id;
      const teacherSocketId = callData.teacher?.socketId || teacherId;
      const recipientId = recipientData?.id;
      const recipientSocketId = recipientData?.socketId || recipientId;

      console.log(`👩‍💼 Admin: Participant IDs - Teacher: ${teacherId}, ${type}: ${recipientId}`);
      console.log(`👩‍💼 Admin: Participant socket IDs - Teacher: ${teacherSocketId}, ${type}: ${recipientSocketId}`);

      if (!teacherSocketId || !recipientSocketId) {
        console.error('❌ Admin: Missing participant IDs', { teacherId, recipientId, callData });
        setConnectionError('Unable to identify call participants');
        return;
      }

      // Build RTC config from TURN server configuration
      const rtcConfig = {
        iceServers: turnConfig ? [
          {
            urls: turnConfig.urls || [],
            username: turnConfig.username,
            credential: turnConfig.credential
          }
        ] : [],
        iceCandidatePoolSize: 10,
        iceTransportPolicy: 'relay'
      };

      console.log('👩‍💼 Admin: Using TURN config:', turnConfig);
      console.log('👩‍💼 Admin: RTC config:', rtcConfig);

      // Create Teacher connection
      console.log('🔄 Admin: Creating Teacher connection...');
      await createTeacherConnection({
        participantId: teacherId,
        targetSocketId: teacherSocketId,
        rtcConfig
      });

      // Create Recipient (Student or Parent) connection
      console.log(`🔄 Admin: Creating ${type} connection...`);
      await createRecipientConnection({
        participantId: recipientId,
        targetSocketId: recipientSocketId,
        recipientType: type,
        rtcConfig
      });
      
    } catch (error) {
      console.error('❌ Admin: Failed to connect to participants:', error);
      setConnectionError('Failed to establish connection with call participants');
    }
  };

  const createTeacherConnection = async ({ participantId, targetSocketId, rtcConfig }) => {
    const teacherPC = new RTCPeerConnection(rtcConfig);
    teacherPeerConnectionRef.current = teacherPC;

    // Add local stream if in intervention mode
    if (localStream && !isObserverMode) {
      localStream.getTracks().forEach(track => {
        teacherPC.addTrack(track, localStream);
      });
    }

    // Handle Teacher's video stream
    teacherPC.ontrack = (event) => {
      console.log('👩‍💼 Admin: Received Teacher stream');
      const [stream] = event.streams;
      console.log('👩‍💼 Admin: Teacher stream details:', {
        id: stream.id,
        active: stream.active,
        videoTracks: stream.getVideoTracks().length,
        audioTracks: stream.getAudioTracks().length
      });
      setTeacherStream(stream);
      if (teacherVideoRef.current) {
        teacherVideoRef.current.srcObject = stream;
        console.log('✅ Admin: Teacher video element updated');
        
        // Add event listeners to check video playing status
        teacherVideoRef.current.onloadedmetadata = () => {
          console.log('📺 Admin: Teacher video metadata loaded');
          teacherVideoRef.current.play().catch(e => console.error('❌ Teacher video play failed:', e));
        };
        
        teacherVideoRef.current.onplay = () => console.log('▶️ Admin: Teacher video started playing');
        teacherVideoRef.current.onerror = (e) => console.error('❌ Teacher video error:', e);
      } else {
        console.log('❌ Admin: Teacher video ref not available');
      }
    };

    // Handle ICE candidates for Teacher
    teacherPC.onicecandidate = (event) => {
      if (event.candidate) {
        const adminId = socketManager.userId || socketManager.socket?.id || 'admin';
        socketManager.socket.emit('admin-ice-candidate', {
          targetId: targetSocketId,
          adminId: adminId,
          sourceId: adminId,
          callId: callData.callId,
          candidate: event.candidate
        });
      }
    };

    teacherPC.oniceconnectionstatechange = () => {
      console.log('👩‍💼 Teacher connection state:', teacherPC.iceConnectionState);
      if (teacherPC.iceConnectionState === 'connected') {
        setIsConnected(true);
        setTeacherDisconnected(false);
      } else if (['disconnected', 'failed', 'closed'].includes(teacherPC.iceConnectionState)) {
        console.log('👩‍💼 Admin: Teacher disconnected');
        setTeacherDisconnected(true);
      }
    };

    // Create offer to Teacher
    const offer = await teacherPC.createOffer({ offerToReceiveVideo: true, offerToReceiveAudio: true });
    await teacherPC.setLocalDescription(offer);
    
    const adminId = socketManager.userId || socketManager.socket?.id || 'admin';
    
    console.log('📡 Admin: Sending WebRTC offer to Teacher:', {
      adminId: adminId,
      targetId: targetSocketId,
      callId: callData.callId,
      hasOffer: !!offer
    });
    
    socketManager.socket.emit('admin-webrtc-offer', {
      adminId: adminId,
      targetId: targetSocketId,
      offer: offer,
      callId: callData.callId
    });
  };

  const createRecipientConnection = async ({ participantId, targetSocketId, recipientType, rtcConfig }) => {
    const recipientPC = new RTCPeerConnection(rtcConfig);
    recipientPeerConnectionRef.current = recipientPC;

    // Add local stream if in intervention mode
    if (localStream && !isObserverMode) {
      localStream.getTracks().forEach(track => {
        recipientPC.addTrack(track, localStream);
      });
    }

    // Handle Recipient's (Student/Parent) video stream
    recipientPC.ontrack = (event) => {
      console.log(`👩‍💼 Admin: Received ${recipientType} stream`);
      const [stream] = event.streams;
      console.log(`👩‍💼 Admin: ${recipientType} stream details:`, {
        id: stream.id,
        active: stream.active,
        videoTracks: stream.getVideoTracks().length,
        audioTracks: stream.getAudioTracks().length
      });
      setRecipientStream(stream);
      if (recipientVideoRef.current) {
        recipientVideoRef.current.srcObject = stream;
        console.log(`✅ Admin: ${recipientType} video element updated`);

        // Add event listeners to check video playing status
        recipientVideoRef.current.onloadedmetadata = () => {
          console.log(`📺 Admin: ${recipientType} video metadata loaded`);
          recipientVideoRef.current.play().catch(e => console.error(`❌ ${recipientType} video play failed:`, e));
        };

        recipientVideoRef.current.onplay = () => console.log(`▶️ Admin: ${recipientType} video started playing`);
        recipientVideoRef.current.onerror = (e) => console.error(`❌ ${recipientType} video error:`, e);
      } else {
        console.log(`❌ Admin: ${recipientType} video ref not available`);
      }
    };

    // Handle ICE candidates for Recipient
    recipientPC.onicecandidate = (event) => {
      if (event.candidate) {
        const adminId = socketManager.userId || socketManager.socket?.id || 'admin';
        socketManager.socket.emit('admin-ice-candidate', {
          targetId: targetSocketId,
          adminId: adminId,
          sourceId: adminId,
          callId: callData.callId,
          candidate: event.candidate
        });
      }
    };

    recipientPC.oniceconnectionstatechange = () => {
      console.log(`👩‍💼 ${recipientType} connection state:`, recipientPC.iceConnectionState);
      if (recipientPC.iceConnectionState === 'connected') {
        setIsConnected(true);
        setRecipientDisconnected(false);
      } else if (['disconnected', 'failed', 'closed'].includes(recipientPC.iceConnectionState)) {
        console.log(`👩‍💼 Admin: ${recipientType} disconnected`);
        setRecipientDisconnected(true);
      }
    };

    // Create offer to Recipient
    const offer = await recipientPC.createOffer({ offerToReceiveVideo: true, offerToReceiveAudio: true });
    await recipientPC.setLocalDescription(offer);

    const adminId = socketManager.userId || socketManager.socket?.id || 'admin';

    console.log(`📡 Admin: Sending WebRTC offer to ${recipientType}:`, {
      adminId: adminId,
      targetId: targetSocketId,
      callId: callData.callId,
      hasOffer: !!offer
    });

    socketManager.socket.emit('admin-webrtc-offer', {
      adminId: adminId,
      targetId: targetSocketId,
      offer: offer,
      callId: callData.callId
    });
  };

  const initializeCall = async () => {
    try {
      console.log('👩‍💼 Admin initializing call join:', callData);

      // Get user media only if intervention mode
      if (!isObserverMode) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        setLocalStream(stream);
        
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } else {
        console.log('👁️ Admin: Observer mode - no local media needed');
      }

      // WebRTC connections are now handled by connectToParticipants()

      // Create connections to both Teacher and Student
      await connectToParticipants();

      // Listen for WebRTC answers from Teacher/Recipient
      const handleWebRTCAnswer = (answerData) => {
        try {
          console.log('👩‍💼 Admin: Received WebRTC answer from:', answerData.targetId);
          console.log('👩‍💼 Admin: Answer data:', answerData);

          // Determine which peer connection to use based on the target
          const teacherSocketId = callData.teacher?.socketId || callData.teacher?.id;
          const recipientData = callData.student || callData.parent;
          const recipientSocketId = recipientData?.socketId || recipientData?.id;
          const sourceId = answerData.sourceId || answerData.participantId || answerData.targetId;

          console.log('👩‍💼 Admin: Matching source socket:', sourceId, 'vs Teacher:', teacherSocketId, 'Recipient:', recipientSocketId);

          if (sourceId === teacherSocketId && teacherPeerConnectionRef.current) {
            console.log('✅ Admin: Setting Teacher answer');
            teacherPeerConnectionRef.current.setRemoteDescription(answerData.answer);
          } else if (sourceId === recipientSocketId && recipientPeerConnectionRef.current) {
            console.log(`✅ Admin: Setting ${recipientType} answer`);
            recipientPeerConnectionRef.current.setRemoteDescription(answerData.answer);
          } else {
            console.log('⚠️ Admin: No matching peer connection for targetId:', answerData.targetId);
          }
        } catch (error) {
          console.error('👩‍💼 Admin WebRTC answer error:', error);
        }
      };

      const handleICECandidate = (candidateData) => {
        try {
          console.log('👩‍💼 Admin: Received ICE candidate from:', candidateData.targetId);

          // Determine which peer connection to use
          const teacherSocketId = callData.teacher?.socketId || callData.teacher?.id;
          const recipientData = callData.student || callData.parent;
          const recipientSocketId = recipientData?.socketId || recipientData?.id;
          const sourceId = candidateData.sourceId || candidateData.participantId || candidateData.targetId;

          if (sourceId === teacherSocketId && teacherPeerConnectionRef.current) {
            const pc = teacherPeerConnectionRef.current;
            if (pc.remoteDescription) {
              pc.addIceCandidate(new RTCIceCandidate(candidateData.candidate));
            } else {
              console.log('📦 Admin: Skipping ICE candidate for Teacher (no remote description yet)');
            }
          } else if (sourceId === recipientSocketId && recipientPeerConnectionRef.current) {
            const pc = recipientPeerConnectionRef.current;
            if (pc.remoteDescription) {
              pc.addIceCandidate(new RTCIceCandidate(candidateData.candidate));
            } else {
              console.log(`📦 Admin: Skipping ICE candidate for ${recipientType} (no remote description yet)`);
            }
          }
        } catch (error) {
          console.error('👩‍💼 Admin ICE candidate error:', error);
        }
      };

      // Register WebRTC event handlers  
      socketManager.socket.on('admin-webrtc-answer', handleWebRTCAnswer);
      socketManager.socket.on('admin-ice-candidate', handleICECandidate);

      // The call join request was already sent when admin clicked join
      // This component is opened after join approval
      console.log('👩‍💼 Admin video call window initialized for call:', callData.callId);

    } catch (error) {
      console.error('👩‍💼 Admin call initialization error:', error);
      setConnectionError('Failed to initialize call connection');
    }
  };


  const cleanup = () => {
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
    }

    if (teacherPeerConnectionRef.current) {
      teacherPeerConnectionRef.current.close();
      teacherPeerConnectionRef.current = null;
    }

    if (recipientPeerConnectionRef.current) {
      recipientPeerConnectionRef.current.close();
      recipientPeerConnectionRef.current = null;
    }

    // Remove WebRTC event listeners
    if (socketManager?.socket) {
      socketManager.socket.off('admin-webrtc-answer');
      socketManager.socket.off('admin-ice-candidate');
    }
  };

  const toggleMute = () => {
    if (localStream && !isObserverMode) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMuted(!audioTrack.enabled);
      }
    }
  };

  const toggleVideo = () => {
    if (localStream && !isObserverMode) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsVideoOff(!videoTrack.enabled);
      }
    }
  };

  const switchToInterventionMode = async () => {
    setIsObserverMode(false);
    setIsMuted(false);
    setIsVideoOff(false);

    try {
      // Get user media for intervention
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      setLocalStream(stream);

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      // Add admin stream to existing peer connections
      if (teacherPeerConnectionRef.current) {
        stream.getTracks().forEach(track => {
          teacherPeerConnectionRef.current.addTrack(track, stream);
        });
      }

      if (recipientPeerConnectionRef.current) {
        stream.getTracks().forEach(track => {
          recipientPeerConnectionRef.current.addTrack(track, stream);
        });
      }

      console.log('✅ Admin switched to intervention mode');
    } catch (error) {
      console.error('❌ Failed to switch to intervention mode:', error);
      setConnectionError('Failed to access camera/microphone for intervention');
    }
  };

  const endCall = () => {
    cleanup();
    if (onCallEnd) onCallEnd();
  };

  return (
    <Dialog 
      open={true} 
      fullScreen
      onClose={endCall}
    >
      <DialogTitle>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Typography variant="h6">
              Admin Monitoring: {callData?.teacher?.name || 'Teacher'} → {recipientName || (callData?.student?.name || callData?.parent?.name || 'Recipient')}
            </Typography>
            <Chip
              label={isObserverMode ? 'Observer Mode' : 'Intervention Mode'}
              color={isObserverMode ? 'primary' : 'warning'}
              icon={isObserverMode ? <VisibilityIcon /> : <WarningIcon />}
            />
          </Box>

          <Box>
            <Chip
              label={isConnected ? 'Connected' : 'Connecting...'}
              color={isConnected ? 'success' : 'default'}
              size="small"
            />
          </Box>
        </Box>
      </DialogTitle>

      <DialogContent sx={{ p: 0, position: 'relative' }}>
        {connectionError && (
          <Alert severity="error" sx={{ m: 2 }}>
            {connectionError}
          </Alert>
        )}

        {/* Video Display */}
        <Box sx={{ 
          height: '70vh', 
          backgroundColor: '#000', 
          position: 'relative',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center'
        }}>
          {/* Teacher and Student Video Streams */}
          <Box sx={{ 
            display: 'flex', 
            width: '100%', 
            height: '100%',
            gap: 1
          }}>
            {/* Teacher Video */}
            <Box sx={{ 
              position: 'relative',
              flex: 1,
              backgroundColor: theme.palette.grey[900],
              borderRadius: 1,
              overflow: 'hidden'
            }}>
              <video
                ref={teacherVideoRef}
                autoPlay
                playsInline
                controls
                muted={false}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  backgroundColor: '#333'
                }}
              />
              <Chip
                label="Teacher"
                size="small"
                sx={{
                  position: 'absolute',
                  bottom: 4,
                  left: 4,
                  backgroundColor: theme.palette.primary.main,
                  color: 'white',
                }}
              />
              {!teacherStream && (
                <Box sx={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  color: 'white',
                  textAlign: 'center'
                }}>
                  <VideocamOffIcon sx={{ fontSize: 48, mb: 1 }} />
                  <Typography variant="body2">Connecting to Teacher...</Typography>
                </Box>
              )}
            </Box>

            {/* Recipient Video (Student or Parent) */}
            <Box sx={{
              position: 'relative',
              flex: 1,
              backgroundColor: theme.palette.grey[900],
              borderRadius: 1,
              overflow: 'hidden'
            }}>
              <video
                ref={recipientVideoRef}
                autoPlay
                playsInline
                controls
                muted={false}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  backgroundColor: '#333'
                }}
              />
              <Chip
                label={recipientType === 'parent' || callData?.parent ? 'Parent' : 'Student'}
                size="small"
                sx={{
                  position: 'absolute',
                  bottom: 4,
                  left: 4,
                  backgroundColor: theme.palette.secondary.main,
                  color: 'white',
                }}
              />
              {!recipientStream && (
                <Box sx={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  color: 'white',
                  textAlign: 'center'
                }}>
                  <VideocamOffIcon sx={{ fontSize: 48, mb: 1 }} />
                  <Typography variant="body2">
                    Connecting to {recipientType === 'parent' || callData?.parent ? 'Parent' : 'Student'}...
                  </Typography>
                </Box>
              )}
            </Box>
          </Box>

          {/* Admin Local Video (Only in intervention mode) */}
          {!isObserverMode && (
            <Box
              sx={{
                position: 'absolute',
                top: 16,
                right: 16,
                width: 200,
                height: 150,
                backgroundColor: '#333',
                borderRadius: 1,
                border: `2px solid ${theme.palette.warning.main}`,
                overflow: 'hidden',
              }}
            >
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                }}
              />
              <Chip
                label="Admin"
                size="small"
                sx={{
                  position: 'absolute',
                  bottom: 4,
                  left: 4,
                  backgroundColor: theme.palette.warning.main,
                  color: 'white',
                }}
              />
            </Box>
          )}

          {/* Observer Mode Indicator */}
          {isObserverMode && (
            <Box
              sx={{
                position: 'absolute',
                top: 16,
                right: 16,
                padding: 1,
                backgroundColor: alpha(theme.palette.primary.main, 0.9),
                borderRadius: 1,
                color: 'white',
              }}
            >
              <Typography variant="caption">
                👁️ Silent Observer Mode
              </Typography>
            </Box>
          )}
        </Box>
      </DialogContent>

      <DialogActions sx={{ p: 2, justifyContent: 'flex-end' }}>
        {/* Call Controls */}
        <Box sx={{ display: 'flex', gap: 1 }}>
          {!isObserverMode && (
            <>
              <IconButton
                onClick={toggleMute}
                color={isMuted ? 'error' : 'primary'}
                sx={{ 
                  backgroundColor: alpha(theme.palette.background.paper, 0.9),
                  '&:hover': { backgroundColor: alpha(theme.palette.background.paper, 0.7) }
                }}
              >
                {isMuted ? <MicOffIcon /> : <MicIcon />}
              </IconButton>

              <IconButton
                onClick={toggleVideo}
                color={isVideoOff ? 'error' : 'primary'}
                sx={{ 
                  backgroundColor: alpha(theme.palette.background.paper, 0.9),
                  '&:hover': { backgroundColor: alpha(theme.palette.background.paper, 0.7) }
                }}
              >
                {isVideoOff ? <VideocamOffIcon /> : <VideocamIcon />}
              </IconButton>
            </>
          )}

          <Tooltip title="Exit Observer Mode" arrow>
            <IconButton
              onClick={endCall}
              sx={{
                backgroundColor: alpha(theme.palette.error.main, 0.9),
                color: 'white',
                '&:hover': { backgroundColor: theme.palette.error.main }
              }}
            >
              <CloseIcon />
            </IconButton>
          </Tooltip>
        </Box>
      </DialogActions>
    </Dialog>
  );
}

export default AdminVideoCallWindow;
