import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../services/stt_service.dart';

/// Live transcription panel that is always visible on the left
class LiveTranscriptionPanel extends StatefulWidget {
  final String callId;
  final VoidCallback? onClose;

  const LiveTranscriptionPanel({
    super.key,
    required this.callId,
    this.onClose,
  });

  @override
  State<LiveTranscriptionPanel> createState() => _LiveTranscriptionPanelState();
}

class _LiveTranscriptionPanelState extends State<LiveTranscriptionPanel> {
  final ScrollController _scrollController = ScrollController();
  int _lastTranscriptCount = 0;

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
  }

  void _scrollToBottom() {
    if (_scrollController.hasClients) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_scrollController.hasClients) {
          _scrollController.animateTo(
            _scrollController.position.maxScrollExtent,
            duration: const Duration(milliseconds: 300),
            curve: Curves.easeOut,
          );
        }
      });
    }
  }

  Color _getSeverityColor(String severity) {
    switch (severity) {
      case 'high':
        return Colors.red;
      case 'medium':
        return Colors.orange;
      case 'low':
        return Colors.yellow;
      default:
        return Colors.grey;
    }
  }

  IconData _getSeverityIcon(String severity) {
    switch (severity) {
      case 'high':
        return Icons.error;
      case 'medium':
        return Icons.warning;
      case 'low':
        return Icons.info;
      default:
        return Icons.circle;
    }
  }

  @override
  Widget build(BuildContext context) {
    final sttService = context.watch<STTService>();

    // Auto-scroll when new transcripts arrive
    if (sttService.transcripts.length != _lastTranscriptCount) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          setState(() {
            _lastTranscriptCount = sttService.transcripts.length;
          });
          _scrollToBottom();
        }
      });
    }

    return Container(
      width: 380,
      height: double.infinity,
      decoration: BoxDecoration(
        color: Colors.white,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.2),
            blurRadius: 20,
            offset: const Offset(4, 0),
          ),
        ],
      ),
      child: Column(
        children: [
          // Header
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: const Color(0xFF76A6F6),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withOpacity(0.1),
                  blurRadius: 4,
                  offset: const Offset(0, 2),
                ),
              ],
            ),
            child: Row(
              children: [
                const Icon(
                  Icons.transcribe,
                  color: Colors.white,
                  size: 24,
                ),
                const SizedBox(width: 12),
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Live Transcription',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      SizedBox(height: 2),
                      Text(
                        'Real-time speech detection',
                        style: TextStyle(
                          color: Colors.white70,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
                // Status indicator
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 6,
                  ),
                  decoration: BoxDecoration(
                    color: sttService.isActive ? Colors.green : Colors.grey,
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.circle,
                        size: 8,
                        color: sttService.isActive ? Colors.white : Colors.white70,
                      ),
                      const SizedBox(width: 6),
                      Text(
                        sttService.isActive ? 'Active' : 'Inactive',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          // Stats bar
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              color: Colors.grey[100],
              border: Border(
                bottom: BorderSide(color: Colors.grey[300]!),
              ),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                _buildStatItem(
                  icon: Icons.text_fields,
                  label: 'Total',
                  value: sttService.totalTranscripts.toString(),
                  color: Colors.blue,
                ),
                _buildStatItem(
                  icon: Icons.shield,
                  label: 'Clean',
                  value: (sttService.totalTranscripts - sttService.flaggedTranscripts).toString(),
                  color: Colors.green,
                ),
                _buildStatItem(
                  icon: Icons.flag,
                  label: 'Flagged',
                  value: sttService.flaggedTranscripts.toString(),
                  color: sttService.flaggedTranscripts > 0 ? Colors.red : Colors.grey,
                ),
              ],
            ),
          ),

          // Transcripts list
          Expanded(
            child: sttService.transcripts.isEmpty
                ? Center(
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(
                          Icons.mic,
                          size: 64,
                          color: Colors.grey[400],
                        ),
                        const SizedBox(height: 16),
                        Text(
                          sttService.isActive
                              ? 'Listening...'
                              : 'Transcription not active',
                          style: TextStyle(
                            fontSize: 16,
                            color: Colors.grey[600],
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          'Transcripts will appear here',
                          style: TextStyle(
                            fontSize: 14,
                            color: Colors.grey[500],
                          ),
                        ),
                      ],
                    ),
                  )
                : ListView.builder(
                    controller: _scrollController,
                    padding: const EdgeInsets.all(16),
                    itemCount: sttService.transcripts.length,
                    itemBuilder: (context, index) {
                      final transcript = sttService.transcripts[index];
                      return _buildTranscriptItem(transcript);
                    },
                  ),
          ),

          // Error message (if any)
          if (sttService.error != null)
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.red[50],
                border: Border(
                  top: BorderSide(color: Colors.red[200]!),
                ),
              ),
              child: Row(
                children: [
                  Icon(Icons.error_outline, color: Colors.red[700], size: 20),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      sttService.error!,
                      style: TextStyle(
                        color: Colors.red[700],
                        fontSize: 12,
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildStatItem({
    required IconData icon,
    required String label,
    required String value,
    required Color color,
  }) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 16, color: color),
            const SizedBox(width: 4),
            Text(
              value,
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.bold,
                color: color,
              ),
            ),
          ],
        ),
        const SizedBox(height: 4),
        Text(
          label,
          style: TextStyle(
            fontSize: 11,
            color: Colors.grey[600],
          ),
        ),
      ],
    );
  }

  Widget _buildTranscriptItem(TranscriptResult transcript) {
    final isTeacher = transcript.participantType == 'teacher';
    final isFlagged = transcript.patternAlert != null;

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: isFlagged
            ? _getSeverityColor(transcript.patternAlert!.severity).withOpacity(0.1)
            : (isTeacher ? Colors.blue[50] : Colors.green[50]),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(
          color: isFlagged
              ? _getSeverityColor(transcript.patternAlert!.severity)
              : (isTeacher ? Colors.blue[200]! : Colors.green[200]!),
          width: isFlagged ? 2 : 1,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header with participant type and alert badge
          Row(
            children: [
              Icon(
                isTeacher ? Icons.school : Icons.person,
                size: 16,
                color: isTeacher ? Colors.blue[700] : Colors.green[700],
              ),
              const SizedBox(width: 6),
              Text(
                isTeacher ? 'Teacher' : 'Student',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: isTeacher ? Colors.blue[700] : Colors.green[700],
                ),
              ),
              const Spacer(),
              if (isFlagged)
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: _getSeverityColor(transcript.patternAlert!.severity),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        _getSeverityIcon(transcript.patternAlert!.severity),
                        size: 12,
                        color: Colors.white,
                      ),
                      const SizedBox(width: 4),
                      Text(
                        transcript.patternAlert!.severity.toUpperCase(),
                        style: const TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.bold,
                          color: Colors.white,
                        ),
                      ),
                    ],
                  ),
                ),
              if (!isFlagged)
                Text(
                  '${(transcript.confidence * 100).toStringAsFixed(0)}%',
                  style: TextStyle(
                    fontSize: 11,
                    color: Colors.grey[600],
                  ),
                ),
            ],
          ),
          const SizedBox(height: 8),

          // Transcript text
          Text(
            transcript.transcript,
            style: TextStyle(
              fontSize: 14,
              color: Colors.grey[900],
              height: 1.4,
            ),
          ),

          // Alert reason (if flagged)
          if (isFlagged) ...[
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(6),
              ),
              child: Row(
                children: [
                  Icon(
                    Icons.info_outline,
                    size: 14,
                    color: _getSeverityColor(transcript.patternAlert!.severity),
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      transcript.patternAlert!.reason,
                      style: TextStyle(
                        fontSize: 11,
                        color: Colors.grey[700],
                        fontStyle: FontStyle.italic,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],

          // Timestamp
          const SizedBox(height: 8),
          Text(
            _formatTime(transcript.timestamp),
            style: TextStyle(
              fontSize: 10,
              color: Colors.grey[500],
            ),
          ),
        ],
      ),
    );
  }

  String _formatTime(DateTime time) {
    final hour = time.hour.toString().padLeft(2, '0');
    final minute = time.minute.toString().padLeft(2, '0');
    final second = time.second.toString().padLeft(2, '0');
    return '$hour:$minute:$second';
  }
}
