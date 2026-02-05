import 'package:flutter/material.dart';

class ConnectionStatusIndicator extends StatelessWidget {
  final bool isConnected;
  final String? connectionState;
  final bool showLabel;

  const ConnectionStatusIndicator({
    super.key,
    required this.isConnected,
    this.connectionState,
    this.showLabel = true,
  });

  @override
  Widget build(BuildContext context) {
    final color = _getColor();
    final label = _getLabel();

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 10,
          height: 10,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: color,
            boxShadow: [
              BoxShadow(
                color: color.withOpacity(0.5),
                blurRadius: 4,
                spreadRadius: 1,
              ),
            ],
          ),
        ),
        if (showLabel) ...[
          const SizedBox(width: 8),
          Text(
            label,
            style: const TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w500,
            ),
          ),
        ],
      ],
    );
  }

  Color _getColor() {
    if (connectionState != null) {
      switch (connectionState!.toLowerCase()) {
        case 'connected':
          return Colors.green;
        case 'connecting':
        case 'new':
          return Colors.orange;
        case 'disconnected':
        case 'failed':
        case 'closed':
          return Colors.red;
        default:
          return Colors.grey;
      }
    }
    return isConnected ? Colors.green : Colors.grey;
  }

  String _getLabel() {
    if (connectionState != null) {
      switch (connectionState!.toLowerCase()) {
        case 'connected':
          return 'Connected';
        case 'connecting':
          return 'Connecting...';
        case 'new':
          return 'Initializing...';
        case 'disconnected':
          return 'Disconnected';
        case 'failed':
          return 'Connection Failed';
        case 'closed':
          return 'Closed';
        default:
          return connectionState!;
      }
    }
    return isConnected ? 'Connected' : 'Disconnected';
  }
}
