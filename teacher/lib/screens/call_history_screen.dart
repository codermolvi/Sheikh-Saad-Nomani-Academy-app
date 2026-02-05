import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../services/call_history_service.dart';

class CallHistoryScreen extends StatelessWidget {
  const CallHistoryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final isSmallScreen = constraints.maxWidth < 600;

        return Scaffold(
          appBar: AppBar(
            title: Text(
              'Call History',
              style: TextStyle(fontSize: isSmallScreen ? 18 : 20),
            ),
            actions: [
              Consumer<CallHistoryService>(
                builder: (context, history, _) {
                  if (history.records.isEmpty) return const SizedBox.shrink();

                  return IconButton(
                    icon: const Icon(Icons.delete_sweep),
                    iconSize: isSmallScreen ? 22 : 24,
                    tooltip: 'Clear History',
                    onPressed: () async {
                  final confirmed = await showDialog<bool>(
                    context: context,
                    builder: (context) => AlertDialog(
                      title: const Text('Clear Call History'),
                      content: const Text(
                        'Are you sure you want to delete all call records? This action cannot be undone.',
                      ),
                      actions: [
                        TextButton(
                          onPressed: () => Navigator.pop(context, false),
                          child: const Text('Cancel'),
                        ),
                        FilledButton(
                          onPressed: () => Navigator.pop(context, true),
                          style: FilledButton.styleFrom(
                            backgroundColor: Colors.red,
                          ),
                          child: const Text('Clear All'),
                        ),
                      ],
                    ),
                  );

                  if (confirmed == true && context.mounted) {
                    await history.clearHistory();
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text('Call history cleared'),
                          behavior: SnackBarBehavior.floating,
                        ),
                      );
                    }
                  }
                    },
                  );
                },
              ),
            ],
          ),
          body: Consumer<CallHistoryService>(
            builder: (context, history, _) {
              if (history.isLoading) {
                return const Center(
                  child: CircularProgressIndicator(),
                );
              }

              if (history.records.isEmpty) {
                return Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(
                        Icons.history,
                        size: isSmallScreen ? 64 : 80,
                        color: Colors.grey[400],
                      ),
                      SizedBox(height: isSmallScreen ? 16 : 24),
                      Text(
                        'No Call History',
                        style: TextStyle(
                          fontSize: isSmallScreen ? 18 : 20,
                          fontWeight: FontWeight.w600,
                          color: Colors.grey[700],
                        ),
                      ),
                      SizedBox(height: isSmallScreen ? 8 : 12),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 24),
                        child: Text(
                          'Your call history will appear here',
                          style: TextStyle(
                            fontSize: isSmallScreen ? 13 : 14,
                            color: Colors.grey[500],
                          ),
                          textAlign: TextAlign.center,
                        ),
                      ),
                    ],
                  ),
                );
              }

              return Column(
                children: [
                  // Statistics Card
                  Container(
                    width: double.infinity,
                    padding: EdgeInsets.all(isSmallScreen ? 12 : 16),
                    color: Colors.blue[50],
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceAround,
                      children: [
                        _buildStatItem(
                          icon: Icons.phone,
                          label: 'Total',
                          value: history.totalCalls.toString(),
                          color: Colors.blue,
                          isSmallScreen: isSmallScreen,
                        ),
                        _buildStatItem(
                          icon: Icons.check_circle,
                          label: 'Completed',
                          value: history.completedCalls.toString(),
                          color: Colors.green,
                          isSmallScreen: isSmallScreen,
                        ),
                        _buildStatItem(
                          icon: Icons.phone_missed,
                          label: 'Missed',
                          value: history.missedCalls.toString(),
                          color: Colors.orange,
                          isSmallScreen: isSmallScreen,
                        ),
                      ],
                    ),
                  ),

                  // Call List
                  Expanded(
                    child: ListView.builder(
                      padding: EdgeInsets.all(isSmallScreen ? 12 : 16),
                      itemCount: history.records.length,
                      itemBuilder: (context, index) {
                        final record = history.records[index];
                        return _CallHistoryCard(
                          record: record,
                          isSmallScreen: isSmallScreen,
                        );
                      },
                    ),
                  ),
                ],
              );
            },
          ),
        );
      },
    );
  }

  Widget _buildStatItem({
    required IconData icon,
    required String label,
    required String value,
    required Color color,
    required bool isSmallScreen,
  }) {
    return Column(
      children: [
        Icon(icon, color: color, size: isSmallScreen ? 24 : 32),
        SizedBox(height: isSmallScreen ? 6 : 8),
        Text(
          value,
          style: TextStyle(
            fontSize: isSmallScreen ? 18 : 24,
            fontWeight: FontWeight.bold,
            color: color,
          ),
        ),
        SizedBox(height: isSmallScreen ? 2 : 4),
        Text(
          label,
          style: TextStyle(
            fontSize: isSmallScreen ? 10 : 12,
            color: Colors.grey[600],
          ),
        ),
      ],
    );
  }
}

