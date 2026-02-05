import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import WebRTCService from '../services/WebRTCService';
import CallService from '../services/CallService';

const CallContext = createContext();

export const useCall = () => {
  const context = useContext(CallContext);
  if (!context) {
    throw new Error('useCall must be used within a CallProvider');
  }
  return context;
};

export const CallProvider = ({ children, socketManager, user, turnConfig }) => {
  // WebRTC Service instance
  const webrtcServiceRef = useRef(null);

  // Call state
  const [currentCall, setCurrentCall] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [isCallActive, setIsCallActive] = useState(false);
  const [isRinging, setIsRinging] = useState(false);
  const [callHistory, setCallHistory] = useState([]);
  const [callStats, setCallStats] = useState(null);
  const [waitingCalls, setWaitingCalls] = useState([]); // Queue of incoming calls while in active call

  // Media state
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);

  // Connection state
  const [connectionState, setConnectionState] = useState(null);
  const [iceConnectionState, setIceConnectionState] = useState(null);

  // Initialize WebRTC Service
  useEffect(() => {
    if (!socketManager || !user) {
      console.log('⏳ CallContext: Waiting for socket manager and user...', {
        hasSocketManager: !!socketManager,
        hasUser: !!user
      });
      return;
    }

    // Wait for socket to exist (connection state handled internally by socket.io)
    if (!socketManager.socket) {
      console.log('⏳ CallContext: Waiting for socket instance...');
      return;
    }

    // Wait for TURN config (required for WebRTC)
    if (!turnConfig) {
      console.log('⏳ CallContext: Waiting for TURN config...');
      return;
    }

    const initializeWebRTC = async () => {
      try {
        console.log('🔧 CallContext: Initializing WebRTC service...', {
          userId: user.id,
          hasTurnConfig: !!turnConfig,
          socketConnected: socketManager.connected
        });

        // Create WebRTC service instance
        const webrtcService = new WebRTCService(turnConfig);
        webrtcServiceRef.current = webrtcService;

        // Initialize with socket
        await webrtcService.initialize(socketManager.socket, user.id);

        // Set up event listeners
        setupWebRTCListeners(webrtcService);

        console.log('✅ CallContext: WebRTC service initialized successfully');
      } catch (error) {
        console.error('❌ CallContext: Failed to initialize WebRTC:', error);
        // Clear ref on failure
        webrtcServiceRef.current = null;
      }
    };

    initializeWebRTC();

    return () => {
      if (webrtcServiceRef.current) {
        console.log('🧹 CallContext: Cleaning up WebRTC service');
        webrtcServiceRef.current.destroy();
        webrtcServiceRef.current = null;
      }
    };
  }, [socketManager, socketManager?.socket, socketManager?.connected, user, user?.id, turnConfig]);

  // Set up WebRTC event listeners
  const setupWebRTCListeners = (webrtcService) => {
    // Incoming call
    webrtcService.addEventListener('incoming-call', (event) => {
      console.log('📞 CallContext: Incoming call:', event.detail);

      const newIncomingCall = {
        callId: event.detail.callId,
        caller: {
          id: event.detail.callerId,
          name: event.detail.callerName,
          role: event.detail.callerRole,
          relationship: event.detail.callerRelationship
        },
        offer: event.detail.offer,
        receivedAt: Date.now()
      };

      // Check for duplicate: if we already have an incoming call with this callId, ignore it
      setIncomingCall(prev => {
        if (prev && prev.callId === newIncomingCall.callId) {
          console.log('⚠️ CallContext: Ignoring duplicate incoming call:', newIncomingCall.callId);
          return prev; // Keep the existing one, ignore the duplicate
        }

        // If already in active call on THIS device, add to waiting queue
        if (isCallActive && currentCall) {
          console.log('📞 CallContext: Already in call, adding to waiting queue');
          setWaitingCalls(prevWaiting => {
            // Check if this call is already in the waiting queue
            if (prevWaiting.some(c => c.callId === newIncomingCall.callId)) {
              console.log('⚠️ CallContext: Call already in waiting queue, ignoring duplicate');
              return prevWaiting;
            }
            return [...prevWaiting, newIncomingCall];
          });
          return prev; // Don't change the incoming call state
        } else {
          // Normal flow - show full incoming call modal
          setIsRinging(true);
          return newIncomingCall;
        }
      });
    });

    // Incoming call cancelled (answered on another device)
    webrtcService.addEventListener('incoming-call-cancelled', (event) => {
      console.log('🚫 CallContext: Incoming call cancelled:', event.detail);

      const { callId, reason } = event.detail;

      // Clear incoming call if it matches
      setIncomingCall(prev => {
        if (prev?.callId === callId) {
          console.log(`🚫 CallContext: Clearing incoming call ${callId} (${reason})`);
          setIsRinging(false);
          return null;
        }
        return prev;
      });

      // Also remove from waiting queue if present
      setWaitingCalls(prev => prev.filter(call => call.callId !== callId));
    });

    // Call started
    webrtcService.addEventListener('call-started', (event) => {
      console.log('📞 CallContext: Call started:', event.detail);
      setCurrentCall({
        callId: event.detail.callId,
        participant: {
          id: event.detail.remoteUserId,
          name: event.detail.remoteUserName || event.detail.callerName || event.detail.participantName || 'Remote User',
          role: event.detail.remoteUserRole || event.detail.participantRole || event.detail.callerRole || null
        },
        direction: 'outgoing',
        status: 'connecting',
        startTime: new Date()
      });
      setLocalStream(event.detail.localStream);
      setIsCallActive(true);
    });

    // Call answered
    webrtcService.addEventListener('call-answered', (event) => {
      console.log('✅ CallContext: Call answered:', event.detail);
      setCurrentCall(prev => ({
        ...prev,
        status: 'connecting'
      }));
      setLocalStream(event.detail.localStream);
      setIsCallActive(true);
      setIsRinging(false);
      setIncomingCall(null);
    });

    // Remote stream received
    webrtcService.addEventListener('remote-stream', (event) => {
      console.log('🎥 CallContext: Remote stream received');
      setRemoteStream(event.detail.stream);
    });

    // Connection established
    webrtcService.addEventListener('connection-established', () => {
      console.log('✅ CallContext: Connection established');
      setCurrentCall(prev => ({
        ...prev,
        status: 'connected'
      }));
      setConnectionState('connected');
    });

    // Call connected
    webrtcService.addEventListener('call-connected', () => {
      console.log('✅ CallContext: Call connected');
      setIceConnectionState('connected');
    });

    // Call ended
    webrtcService.addEventListener('call-ended', () => {
      console.log('📴 CallContext: Call ended');
      handleCallCleanup();
    });

    // Call rejected
    webrtcService.addEventListener('call-rejected', () => {
      console.log('❌ CallContext: Call rejected');
      handleCallCleanup();
    });

    // Connection failed
    webrtcService.addEventListener('connection-failed', (event) => {
      console.error('❌ CallContext: Connection failed:', event.detail);
      handleCallCleanup();
    });

    // Screen share started
    webrtcService.addEventListener('screen-share-started', () => {
      console.log('🖥️ CallContext: Screen share started');
      setIsScreenSharing(true);
    });

    // Screen share stopped
    webrtcService.addEventListener('screen-share-stopped', () => {
      console.log('🖥️ CallContext: Screen share stopped');
      setIsScreenSharing(false);
    });
  };

  // Handle call cleanup
  const handleCallCleanup = useCallback(() => {
    setCurrentCall(null);
    setIncomingCall(null);
    setIsCallActive(false);
    setIsRinging(false);
    setLocalStream(null);
    setRemoteStream(null);
    setIsAudioEnabled(true);
    setIsVideoEnabled(true);
    setIsScreenSharing(false);
    setConnectionState(null);
    setIceConnectionState(null);

    // Refresh call history
    if (user?.id) {
      loadCallHistory(user.id);
    }
  }, [user]);

  // Initiate call
  const initiateCall = useCallback(async (userId, userName, userRole) => {
    if (!webrtcServiceRef.current) {
      console.error('❌ CallContext: WebRTC service not initialized');
      return { success: false, error: 'WebRTC service not initialized' };
    }

    try {
      console.log(`📞 CallContext: Initiating call to ${userName} (${userRole})`);

      // Generate call ID
      const callId = `call_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      webrtcServiceRef.current.setCallId(callId);

      // Start call
      const result = await webrtcServiceRef.current.startCall(userId, userName, userRole);

      if (result.success) {
        console.log('✅ CallContext: Call initiated successfully');
      }

      return result;
    } catch (error) {
      console.error('❌ CallContext: Failed to initiate call:', error);
      return { success: false, error: error.message };
    }
  }, []);

  // Accept call
  const acceptCall = useCallback(async () => {
    if (!webrtcServiceRef.current || !incomingCall) {
      console.error('❌ CallContext: Cannot accept call');
      return { success: false, error: 'No incoming call' };
    }

    try {
      console.log('✅ CallContext: Accepting call');

      const result = await webrtcServiceRef.current.answerCall(incomingCall);

      if (result.success) {
        setCurrentCall({
          callId: incomingCall.callId,
          participant: incomingCall.caller,
          direction: 'incoming',
          status: 'connecting',
          startTime: new Date()
        });
        // Clear incoming call state to close the modal
        setIncomingCall(null);
        setIsRinging(false);
        setIsCallActive(true);
        console.log('✅ CallContext: Call accepted successfully');
      }

      return result;
    } catch (error) {
      console.error('❌ CallContext: Failed to accept call:', error);
      return { success: false, error: error.message };
    }
  }, [incomingCall]);

  // Reject call
  const rejectCall = useCallback(() => {
    if (!webrtcServiceRef.current || !incomingCall) {
      console.error('❌ CallContext: Cannot reject call');
      return;
    }

    console.log('❌ CallContext: Rejecting call');
    webrtcServiceRef.current.rejectCall(incomingCall.callId, incomingCall.caller.id);
    setIncomingCall(null);
    setIsRinging(false);
  }, [incomingCall]);

  // End call
  const endCall = useCallback(() => {
    if (!webrtcServiceRef.current) {
      console.error('❌ CallContext: Cannot end call');
      return;
    }

    console.log('📴 CallContext: Ending call');
    webrtcServiceRef.current.endCall();
  }, []);

  // Toggle audio
  const toggleAudio = useCallback(() => {
    if (!webrtcServiceRef.current) return;

    const newState = webrtcServiceRef.current.toggleAudio();
    setIsAudioEnabled(newState);
    console.log('🎤 CallContext: Audio toggled:', newState);
  }, []);

  // Toggle video
  const toggleVideo = useCallback(async () => {
    if (!webrtcServiceRef.current) return;

    const newState = await webrtcServiceRef.current.toggleVideo();
    setIsVideoEnabled(newState);
    console.log('🎥 CallContext: Video toggled:', newState);
  }, []);

  // Toggle screen share
  const toggleScreenShare = useCallback(async () => {
    if (!webrtcServiceRef.current) return;

    try {
      if (isScreenSharing) {
        await webrtcServiceRef.current.stopScreenShare();
      } else {
        await webrtcServiceRef.current.startScreenShare();
      }
    } catch (error) {
      console.error('❌ CallContext: Screen share toggle failed:', error);
      throw error;
    }
  }, [isScreenSharing]);

  // Load call history
  const loadCallHistory = useCallback(async (adminId) => {
    try {
      console.log('📋 CallContext: Loading call history...');
      const result = await CallService.getCallLogs(adminId, { limit: 50 });

      if (result.success) {
        setCallHistory(result.calls);
        console.log(`✅ CallContext: Loaded ${result.calls.length} calls`);
      }
    } catch (error) {
      console.error('❌ CallContext: Failed to load call history:', error);
    }
  }, []);

  // Load call statistics
  const loadCallStats = useCallback(async (adminId) => {
    try {
      console.log('📊 CallContext: Loading call statistics...');
      const result = await CallService.getCallStatistics(adminId);

      if (result.success) {
        setCallStats(result.statistics);
        console.log('✅ CallContext: Call statistics loaded');
      }
    } catch (error) {
      console.error('❌ CallContext: Failed to load call statistics:', error);
    }
  }, []);

  // Load call history and stats on mount
  useEffect(() => {
    if (user?.id) {
      loadCallHistory(user.id);
      loadCallStats(user.id);
    }
  }, [user, loadCallHistory, loadCallStats]);

  // Switch to waiting call (end current, accept new)
  const switchToWaitingCall = useCallback(async (waitingCallId) => {
    if (!webrtcServiceRef.current) return;

    console.log(`🔄 CallContext: Switching to waiting call ${waitingCallId}`);

    // Find the waiting call
    const waitingCall = waitingCalls.find(c => c.callId === waitingCallId);
    if (!waitingCall) {
      console.error('❌ CallContext: Waiting call not found');
      return;
    }

    // End current call first
    endCall();

    // Remove from waiting queue
    setWaitingCalls(prev => prev.filter(c => c.callId !== waitingCallId));

    // Set as incoming call and accept after brief delay for cleanup
    setTimeout(async () => {
      setIncomingCall(waitingCall);
      setIsRinging(true);

      // Auto-accept the call
      setTimeout(async () => {
        try {
          await acceptCall();
        } catch (error) {
          console.error('❌ CallContext: Failed to auto-accept waiting call:', error);
        }
      }, 300);
    }, 500);
  }, [waitingCalls, endCall, acceptCall]);

  // Decline waiting call
  const declineWaitingCall = useCallback((waitingCallId) => {
    const waitingCall = waitingCalls.find(c => c.callId === waitingCallId);

    if (waitingCall && webrtcServiceRef.current) {
      console.log(`❌ CallContext: Declining waiting call ${waitingCallId}`);
      webrtcServiceRef.current.rejectCall(waitingCall.callId, waitingCall.caller.id);
    }

    setWaitingCalls(prev => prev.filter(c => c.callId !== waitingCallId));
  }, [waitingCalls]);

  const value = {
    // Call state
    currentCall,
    incomingCall,
    isCallActive,
    isRinging,
    callHistory,
    callStats,
    waitingCalls, // NEW: Queue of incoming calls while in active call

    // Media state
    localStream,
    remoteStream,
    isAudioEnabled,
    isVideoEnabled,
    isScreenSharing,

    // Connection state
    connectionState,
    iceConnectionState,

    // Actions
    initiateCall,
    acceptCall,
    rejectCall,
    endCall,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    loadCallHistory: () => loadCallHistory(user?.id),
    loadCallStats: () => loadCallStats(user?.id),
    switchToWaitingCall, // NEW: Switch from current call to waiting call
    declineWaitingCall,  // NEW: Decline a waiting call

    // WebRTC service (for advanced usage)
    webrtcService: webrtcServiceRef.current
  };

  return <CallContext.Provider value={value}>{children}</CallContext.Provider>;
};
