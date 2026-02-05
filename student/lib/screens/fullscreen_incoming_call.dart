import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../services/webrtc_service.dart';

class FullScreenIncomingCall extends StatefulWidget {
  const FullScreenIncomingCall({
    super.key,
    required this.callId,
    required this.callerName,
    required this.mediaMode,
  });

  final String callId;
  final String callerName;
  final String mediaMode;

  @override
  State<FullScreenIncomingCall> createState() => _FullScreenIncomingCallState();
}

class _FullScreenIncomingCallState extends State<FullScreenIncomingCall> {
  VoidCallback? _webrtcListener;
  WebRTCService? _webrtcService;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _webrtcService = context.read<WebRTCService>();
      _webrtcListener = () {
        if (!mounted) return;
        // Don't auto-pop here - let button handlers control navigation
        // This prevents race conditions with CallKit dismissal
        final info = _webrtcService!.callerInfo;
        final inCall = _webrtcService!.isInCall;
        final sameCall = info != null && info['callId'] == widget.callId;

        // Only pop if call was cancelled externally (not by user action)
        if ((!sameCall && !inCall) || (_webrtcService!.callerInfo == null && !_webrtcService!.isInCall)) {
          // Delay to avoid race with button handler
          Future.delayed(const Duration(milliseconds: 150), () {
            if (mounted && Navigator.canPop(context)) {
              Navigator.of(context).maybePop();
            }
          });
        }
      };
      _webrtcService!.addListener(_webrtcListener!);
    });
  }

  @override
  void dispose() {
    if (_webrtcListener != null && _webrtcService != null) {
      _webrtcService!.removeListener(_webrtcListener!);
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final webrtc = context.watch<WebRTCService>();
    final callerInfo = webrtc.callerInfo;
    final isReady = callerInfo != null && callerInfo['callId'] == widget.callId;

    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            colors: [Color(0xFF1c2d5e), Color(0xFF081026)],
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
          ),
        ),
        child: SafeArea(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const SizedBox(height: 24),
              Column(
                children: [
                  const Icon(Icons.call, color: Colors.white70, size: 64),
                  const SizedBox(height: 16),
                  Text(
                    widget.callerName,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 28,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    '${widget.mediaMode == 'audio' ? 'Audio' : 'Video'} call',
                    style: const TextStyle(color: Colors.white70, fontSize: 16),
                  ),
                  const SizedBox(height: 32),
                  if (!isReady)
                    Column(
                      children: const [
                        CircularProgressIndicator(color: Colors.white70),
                        SizedBox(height: 12),
                        Text(
                          'Connecting…',
                          style: TextStyle(color: Colors.white70),
                        ),
                      ],
                    ),
                ],
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 32.0, vertical: 32),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    _ActionButton(
                      icon: Icons.call_end,
                      label: 'Decline',
                      color: Colors.redAccent,
                      onPressed: () async {
                        try {
                          if (mounted) {
                            Navigator.of(context).pop();
                          }
                          if (isReady) {
                            // Reject call after popping to avoid race conditions
                            await webrtc.rejectCall();
                          }
                        } catch (e) {
                          debugPrint('❌ Error declining call: $e');
                        }
                      },
                    ),
                    _ActionButton(
                      icon: Icons.call,
                      label: isReady ? 'Answer' : 'Waiting…',
                      color: Colors.green,
                      enabled: isReady,
                      onPressed: isReady
                          ? () async {
                              try {
                                await webrtc.answerCall();
                              } catch (error) {
                                debugPrint('Failed to answer call: $error');
                              }
                              if (mounted) {
                                Navigator.of(context).maybePop();
                              }
                            }
                          : null,
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ActionButton extends StatelessWidget {
  const _ActionButton({
    required this.icon,
    required this.label,
    required this.color,
    this.onPressed,
    this.enabled = true,
  });

  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback? onPressed;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        RawMaterialButton(
          onPressed: enabled ? onPressed : null,
          elevation: enabled ? 4 : 0,
          fillColor: enabled ? color : Colors.grey,
          padding: const EdgeInsets.all(24),
          shape: const CircleBorder(),
          child: Icon(icon, color: Colors.white, size: 32),
        ),
        const SizedBox(height: 8),
        Text(
          label,
          style: const TextStyle(color: Colors.white70, fontWeight: FontWeight.w600),
        ),
      ],
    );
  }
}