class _CallHistoryCard extends StatelessWidget {
  final CallRecord record;
  final bool isSmallScreen;

  const _CallHistoryCard({
    required this.record,
    required this.isSmallScreen,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: EdgeInsets.only(bottom: isSmallScreen ? 8 : 12),
      child: ListTile(
        contentPadding: EdgeInsets.all(isSmallScreen ? 12 : 16),
        leading: CircleAvatar(
          radius: isSmallScreen ? 20 : 24,
          backgroundColor: _getStatusColor().withOpacity(0.2),
          child: Icon(
            _getStatusIcon(),
            color: _getStatusColor(),
            size: isSmallScreen ? 20 : 24,
          ),
        ),
        title: Text(
          record.studentName,
          style: TextStyle(
            fontWeight: FontWeight.w600,
            fontSize: isSmallScreen ? 14 : 16,
          ),
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(height: isSmallScreen ? 2 : 4),
            Row(
              children: [
                Icon(
                  Icons.access_time,
                  size: isSmallScreen ? 12 : 14,
                  color: Colors.grey[600],
                ),
                SizedBox(width: isSmallScreen ? 3 : 4),
                Text(
                  record.getFormattedDate(),
                  style: TextStyle(
                    fontSize: isSmallScreen ? 11 : 13,
                    color: Colors.grey[600],
                  ),
                ),
              ],
            ),
            if (record.duration != null) ...[
              SizedBox(height: isSmallScreen ? 2 : 4),
              Row(
                children: [
                  Icon(
                    Icons.timer,
                    size: isSmallScreen ? 12 : 14,
                    color: Colors.grey[600],
                  ),
                  SizedBox(width: isSmallScreen ? 3 : 4),
                  Text(
                    record.getFormattedDuration(),
                    style: TextStyle(
                      fontSize: isSmallScreen ? 11 : 13,
                      color: Colors.grey[600],
                    ),
                  ),
                ],
              ),
            ],
          ],
        ),
        trailing: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Container(
              padding: EdgeInsets.symmetric(
                horizontal: isSmallScreen ? 6 : 8,
                vertical: isSmallScreen ? 3 : 4,
              ),
              decoration: BoxDecoration(
                color: _getStatusColor().withOpacity(0.1),
                borderRadius: BorderRadius.circular(isSmallScreen ? 10 : 12),
              ),
              child: Text(
                record.status.toUpperCase(),
                style: TextStyle(
                  fontSize: isSmallScreen ? 9 : 11,
                  fontWeight: FontWeight.w600,
                  color: _getStatusColor(),
                ),
              ),
            ),
            if (record.wasRecorded) ...[
              SizedBox(height: isSmallScreen ? 3 : 4),
              Icon(
                Icons.videocam,
                size: isSmallScreen ? 14 : 16,
                color: Colors.red,
              ),
            ],
          ],
        ),
      ),
    );
  }

  Color _getStatusColor() {
    switch (record.status.toLowerCase()) {
      case 'completed':
        return Colors.green;
      case 'missed':
        return Colors.orange;
      case 'failed':
      case 'rejected':
        return Colors.red;
      default:
        return Colors.grey;
    }
  }

  IconData _getStatusIcon() {
    switch (record.status.toLowerCase()) {
      case 'completed':
        return Icons.call;
      case 'missed':
        return Icons.phone_missed;
      case 'failed':
      case 'rejected':
        return Icons.call_end;
      default:
        return Icons.phone;
    }
  }
}
