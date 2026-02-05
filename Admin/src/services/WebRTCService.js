class WebRTCService extends EventTarget {
  constructor(turnServerConfig = null) {
    super();

    this.rtcConfig = {
      iceServers: [],
      iceCandidatePoolSize: 10,
      iceTransportPolicy: 'relay'
    };

    // Configure TURN server if provided (will be set from Firestore config)
    if (turnServerConfig) {
      this.configureTurnServer(turnServerConfig);
    } else {
      console.warn('⚠️ Admin: No TURN server configured yet - waiting for Firestore config');
    }

    this.peerConnection = null;
    this.localStream = null;
    this.remoteStream = null;
    this.isInCall = false;
    this.isCaller = false;
    this.callId = null;
    this.remoteUserId = null;
    this.socket = null;
    this.userId = null; // Store user ID for proper routing
    this.isAudioEnabled = true;
    this.isVideoEnabled = true;
    this.connectionRetries = 0;
    this.maxRetries = 10; // Increased from 1 to 10 for better resilience with poor connections
    this.isEnding = false;
    this.isScreenSharing = false;
    this.screenStream = null;
    this.failureTimeoutId = null;
    this.pendingIceCandidates = [];
    this.hasRemoteDescription = false;
    this.localStreamRequest = null;

    // Call duration tracking
    this.callStartTime = null;
    this.apiClient = null; // Will be set externally
  }

  configureTurnServer(config) {
    if (!config) {
      console.warn('⚠️ Admin: No TURN config provided, keeping existing configuration');
      return;
    }

    const normalized = this.normalizeTurnConfig(config);
    const { urls, host, port, username, credential } = normalized;

    if (!urls.length) {
      console.warn('⚠️ Admin: TURN config missing URLs, keeping existing configuration');
      return;
    }

    this.rtcConfig = {
      iceServers: [
        {
          urls,
          username,
          credential
        }
      ],
      iceCandidatePoolSize: 10,
      iceTransportPolicy: 'relay',
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
      sdpSemantics: 'unified-plan',
      iceConnectionReceiveTimeout: 30000,
      iceInactiveTimeout: 30000,
      continualGatheringPolicy: 'gather_continually'
    };

    console.log('✅ Admin: TURN server configured:', {
      host,
      port,
      username,
      urls,
      iceTransportPolicy: this.rtcConfig.iceTransportPolicy,
      mode: 'TURN relay only (no direct P2P or STUN)'
    });
  }

  normalizeTurnConfig(config) {
    const port = config.port || 3478;
    let urls = [];

    if (Array.isArray(config.urls) && config.urls.length > 0) {
      urls = config.urls;
    } else if (typeof config.urls === 'string') {
      urls = [config.urls];
    }

    if (urls.length === 0 && config.host) {
      urls = [
        `turn:${config.host}:${port}`,
        `turn:${config.host}:${port}?transport=tcp`
      ];
    }

    return {
      host: config.host || null,
      port,
      username: config.username,
      credential: config.credential,
      urls
    };
  }

  async initialize(socket, userId = null) {
    this.socket = socket;
    this.userId = userId || socket.userData?.userId;

    // Clean up any existing streams before initializing
    await this.releaseLocalStream();

    this.setupSocketListeners();
    console.log('🔧 Admin WebRTC Service initialized with userId:', this.userId);
  }

  setApiClient(apiClient) {
    this.apiClient = apiClient;
  }

  setCallId(callId) {
    this.callId = callId;
    console.log('🆔 Admin WebRTC Service: Call ID set to:', callId);
  }

  async trackCallDuration() {
    if (!this.callStartTime || !this.callId) {
      console.log('⚠️ Admin: Cannot track call duration: missing data', {
        hasCallStartTime: !!this.callStartTime,
        hasCallId: !!this.callId
      });
      return;
    }

    await this.trackCallDurationWithData(this.callId, this.callStartTime);
  }

  async trackCallDurationWithData(callId, callStartTime) {
    if (!callStartTime || !callId) {
      console.log('⚠️ Admin: Cannot track call duration: missing data', {
        hasCallStartTime: !!callStartTime,
        hasCallId: !!callId
      });
      return;
    }

    try {
      const callEndTime = new Date();
      const duration = Math.floor((callEndTime - callStartTime) / 1000); // in seconds

      console.log(`📊 Admin: Calculated call duration: ${duration} seconds for call ${callId}`);

      if (duration >= 1) { // Track calls longer than 1 second
        // Import CallService dynamically to avoid circular imports
        const { default: CallService } = await import('./CallService');

        // Update the call duration in Firebase
        const result = await CallService.updateCallDuration(callId, duration);

        if (result.success) {
          console.log('✅ Admin: Call duration updated in Firebase successfully');
        } else if (result.silent) {
          // Silent error - call document doesn't exist (backend didn't create it)
          // This is expected for some calls, so just log as warning
          console.log('⚠️ Admin: Call duration not tracked - backend call document not found');
        } else {
          console.error('❌ Admin: Failed to update call duration:', result.error);
        }
      } else {
        console.log('⚠️ Admin: Call too short to track (< 1 second)');
      }
    } catch (error) {
      console.error('❌ Admin: Failed to track call duration:', error);
    }
  }

  setupSocketListeners() {
    if (!this.socket) return;

    // Remove all existing listeners first to prevent duplicates
    this.socket.off('webrtc-offer');
    this.socket.off('webrtc-answer');
    this.socket.off('webrtc-ice-candidate');
    this.socket.off('webrtc-call-end');
    this.socket.off('webrtc-call-rejected');
    this.socket.off('webrtc-ice-restart-request');
    this.socket.off('incoming-call-cancelled');

    console.log('🔧 Admin: Setting up socket listeners (cleaned up duplicates)');

    this.socket.on('webrtc-offer', async (data) => {
      console.log('📞 Admin: Received call offer:', data);
      if (data?.iceRestart) {
        await this.handleIceRestartOffer(data);
      } else {
        this.dispatchEvent(new CustomEvent('incoming-call', { detail: data }));
      }
    });

    this.socket.on('webrtc-answer', async (data) => {
      console.log('✅ Admin: Received call answer');
      await this.handleAnswer(data);
    });

    this.socket.on('webrtc-ice-candidate', async (data) => {
      await this.handleIceCandidate(data);
    });

    this.socket.on('webrtc-call-end', () => {
      console.log('📴 Admin: Call ended by remote');
      this.endCall(false);
    });

    this.socket.on('webrtc-call-rejected', (data) => {
      console.log('❌ Admin: Call rejected');
      this.dispatchEvent(new CustomEvent('call-rejected', { detail: data }));
      this.cleanup();
    });

    this.socket.on('webrtc-ice-restart-request', async (data = {}) => {
      console.log('♻️ Admin: ICE restart requested by remote peer', data);

      if (!this.peerConnection) {
        console.warn('⚠️ Admin: No active peer connection to restart');
        return;
      }

      if (!this.isCaller) {
        console.log('ℹ️ Admin: Not call initiator, cannot perform ICE restart');
        return;
      }

      try {
        await this.restartIce();
      } catch (error) {
        console.error('❌ Admin: Failed to restart ICE on request:', error);
      }
    });

    // Multi-device call cancellation
    this.socket.on('incoming-call-cancelled', (data) => {
      console.log('🚫 Admin: Incoming call cancelled:', {
        callId: data.callId,
        reason: data.reason,
        answeredBy: data.answeredBy
      });

      // Fire event to CallContext to clear incoming call UI
      this.dispatchEvent(new CustomEvent('incoming-call-cancelled', {
        detail: {
          callId: data.callId,
          reason: data.reason,
          answeredBy: data.answeredBy,
          answeredAt: data.answeredAt
        }
      }));
    });
  }

  async startCall(remoteUserId, remoteUserName, remoteUserRole = null) {
    try {
      console.log(`📞 Admin: Starting call to ${remoteUserName}...`);

      this.remoteUserId = remoteUserId;
      this.isCaller = true;
      this.callStartTime = new Date(); // Track call start time for duration

      // callId should be set externally via setCallId() method
      if (!this.callId) {
        this.callId = `call_${Date.now()}_${Math.random().toString(36).substring(7)}`;
        console.log('⚠️ Admin: Using fallback callId:', this.callId);
      }

      await this.getUserMedia();
      this.createPeerConnection();

      this.localStream.getTracks().forEach(track => {
        this.peerConnection.addTrack(track, this.localStream);
      });

      const offer = await this.peerConnection.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true
      });

      await this.peerConnection.setLocalDescription(offer);

      // Wait for ICE gathering to complete for better connectivity
      await this.waitForICEGathering();

      // Get current admin name from socket metadata (defaulting to 'Admin')
      const myName = this.socket.userData?.name || 'Admin';

      console.log('📡 Admin: Sending webrtc-offer with:', {
        callId: this.callId,
        recipientId: remoteUserId,
        recipientName: remoteUserName,
        callerId: this.userId || this.socket.userData?.userId,
        callerName: myName
      });

      this.socket.emit('webrtc-offer', {
        callId: this.callId,
        recipientId: remoteUserId,
        recipientName: remoteUserName,
        callerId: this.userId || this.socket.userData?.userId,
        callerName: myName,
        offer: this.peerConnection.localDescription // Use the final description with ICE candidates
      });

      this.isInCall = true;
      this.dispatchEvent(new CustomEvent('call-started', {
        detail: {
          callId: this.callId,
          remoteUserId,
          remoteUserName,
          remoteUserRole,
          localStream: this.localStream
        }
      }));

      return { success: true, callId: this.callId };

    } catch (error) {
      console.error('❌ Admin: Failed to start call:', error);
      this.cleanup();
      throw error;
    }
  }

  async answerCall(callData) {
    try {
      console.log('✅ Admin: Answering call with data:', {
        callId: callData.callId,
        callerId: callData.callerId,
        callerName: callData.callerName,
        hasOffer: !!callData.offer,
        callerKeys: Object.keys(callData.caller || {}),
        fullData: callData
      });

      this.callId = callData.callId;
      this.remoteUserId = callData.callerId || callData.caller?.id;
      this.remoteUserName = callData.callerName || callData.caller?.name; // Store for call tracking
      this.isCaller = false;
      this.callStartTime = new Date(); // Track call start time

      console.log('✅ Admin: Set call state:', {
        callId: this.callId,
        remoteUserId: this.remoteUserId,
        remoteUserName: this.remoteUserName
      });

      await this.getUserMedia();
      this.createPeerConnection();

      this.localStream.getTracks().forEach(track => {
        this.peerConnection.addTrack(track, this.localStream);
      });

      console.log('📡 Admin: About to set remote description (offer from Parent):', {
        hasOffer: !!callData.offer,
        offerType: callData.offer?.type,
        offerSdpLength: callData.offer?.sdp?.length,
        offerSdpPreview: callData.offer?.sdp?.substring(0, 200)
      });

      // Check if offer contains media tracks
      const sdp = callData.offer?.sdp || '';
      const hasAudio = sdp.includes('m=audio');
      const hasVideo = sdp.includes('m=video');
      const audioLines = sdp.split('\n').filter(line => line.startsWith('a=ssrc:') && line.includes('cname')).length;
      const videoTrackCount = (sdp.match(/a=ssrc-group:FID/g) || []).length;

      console.log('🔍 Admin: Analyzing Parent\'s offer SDP:', {
        hasAudio,
        hasVideo,
        audioLines,
        videoTrackCount,
        totalSdpLines: sdp.split('\n').length,
        fullSDP: sdp // Log full SDP to see what's missing
      });

      await this.peerConnection.setRemoteDescription(callData.offer);
      this.hasRemoteDescription = true;

      // Check transceiver directions after setting remote description
      const transceivers = this.peerConnection.getTransceivers();
      console.log('🔄 Admin: Transceiver directions after setRemoteDescription:',
        transceivers.map(t => ({
          mid: t.mid,
          kind: t.receiver?.track?.kind,
          direction: t.direction,
          currentDirection: t.currentDirection,
          stopped: t.stopped
        }))
      );

      console.log('✅ Admin: Remote description set successfully');

      // Process any queued ICE candidates after setting remote description
      if (this.pendingIceCandidates.length > 0) {
        console.log(`📦 Admin: Processing ${this.pendingIceCandidates.length} queued ICE candidates`);
        for (const candidate of this.pendingIceCandidates) {
          try {
            await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
            console.log('✅ Admin: Queued ICE candidate added successfully');
          } catch (error) {
            console.error('❌ Admin: Failed to add queued ICE candidate:', error);
          }
        }
        this.pendingIceCandidates = [];
      }

      const answer = await this.peerConnection.createAnswer();
      await this.peerConnection.setLocalDescription(answer);

      // Wait for ICE gathering to complete for better connectivity
      await this.waitForICEGathering();

      // Log what we're sending back in our answer
      const answerSdp = this.peerConnection.localDescription.sdp;
      const answerHasAudio = answerSdp.includes('m=audio');
      const answerHasVideo = answerSdp.includes('m=video');

      console.log('📡 Admin: Sending answer SDP to Parent:', {
        hasAudio: answerHasAudio,
        hasVideo: answerHasVideo,
        audioTracks: this.localStream.getAudioTracks().length,
        videoTracks: this.localStream.getVideoTracks().length,
        audioEnabled: this.localStream.getAudioTracks()[0]?.enabled,
        videoEnabled: this.localStream.getVideoTracks()[0]?.enabled,
        answerSdpPreview: answerSdp.substring(0, 300)
      });

      this.socket.emit('webrtc-answer', {
        callId: this.callId,
        recipientId: this.remoteUserId, // Use remoteUserId which has the fallback logic
        answer: {
          sdp: this.peerConnection.localDescription.sdp,
          type: this.peerConnection.localDescription.type
        } // Send in the same format as Parent expects
      });

      this.isInCall = true;
      this.dispatchEvent(new CustomEvent('call-answered', {
        detail: {
          callId: this.callId,
          localStream: this.localStream
        }
      }));

      return { success: true };

    } catch (error) {
      console.error('❌ Admin: Failed to answer call:', error);
      this.rejectCall(callData.callId, this.remoteUserId); // Use remoteUserId which has the fallback logic
      throw error;
    }
  }

  rejectCall(callId, callerId) {
    this.socket.emit('webrtc-call-rejected', {
      callId: callId,
      recipientId: callerId
    });
    this.cleanup();
  }

  endCall(sendSignal = true) {
    // Prevent multiple calls to endCall
    if (this.isEnding) {
      console.log('⚠️ Admin: endCall already in progress, skipping');
      return;
    }
    this.isEnding = true;

    console.log('📴 Admin: Ending WebRTC call', {
      callId: this.callId,
      hasCallStartTime: !!this.callStartTime,
      sendSignal
    });

    // Store call data BEFORE cleanup (since cleanup clears these values)
    const callId = this.callId;
    const callStartTime = this.callStartTime;
    const remoteUserId = this.remoteUserId;

    if (sendSignal && callId && remoteUserId) {
      this.socket.emit('webrtc-call-end', {
        callId: callId,
        recipientId: remoteUserId
      });
    }

    this.dispatchEvent(new CustomEvent('call-ended'));
    this.cleanup();

    // Track call duration AFTER cleanup using stored values
    // This prevents the "Invalid callId" error since cleanup clears this.callId
    if (callId && callStartTime) {
      this.trackCallDurationWithData(callId, callStartTime);
    } else {
      console.log('⏭️ Admin: Skipping call duration tracking (no callId or startTime)');
    }

    // Reset the ending flag after cleanup
    setTimeout(() => {
      this.isEnding = false;
    }, 100);
  }

  async getUserMedia() {
    try {
      console.log('🎥 Admin: Checking WebRTC support...');
      console.log('🎥 Admin: navigator.mediaDevices:', !!navigator.mediaDevices);
      console.log('🎥 Admin: navigator.mediaDevices.getUserMedia:', !!navigator.mediaDevices?.getUserMedia);

      // Enhanced browser support detection
      if (!navigator.mediaDevices) {
        throw new Error('MediaDevices API not available. This browser does not support WebRTC.');
      }

      if (!navigator.mediaDevices.getUserMedia) {
        throw new Error('getUserMedia is not available. Please use a modern browser like Chrome, Firefox, or Safari.');
      }

      if (this.localStreamRequest) {
        console.log('🎥 Admin: Awaiting existing media request');
        return await this.localStreamRequest;
      }

      if (this.localStream && this.isStreamActive(this.localStream)) {
        console.log('🎥 Admin: Reusing existing local stream');
        return this.localStream;
      }

      console.log('🎥 Admin: Requesting camera and microphone access...');

      // Build video constraints
      const videoConstraints = {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: 'user'
      };

      // Build audio constraints with aggressive DSP toggles for monitoring rooms
      const audioConstraints = {
        echoCancellation: { ideal: true },
        noiseSuppression: { ideal: true },
        autoGainControl: { ideal: true },
        voiceIsolation: { ideal: true },
        channelCount: { ideal: 1 },
        sampleRate: { ideal: 48000 },
        latency: { ideal: 0 },
        volume: { ideal: 1.0 },
        googEchoCancellation: true,
        googEchoCancellation2: true,
        googExperimentalEchoCancellation: true,
        googAutoGainControl: true,
        googExperimentalAutoGainControl: true,
        googNoiseSuppression: true,
        googExperimentalNoiseSuppression: true,
        googHighpassFilter: true,
        googBeamforming: true,
        googArrayGeometry: true,
        googAudioMirroring: false,
        mozEchoCancellation: true,
        mozNoiseSuppression: true,
        mozAutoGainControl: true,
        advanced: [
          { echoCancellation: true },
          { noiseSuppression: true },
          { autoGainControl: true },
          { voiceIsolation: true },
          { googEchoCancellation: true },
          { googEchoCancellation2: true },
          { googNoiseSuppression: true },
          { googAutoGainControl: true },
          { googHighpassFilter: true }
        ]
      };

      const preferredConstraints = {
        video: videoConstraints,
        audio: audioConstraints
      };

      console.log('🎥 Admin: Using constraints:', preferredConstraints);

      // Check if we're in Electron
      if (window.electronAPI) {
        console.log('🎥 Admin: Running in Electron, permissions should be granted automatically');
      }

      this.localStreamRequest = this.requestUserMedia(preferredConstraints);
      this.localStream = await this.localStreamRequest;
      console.log('✅ Admin: Camera and microphone access granted');
      console.log('✅ Admin: Stream tracks:', this.localStream.getTracks().map(t => `${t.kind}: ${t.label}`));
      return this.localStream;

    } catch (error) {
      console.error('❌ Admin: Failed to get user media:', error);
      console.error('❌ Admin: Error name:', error.name);
      console.error('❌ Admin: Error message:', error.message);

      // Special handling for OverconstrainedError - try with default devices
      if (error.name === 'OverconstrainedError') {
        console.warn('⚠️ Admin: Selected device constraints failed, trying with default devices...');
        try {
          const defaultConstraints = {
            video: {
              width: { ideal: 1280 },
              height: { ideal: 720 },
              facingMode: 'user'
            },
            audio: {
              echoCancellation: { ideal: true },
              noiseSuppression: { ideal: true },
              autoGainControl: { ideal: true },
              voiceIsolation: { ideal: true }
            }
          };

          this.localStreamRequest = this.requestUserMedia(defaultConstraints);
          this.localStream = await this.localStreamRequest;
          console.log('✅ Admin: Fallback to default devices successful');
          return this.localStream;
        } catch (fallbackError) {
          console.error('❌ Admin: Fallback to default devices also failed:', fallbackError);
          throw new Error('Camera constraints cannot be satisfied. Please check your device settings.');
        }
      }

      if (error.name === 'NotAllowedError') {
        throw new Error('Camera and microphone access denied. Please allow access and try again.');
      } else if (error.name === 'NotFoundError') {
        throw new Error('No camera or microphone found. Please check your devices.');
      } else if (error.name === 'NotReadableError') {
        throw new Error('Camera or microphone is already in use by another application. Please close other apps and try again.');
      } else {
        throw new Error(`Media access failed: ${error.message}`);
      }
    }
    finally {
      this.localStreamRequest = null;
    }
  }

  async requestUserMedia(constraints, retryCount = 0, maxRetries = 3) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (error) {
      if (error.name === 'NotReadableError' && retryCount < maxRetries) {
        const nextRetry = retryCount + 1;
        const waitTime = Math.min(1000 * Math.pow(2, retryCount), 3000); // Exponential backoff: 1s, 2s, 3s max

        console.warn(`⚠️ Admin: NotReadableError (attempt ${nextRetry}/${maxRetries}), waiting ${waitTime}ms before retry...`);

        await this.releaseLocalStream();
        await this.waitForHardwareReset(waitTime);

        // Try with simplified constraints on subsequent retries
        const fallbackConstraints = nextRetry >= 2 ? {
          video: true,
          audio: true
        } : constraints;

        if (nextRetry >= 2) {
          console.log('🎥 Admin: Using simplified constraints for retry');
        }

        return await this.requestUserMedia(fallbackConstraints, nextRetry, maxRetries);
      }

      throw error;
    }
  }

  isStreamActive(stream) {
    return stream?.getTracks().some(track => track.readyState === 'live');
  }

  async releaseLocalStream() {
    if (!this.localStream) return;

    console.log('🧹 Admin: Releasing existing local stream');

    try {
      this.localStream.getTracks().forEach(track => {
        if (track.readyState === 'live') {
          console.log(`🛑 Admin: Stopping ${track.kind} track:`, track.label);
          track.stop();
          // Force track to be null to help garbage collection
          track.enabled = false;
        }
      });

      // Remove all event listeners from the stream
      if (this.localStream.getTracks) {
        this.localStream.getTracks().forEach(track => {
          track.onended = null;
          track.onmute = null;
          track.onunmute = null;
        });
      }

      this.localStream = null;
      console.log('✅ Admin: Local stream released successfully');
    } catch (error) {
      console.error('❌ Admin: Error while releasing stream:', error);
      // Force null even on error
      this.localStream = null;
    }
  }

  async waitForHardwareReset(timeout = 1000) {
    console.log(`⏳ Admin: Waiting ${timeout}ms for hardware to fully release...`);
    await new Promise(resolve => setTimeout(resolve, timeout));
  }

  createPeerConnection() {
    this.peerConnection = new RTCPeerConnection(this.rtcConfig);

    this.peerConnection.ontrack = (event) => {
      console.log('🎥 Admin: ontrack event fired!', {
        trackKind: event.track?.kind,
        trackId: event.track?.id,
        trackEnabled: event.track?.enabled,
        trackReadyState: event.track?.readyState,
        streamsCount: event.streams?.length,
        streamId: event.streams?.[0]?.id
      });

      if (event.streams && event.streams.length > 0) {
        this.remoteStream = event.streams[0];
        console.log('✅ Admin: Remote stream received and stored!', {
          streamId: this.remoteStream.id,
          audioTracks: this.remoteStream.getAudioTracks().length,
          videoTracks: this.remoteStream.getVideoTracks().length
        });
        this.dispatchEvent(new CustomEvent('remote-stream', {
          detail: { stream: this.remoteStream }
        }));
      } else {
        console.warn('⚠️ Admin: ontrack fired but no streams in event');
      }
    };

    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        const candidate = event.candidate;
        console.log('🧊 Admin: Sending ICE candidate:', {
          type: candidate.type,
          protocol: candidate.protocol,
          address: candidate.address,
          port: candidate.port,
          priority: candidate.priority,
          foundation: candidate.foundation
        });

        this.socket.emit('webrtc-ice-candidate', {
          callId: this.callId,
          recipientId: this.remoteUserId,
          candidate: candidate
        });
      } else {
        console.log('🧊 Admin: ICE candidate gathering complete');
      }
    };

    this.peerConnection.onconnectionstatechange = () => {
      const state = this.peerConnection.connectionState;
      console.log('🔗 Admin: Connection state:', state);

      if (state === 'connected') {
        console.log('✅ Admin: WebRTC connection established!');
        this.connectionRetries = 0; // Reset retry counter
        this.clearFailureTimeout(); // Clear any pending failure handlers
        this.dispatchEvent(new CustomEvent('connection-established'));
      } else if (state === 'failed') {
        console.error('❌ Admin: WebRTC connection failed');
        // Add delay before handling failure to allow natural recovery
        this.scheduleFailureHandler();
      } else if (state === 'disconnected') {
        console.log('⚠️  Admin: WebRTC connection temporarily disconnected - this is normal');
        // WebRTC connections often go through disconnected states temporarily
        // Only attempt recovery if it stays disconnected for a long time
        setTimeout(() => {
          if (this.peerConnection && this.peerConnection.connectionState === 'disconnected') {
            console.log('⚠️  Admin: Still disconnected after 15s, but allowing reconnection');
            // Don't immediately trigger recovery - let the connection stabilize
          }
        }, 15000);
      }
    };

    this.peerConnection.oniceconnectionstatechange = () => {
      const state = this.peerConnection.iceConnectionState;
      console.log('🧊 Admin: ICE connection state:', state);

      if (state === 'connected' || state === 'completed') {
        console.log('✅ Admin: ICE connection successful!');
        this.dispatchEvent(new CustomEvent('call-connected'));
      } else if (state === 'failed') {
        console.error('❌ Admin: ICE connection failed - attempting restart');
        this.restartIce();
      } else if (state === 'disconnected') {
        console.log('⚠️ Admin: ICE temporarily disconnected - monitoring for recovery');
        // ICE disconnected is very common and usually recovers automatically
        // Monitor the connection but don't immediately restart ICE
        let checkCount = 0;
        const checkInterval = setInterval(() => {
          checkCount++;
          if (!this.peerConnection) {
            clearInterval(checkInterval);
            return;
          }

          const currentState = this.peerConnection.iceConnectionState;
          console.log(`🔄 Admin: ICE state check ${checkCount}/6: ${currentState}`);

          if (currentState === 'connected' || currentState === 'completed') {
            console.log('✅ Admin: ICE recovered successfully!');
            clearInterval(checkInterval);
          } else if (checkCount >= 6) {
            console.log('🔄 Admin: ICE still disconnected after 30s, attempting restart');
            clearInterval(checkInterval);
            this.restartIce();
          }
        }, 5000);
      }
    };

    this.peerConnection.onicegatheringstatechange = () => {
      console.log('🧊 Admin: ICE gathering state:', this.peerConnection.iceGatheringState);
    };
  }

  async handleAnswer(data) {
    if (this.peerConnection && data.answer) {
      await this.peerConnection.setRemoteDescription(data.answer);
      this.hasRemoteDescription = true;

      // Process any queued ICE candidates
      if (this.pendingIceCandidates.length > 0) {
        console.log(`📦 Admin: Processing ${this.pendingIceCandidates.length} queued ICE candidates`);
        for (const candidate of this.pendingIceCandidates) {
          try {
            await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
            console.log('✅ Admin: Queued ICE candidate added successfully');
          } catch (error) {
            console.error('❌ Admin: Failed to add queued ICE candidate:', error);
          }
        }
        this.pendingIceCandidates = [];
      }

      this.dispatchEvent(new CustomEvent('call-connected'));
    }
  }

  async handleIceCandidate(data) {
    if (!data.candidate) {
      console.warn('⚠️ Admin: Received ICE candidate data without candidate field:', data);
      return;
    }

    // If no peer connection yet OR no remote description yet, queue the candidate
    if (!this.peerConnection || !this.hasRemoteDescription) {
      console.log('📦 Admin: Queueing ICE candidate (peer connection not ready)', {
        hasPeerConnection: !!this.peerConnection,
        hasRemoteDescription: this.hasRemoteDescription
      });
      this.pendingIceCandidates.push(data.candidate);
      return;
    }

    console.log('🧊 Admin: Processing ICE candidate immediately');

    try {
      await this.peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
      console.log('✅ Admin: ICE candidate added successfully');
    } catch (error) {
      console.error('❌ Admin: Failed to add ICE candidate:', error);
      console.error('❌ Admin: Problematic candidate:', data.candidate);
    }
  }

  async handleIceRestartOffer(data) {
    try {
      console.log('🔄 Admin: Processing ICE restart offer');

      if (!this.peerConnection) {
        console.warn('⚠️ Admin: No peer connection available, treating as new call');
        this.dispatchEvent(new CustomEvent('incoming-call', { detail: data }));
        return;
      }

      this.callId = data.callId || this.callId;
      this.remoteUserId = data.callerId || this.remoteUserId;

      await this.peerConnection.setRemoteDescription(data.offer);
      this.hasRemoteDescription = true;

      const answer = await this.peerConnection.createAnswer({ iceRestart: true });
      await this.peerConnection.setLocalDescription(answer);

      if (this.pendingIceCandidates.length > 0) {
        console.log(`📦 Admin: Processing ${this.pendingIceCandidates.length} queued ICE candidates after restart`);
        for (const candidate of this.pendingIceCandidates) {
          try {
            await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
            console.log('✅ Admin: Queued ICE candidate added successfully');
          } catch (error) {
            console.error('❌ Admin: Failed to add queued ICE candidate during restart:', error);
          }
        }
        this.pendingIceCandidates = [];
      }

      this.socket.emit('webrtc-answer', {
        callId: this.callId,
        recipientId: this.remoteUserId,
        answer: {
          sdp: this.peerConnection.localDescription.sdp,
          type: this.peerConnection.localDescription.type
        },
        iceRestart: true
      });

      console.log('✅ Admin: ICE restart answer sent');
    } catch (error) {
      console.error('❌ Admin: Failed to handle ICE restart offer:', error);
    }
  }

  toggleVideo() {
    if (this.localStream) {
      const videoTrack = this.localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        this.isVideoEnabled = videoTrack.enabled;
        return this.isVideoEnabled;
      }
    }
    return false;
  }

  toggleAudio() {
    if (this.localStream) {
      const audioTrack = this.localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        this.isAudioEnabled = audioTrack.enabled;
        return this.isAudioEnabled;
      }
    }
    return false;
  }

  scheduleFailureHandler() {
    // Clear any existing timeout
    this.clearFailureTimeout();

    // Wait longer for natural recovery (increased from 5s to 10s)
    this.failureTimeoutId = setTimeout(() => {
      // Double-check if we're still in failed state
      if (this.peerConnection && this.peerConnection.connectionState === 'failed') {
        console.log('🔄 Admin: Connection still failed after 10s, attempting recovery');
        this.handleConnectionFailure();
      } else {
        console.log('⚡ Admin: Connection recovered naturally, skipping retry');
      }
    }, 10000);
  }

  clearFailureTimeout() {
    if (this.failureTimeoutId) {
      clearTimeout(this.failureTimeoutId);
      this.failureTimeoutId = null;
    }
  }

  waitForICEGathering(timeout = 5000) {
    return new Promise((resolve) => {
      if (!this.peerConnection || this.peerConnection.iceGatheringState === 'complete') {
        resolve();
        return;
      }

      const timeoutId = setTimeout(() => {
        console.log('⏰ Admin: ICE gathering timeout, proceeding anyway');
        resolve();
      }, timeout);

      const handleGatheringComplete = () => {
        clearTimeout(timeoutId);
        console.log('🎯 Admin: ICE gathering completed');
        resolve();
      };

      this.peerConnection.addEventListener('icegatheringstatechange', function listener() {
        if (this.iceGatheringState === 'complete') {
          this.removeEventListener('icegatheringstatechange', listener);
          handleGatheringComplete();
        }
      });
    });
  }

  async handleConnectionFailure() {
    if (this.connectionRetries >= this.maxRetries) {
      console.error(`❌ Admin: Max retries (${this.maxRetries}) reached, call failed`);
      this.dispatchEvent(new CustomEvent('connection-failed', {
        detail: { reason: 'Max retries exceeded' }
      }));
      return;
    }

    this.connectionRetries++;
    console.log(`🔄 Admin: Attempting connection recovery (retry ${this.connectionRetries}/${this.maxRetries})`);

    // Wait before retrying (longer wait for later retries)
    const waitTime = Math.min(2000 + (this.connectionRetries * 1000), 5000); // 2s, 3s, 4s, max 5s
    await new Promise(resolve => setTimeout(resolve, waitTime));

    try {
      await this.restartIce();
    } catch (error) {
      console.error('❌ Admin: Retry failed:', error);
      // Try again if we haven't reached max retries
      if (this.connectionRetries < this.maxRetries) {
        setTimeout(() => this.handleConnectionFailure(), 3000);
      } else {
        this.dispatchEvent(new CustomEvent('connection-failed', {
          detail: { reason: 'Retry failed', error: error.message }
        }));
      }
    }
  }

  async restartIce() {
    if (!this.peerConnection || this.peerConnection.connectionState === 'closed') {
      return;
    }

    try {
      console.log('🔄 Admin: Restarting ICE...');

      if (this.isCaller) {
        await this.peerConnection.restartIce();

        const offer = await this.peerConnection.createOffer({ iceRestart: true });
        await this.peerConnection.setLocalDescription(offer);

        // Get current user's name from socket userData
        const myName = this.socket.userData?.name || 'Admin';

        this.socket.emit('webrtc-offer', {
          callId: this.callId,
          recipientId: this.remoteUserId,
          callerId: this.userId || this.socket.userData?.userId,
          callerName: myName,
          offer: offer,
          iceRestart: true
        });
        console.log('✅ Admin: ICE restart offer sent');
      } else {
        if (!this.remoteUserId) {
          console.warn('⚠️ Admin: Cannot request ICE restart without remote user ID');
          return;
        }

        this.socket.emit('webrtc-ice-restart-request', {
          callId: this.callId,
          recipientId: this.remoteUserId,
          requesterId: this.userId || this.socket.userData?.userId
        });
      }
    } catch (error) {
      console.error('❌ Admin: ICE restart failed:', error);
      throw error;
    }
  }

  getStatus() {
    return {
      isInCall: this.isInCall,
      isCaller: this.isCaller,
      callId: this.callId,
      remoteUserId: this.remoteUserId,
      hasLocalStream: !!this.localStream,
      hasRemoteStream: !!this.remoteStream,
      isAudioEnabled: this.isAudioEnabled,
      isVideoEnabled: this.isVideoEnabled,
      isScreenSharing: this.isScreenSharing,
      connectionState: this.peerConnection?.connectionState,
      iceConnectionState: this.peerConnection?.iceConnectionState
    };
  }

  async startScreenShare() {
    try {
      console.log('🖥️ Admin WebRTCService: startScreenShare called');
      console.log('🖥️ Admin WebRTCService: Current call state:', {
        isInCall: this.isInCall,
        callId: this.callId,
        hasPeerConnection: !!this.peerConnection,
        isScreenSharing: this.isScreenSharing
      });

      // Check if already screen sharing
      if (this.isScreenSharing) {
        console.log('🖥️ Admin: Already screen sharing, ignoring request');
        return;
      }

      // Check secure context requirement (skip in Electron apps)
      if (!window.isSecureContext && !window.electronAPI) {
        throw new Error('Screen sharing requires HTTPS or localhost');
      }

      // Check API availability
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        throw new Error('Screen sharing not supported in this browser. Please use Chrome 72+, Firefox 66+, or Safari 13+');
      }

      console.log('🖥️ Admin: Environment check passed');
      console.log('🖥️ Admin: isSecureContext:', window.isSecureContext);
      console.log('🖥️ Admin: electronAPI available:', !!window.electronAPI);
      console.log('🖥️ Admin: getDisplayMedia available:', !!navigator.mediaDevices.getDisplayMedia);

      // Use standard getDisplayMedia
      console.log('🖥️ Admin: Requesting screen capture via getDisplayMedia...');
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 1920, max: 1920 },
          height: { ideal: 1080, max: 1080 },
          frameRate: { ideal: 15, max: 30 }
        },
        audio: false
      });

      console.log('🖥️ Admin: Screen stream obtained successfully:', {
        hasStream: !!screenStream,
        tracks: screenStream ? screenStream.getTracks().length : 0,
        videoTracks: screenStream ? screenStream.getVideoTracks().length : 0
      });

      if (!this.peerConnection) {
        throw new Error('No active call to share screen');
      }

      console.log('🖥️ Admin: Peer connection available, proceeding with track replacement...');

      const videoSender = this.peerConnection.getSenders().find(
        sender => sender.track && sender.track.kind === 'video'
      );

      if (videoSender) {
        await videoSender.replaceTrack(screenStream.getVideoTracks()[0]);
        console.log('✅ Admin: Screen share started');

        this.isScreenSharing = true;
        this.screenStream = screenStream;

        screenStream.getVideoTracks()[0].addEventListener('ended', () => {
          console.log('🖥️ Admin: Screen share ended by user');
          this.stopScreenShare();
        });

        this.socket.emit('webrtc-screen-share', {
          callId: this.callId,
          recipientId: this.remoteUserId,
          isSharing: true
        });

        this.dispatchEvent(new CustomEvent('screen-share-started'));
        return true;
      }

      throw new Error('No video sender found');
    } catch (error) {
      console.error('❌ Admin: Screen share failed:', error);
      throw error;
    }
  }

  async stopScreenShare() {
    try {
      if (!this.isScreenSharing) return;

      console.log('🖥️ Admin: Stopping screen share...');

      if (this.screenStream) {
        this.screenStream.getTracks().forEach(track => track.stop());
        this.screenStream = null;
      }

      await this.getUserMedia();

      const videoSender = this.peerConnection.getSenders().find(
        sender => sender.track && sender.track.kind === 'video'
      );

      if (videoSender && this.localStream) {
        const videoTrack = this.localStream.getVideoTracks()[0];
        if (videoTrack) {
          await videoSender.replaceTrack(videoTrack);
        }
      }

      this.isScreenSharing = false;

      this.socket.emit('webrtc-screen-share', {
        callId: this.callId,
        recipientId: this.remoteUserId,
        isSharing: false
      });

      this.dispatchEvent(new CustomEvent('screen-share-stopped'));
      console.log('✅ Admin: Screen share stopped, camera restored');
    } catch (error) {
      console.error('❌ Admin: Failed to stop screen share:', error);
      throw error;
    }
  }

  cleanup() {
    console.log('🧹 Admin: Starting cleanup...');

    // Stop all local stream tracks aggressively
    if (this.localStream) {
      console.log('🎥 Admin: Stopping local stream tracks');
      try {
        this.localStream.getTracks().forEach(track => {
          if (track.readyState !== 'ended') {
            console.log(`🛑 Admin: Stopping ${track.kind} track:`, track.label);
            track.enabled = false;
            track.stop();
            // Remove event listeners
            track.onended = null;
            track.onmute = null;
            track.onunmute = null;
          }
        });
      } catch (error) {
        console.error('❌ Admin: Error stopping local tracks:', error);
      }
      this.localStream = null;
    }

    // Stop all screen stream tracks aggressively
    if (this.screenStream) {
      console.log('🖥️ Admin: Stopping screen stream tracks');
      try {
        this.screenStream.getTracks().forEach(track => {
          if (track.readyState !== 'ended') {
            console.log(`🛑 Admin: Stopping screen ${track.kind} track:`, track.label);
            track.enabled = false;
            track.stop();
            track.onended = null;
          }
        });
      } catch (error) {
        console.error('❌ Admin: Error stopping screen tracks:', error);
      }
      this.screenStream = null;
    }

    // Close peer connection
    if (this.peerConnection) {
      console.log('🔌 Admin: Closing peer connection');
      try {
        // Stop all transceivers
        if (this.peerConnection.getSenders) {
          this.peerConnection.getSenders().forEach(sender => {
            if (sender.track) {
              sender.track.stop();
            }
          });
        }
        this.peerConnection.close();
      } catch (error) {
        console.error('❌ Admin: Error closing peer connection:', error);
      }
      this.peerConnection = null;
    }

    // Reset all state variables
    this.isInCall = false;
    this.isCaller = false;
    this.callId = null;
    this.remoteUserId = null;
    this.remoteStream = null;
    this.isAudioEnabled = true;
    this.isVideoEnabled = true;
    this.connectionRetries = 0;
    this.isEnding = false;
    this.isScreenSharing = false;
    this.pendingIceCandidates = [];
    this.hasRemoteDescription = false;
    this.localStreamRequest = null;
    this.clearFailureTimeout();

    // Dispatch cleanup event for UI components to handle video element cleanup
    this.dispatchEvent(new CustomEvent('cleanup-complete'));

    console.log('✅ Admin: Cleanup completed');
  }

  destroy() {
    this.cleanup();

    if (this.socket) {
      this.socket.off('webrtc-offer');
      this.socket.off('webrtc-answer');
      this.socket.off('webrtc-ice-candidate');
      this.socket.off('webrtc-call-end');
      this.socket.off('webrtc-call-rejected');
      this.socket.off('incoming-call-cancelled');
      this.socket.off('webrtc-ice-restart-request');
    }
  }
}

export default WebRTCService;
