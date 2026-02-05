import 'package:flutter/material.dart';
import '../services/students_service.dart';

class StudentCard extends StatelessWidget {
  final Student student;
  final VoidCallback? onCall;
  final VoidCallback? onTap;

  const StudentCard({
    super.key,
    required this.student,
    this.onCall,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              // Avatar
              CircleAvatar(
                radius: 28,
                backgroundColor: student.isOnline ? Colors.blue[100] : Colors.grey[300],
                child: Text(
                  student.getInitials(),
                  style: TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.bold,
                    color: student.isOnline ? const Color(0xFF76A6F6) : Colors.grey[600],
                  ),
                ),
              ),
              const SizedBox(width: 16),

              // Info
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      student.name,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        Icon(
                          Icons.circle,
                          size: 8,
                          color: student.isOnline ? Colors.green : Colors.grey,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          student.isOnline ? 'Online' : 'Offline',
                          style: TextStyle(
                            fontSize: 13,
                            color: Colors.grey[600],
                          ),
                        ),
                        if (!student.isOnline && student.lastSeen != null) ...[
                          const SizedBox(width: 8),
                          const Text('•', style: TextStyle(color: Colors.grey)),
                          const SizedBox(width: 8),
                          Text(
                            _formatLastSeen(student.lastSeen!),
                            style: TextStyle(
                              fontSize: 12,
                              color: Colors.grey[500],
                            ),
                          ),
                        ],
                      ],
                    ),
                  ],
                ),
              ),

              // Call button
              if (onCall != null)
                FilledButton.icon(
                  onPressed: student.isOnline ? onCall : null,
                  icon: const Icon(Icons.videocam, size: 20),
                  label: const Text('Call'),
                  style: FilledButton.styleFrom(
                    backgroundColor: const Color(0xFF76A6F6),
                    disabledBackgroundColor: Colors.grey[300],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  String _formatLastSeen(DateTime lastSeen) {
    final now = DateTime.now();
    final difference = now.difference(lastSeen);

    if (difference.inMinutes < 1) {
      return 'Just now';
    } else if (difference.inMinutes < 60) {
      return '${difference.inMinutes}m ago';
    } else if (difference.inHours < 24) {
      return '${difference.inHours}h ago';
    } else if (difference.inDays < 7) {
      return '${difference.inDays}d ago';
    } else {
      return 'Long ago';
    }
  }
}
