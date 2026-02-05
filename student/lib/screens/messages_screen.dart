import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../services/webrtc_service.dart';
import '../services/auth_service.dart';
import '../services/firestore_service.dart';

class MessagesScreen extends StatefulWidget {
  const MessagesScreen({super.key});

  @override
  State<MessagesScreen> createState() => _MessagesScreenState();
}

class _MessagesScreenState extends State<MessagesScreen>
    with SingleTickerProviderStateMixin, AutomaticKeepAliveClientMixin {
  late TabController _tabController;
  final Map<String, ScrollController> _scrollControllers = {}; // One per conversation
  final TextEditingController _messageController = TextEditingController();

  List<Map<String, dynamic>> _conversations = [];
  bool _isLoading = true;
  bool _isCacheLoaded = false; // Cache flag

  // Cache streams to prevent re-subscription on every rebuild
  final Map<String, Stream<List<Map<String, dynamic>>>> _messageStreams = {};
  final Map<String, List<Map<String, dynamic>>> _messageCache = {};
  // Track which conversations have been marked as read to avoid repeated calls
  final Set<String> _markedAsReadConversations = {};
  int _lastTabIndex = 0;

  @override
  bool get wantKeepAlive => true; // Keep state alive when switching tabs

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
    _tabController.addListener(_onTabChanged);
    // Load immediately - AuthService ensures auth token is synced before showing dashboard
    if (!_isCacheLoaded) {
      debugPrint('💬 Messages: Loading data (not cached)');
      _loadConversations();
    } else {
      // Data already cached, just ensure loading state is false
      debugPrint('📦 Messages: Using cached data (${_conversations.length} conversations)');
      _isLoading = false;
    }

    // Hook socket message events to live-refresh conversations
    WidgetsBinding.instance.addPostFrameCallback((_) {
      try {
        // WebRTCService is where socket is wired in the student app
        // It exposes onMessageReceived to subscribe to 'receive-message'
        final webrtc = Provider.of<WebRTCService>(context, listen: false);
        webrtc.onMessageReceived((data) async {
          final convId = data['conversationId']?.toString();
          if (convId == null || convId.isEmpty) return;
          await _refreshConversation(convId);
        });
      } catch (e) {
        debugPrint('⚠️ Messages: failed to attach socket listener: $e');
      }
    });
  }

  void _onTabChanged() {
    if (_tabController.index != _lastTabIndex) {
      _lastTabIndex = _tabController.index;
      // Reset the markedAsRead flag for the new tab to mark messages as read once
      if (_conversations.isNotEmpty) {
        final conversationId = _conversations[_tabController.index]['conversationId'] as String;
        _markedAsReadConversations.remove(conversationId);
      }
      if (mounted) setState(() {});
    }
  }

  @override
  void dispose() {
    _tabController.removeListener(_onTabChanged);
    _tabController.dispose();
    // Dispose all scroll controllers
    _scrollControllers.values.forEach((controller) => controller.dispose());
    _messageController.dispose();
    super.dispose();
  }

  Future<void> _loadConversations() async {
    // Skip loading if data is already cached
    if (_isCacheLoaded) {
      debugPrint('📦 Using cached messages data');
      return;
    }

    final authService = Provider.of<AuthService>(context, listen: false);
    final firestoreService =
        Provider.of<FirestoreService>(context, listen: false);

    if (authService.currentUser == null) return;

    setState(() => _isLoading = true);

    try {
      final userId = authService.currentUser!.uid;
      final conversations = <Map<String, dynamic>>[];

      // Get student info to find assigned teacher
      final studentDoc = await firestoreService.getStudentById(userId);

      // 1. Load assigned teacher
      if (studentDoc != null && studentDoc['assignedTeacher'] != null) {
        final teacherId = studentDoc['assignedTeacher'] as String;
        final teacherDoc = await firestoreService.getTeacherById(teacherId);

        if (teacherDoc != null) {
          conversations.add({
            'userId': teacherId,
            'userName': teacherDoc['username'] ?? 'Teacher',
            'role': 'teacher',
            // Check both 'isOnline' and 'online' for compatibility
            'isOnline': teacherDoc['isOnline'] == true || teacherDoc['online'] == true,
            'conversationId': _getConversationId(userId, teacherId),
          });
        }
      }

      // 2. Load admin users
      final admins = await firestoreService.getUsersByRole('admin');
      debugPrint('🔍 Found ${admins.length} admin users');
      if (admins.isNotEmpty) {
        // Find the first admin that has a real Firebase Auth UID
        // (not a system-generated ID like admin_system_*)
        Map<String, dynamic>? realAdmin;
        for (var admin in admins) {
          final adminUid = admin['uid'] as String?;
          final adminDocId = admin['id'] as String;

          debugPrint('   Checking admin: docId=$adminDocId, uid=$adminUid');

          // Prefer admin with a Firebase Auth UID
          if (adminUid != null && adminUid.isNotEmpty && !adminUid.startsWith('admin_system_')) {
            realAdmin = admin;
            debugPrint('   ✅ Using admin with Firebase UID: $adminUid');
            break;
          }
        }

        // Fallback to first admin if no Firebase UID found
        realAdmin ??= admins.first;

        // Use Firestore document ID for consistency with backend conversation IDs
        final adminId = (realAdmin['id'] as String);
        final adminConversationId = _getConversationId(userId, adminId);

        debugPrint('👤 Student ID: $userId');
        debugPrint('👤 Admin ID (final): $adminId');
        debugPrint('💬 Admin conversation ID: $adminConversationId');

        conversations.add({
          'userId': adminId,
          'userName': realAdmin['name'] ?? realAdmin['username'] ?? 'Admin',
          'role': 'admin',
          // Check both 'isOnline' and 'online' for compatibility
          'isOnline': realAdmin['isOnline'] == true || realAdmin['online'] == true,
          'conversationId': adminConversationId,
        });
      } else {
        debugPrint('⚠️ No admin users found in Firestore');
      }

      if (mounted) {
        setState(() {
          _conversations = conversations;
          _isLoading = false;
          _isCacheLoaded = true; // Mark data as cached
        });
        debugPrint('💾 Messages data cached successfully');
      }
    } catch (e) {
      debugPrint('Error loading conversations: $e');
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  String _getConversationId(String userId1, String userId2) {
    final participants = [userId1, userId2]..sort();
    return participants.join('_');
  }

  // Get or create a cached stream for a conversation
  Stream<List<Map<String, dynamic>>> _getMessageStream(
    String conversationId,
    FirestoreService firestoreService,
  ) {
    if (!_messageStreams.containsKey(conversationId)) {
      // Create and cache the stream - this prevents re-subscription on rebuild
      final baseStream = firestoreService
          .getMessagesForConversationStream(conversationId);
      _messageStreams[conversationId] = baseStream.map((list) {
        _messageCache[conversationId] = List<Map<String, dynamic>>.from(list);
        return list;
      }).asBroadcastStream();
      debugPrint('📡 Created cached stream for conversation: $conversationId');
    }
    return _messageStreams[conversationId]!;
  }

  // Get or create a scroll controller for a conversation
  ScrollController _getScrollController(String conversationId) {
    if (!_scrollControllers.containsKey(conversationId)) {
      _scrollControllers[conversationId] = ScrollController();
    }
    return _scrollControllers[conversationId]!;
  }

  void _sendMessage() async {
    if (_messageController.text.trim().isEmpty || _conversations.isEmpty) {
      return;
    }

    final authService = Provider.of<AuthService>(context, listen: false);
    final firestoreService =
        Provider.of<FirestoreService>(context, listen: false);

    final selectedConversation = _conversations[_tabController.index];
    final content = _messageController.text.trim();

    _messageController.clear();

    try {
      await firestoreService.sendMessage(
        senderId: authService.currentUser!.uid,
        receiverId: selectedConversation['userId'],
        content: content,
        senderName: authService.userName,
        receiverName: selectedConversation['userName'],
        senderRole: 'student',
        receiverRole: selectedConversation['role'],
      );

      // Refresh immediately for responsive UX, then auto-scroll
      final conversationId = selectedConversation['conversationId'] as String;
      await _refreshConversation(conversationId);
      final scrollController = _getScrollController(conversationId);
      Future.delayed(const Duration(milliseconds: 100), () {
        if (scrollController.hasClients) {
          scrollController.animateTo(
            scrollController.position.maxScrollExtent,
            duration: const Duration(milliseconds: 300),
            curve: Curves.easeOut,
          );
        }
      });
    } catch (e) {
      debugPrint('Error sending message: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed to send message: $e')),
        );
      }
    }
  }

  Future<void> _refreshConversation(String conversationId) async {
    try {
      final firestoreService = Provider.of<FirestoreService>(context, listen: false);
      final latest = await firestoreService.getMessagesForConversation(conversationId);
      setState(() {
        _messageCache[conversationId] = latest;
        _messageStreams[conversationId] = Stream<List<Map<String, dynamic>>>.value(latest).asBroadcastStream();
      });
    } catch (e) {
      debugPrint('⚠️ Failed to refresh conversation $conversationId: $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context); // Required for AutomaticKeepAliveClientMixin

    final authService = Provider.of<AuthService>(context);
    final firestoreService = Provider.of<FirestoreService>(context);

    if (_isLoading) {
      return const Scaffold(
        body: Center(child: CircularProgressIndicator()),
      );
    }

    if (_conversations.isEmpty) {
      return const Scaffold(
        appBar: null,
        body: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(Icons.message_outlined, size: 64, color: Colors.grey),
              SizedBox(height: 16),
              Text(
                'No conversations available',
                style: TextStyle(fontSize: 18, color: Colors.grey),
              ),
            ],
          ),
        ),
      );
    }

    return LayoutBuilder(
      builder: (context, constraints) {
        final isDesktop = constraints.maxWidth > 800;

        return Scaffold(
          body: Center(
            child: Container(
              // Limit max width on desktop for better readability
              constraints: BoxConstraints(
                maxWidth: isDesktop ? 900 : double.infinity,
              ),
              child: Column(
                children: [
                  // Header with tabs
                  Container(
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: isDesktop
                          ? const BorderRadius.vertical(top: Radius.circular(16))
                          : null,
                      boxShadow: [
                        BoxShadow(
                          color: Colors.grey.withOpacity(0.1),
                          blurRadius: 4,
                          offset: const Offset(0, 2),
                        ),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // Only show header on mobile (desktop has it in the app bar)
                        if (!isDesktop)
                          Padding(
                            padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
                            child: Row(
                              children: [
                                Icon(
                                  Icons.chat_bubble_outline,
                                  size: 28,
                                  color: Theme.of(context).primaryColor,
                                ),
                                const SizedBox(width: 12),
                                const Text(
                                  'Messages',
                                  style: TextStyle(
                                    fontSize: 24,
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        SizedBox(height: isDesktop ? 8 : 8),
                        TabBar(
                          controller: _tabController,
                          tabs: _conversations.map((conv) {
                            return Tab(
                              height: isDesktop ? 72 : 56,
                              child: _buildTabLabel(conv, isDesktop),
                            );
                          }).toList(),
                          labelColor: Theme.of(context).primaryColor,
                          unselectedLabelColor: Colors.grey,
                          indicatorColor: Theme.of(context).primaryColor,
                          indicatorWeight: 3,
                          labelPadding: EdgeInsets.symmetric(
                            horizontal: isDesktop ? 32 : 16,
                          ),
                        ),
                      ],
                    ),
                  ),

                  // Messages area - Use TabBarView to properly separate tabs
                  Expanded(
                    child: Container(
                      decoration: BoxDecoration(
                        color: isDesktop ? Colors.grey[50] : Colors.white,
                      ),
                      child: _conversations.isEmpty
                          ? const Center(child: Text('No conversations'))
                          : TabBarView(
                              controller: _tabController,
                              children: _conversations.map((conversation) {
                                return _buildConversationView(
                                  conversation,
                                  authService,
                                  firestoreService,
                                  isDesktop,
                                );
                              }).toList(),
                            ),
                    ),
                  ),

                  // Message input
                  if (_conversations.isNotEmpty)
                    Container(
                      padding: EdgeInsets.all(isDesktop ? 20 : 12),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: isDesktop
                            ? const BorderRadius.vertical(bottom: Radius.circular(16))
                            : null,
                        boxShadow: [
                          BoxShadow(
                            color: Colors.grey.withOpacity(0.2),
                            blurRadius: 4,
                            offset: const Offset(0, -2),
                          ),
                        ],
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: TextField(
                              controller: _messageController,
                              decoration: InputDecoration(
                                hintText:
                                    'Message ${_conversations[_tabController.index]['userName']}...',
                                border: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(isDesktop ? 12 : 24),
                                ),
                                contentPadding: EdgeInsets.symmetric(
                                  horizontal: isDesktop ? 20 : 16,
                                  vertical: isDesktop ? 16 : 10,
                                ),
                                filled: true,
                                fillColor: Colors.grey[50],
                              ),
                              maxLines: null,
                              textInputAction: TextInputAction.send,
                              onSubmitted: (_) => _sendMessage(),
                              style: TextStyle(fontSize: isDesktop ? 16 : 14),
                            ),
                          ),
                          SizedBox(width: isDesktop ? 16 : 8),
                          Container(
                            decoration: BoxDecoration(
                              color: Theme.of(context).primaryColor,
                              borderRadius: BorderRadius.circular(isDesktop ? 12 : 24),
                            ),
                            child: IconButton(
                              onPressed: _sendMessage,
                              icon: Icon(
                                Icons.send,
                                color: Colors.white,
                                size: isDesktop ? 24 : 20,
                              ),
                              padding: EdgeInsets.all(isDesktop ? 12 : 8),
                            ),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildConversationView(
    Map<String, dynamic> conversation,
    AuthService authService,
    FirestoreService firestoreService,
    bool isDesktop,
  ) {
    final conversationId = conversation['conversationId'] as String;
    final scrollController = _getScrollController(conversationId);
    final messageStream = _getMessageStream(conversationId, firestoreService);

    return _ConversationView(
      key: ValueKey(conversationId),
      conversationId: conversationId,
      conversation: conversation,
      messageStream: messageStream,
      scrollController: scrollController,
      authService: authService,
      firestoreService: firestoreService,
      isDesktop: isDesktop,
      markedAsReadConversations: _markedAsReadConversations,
      buildMessageBubble: _buildMessageBubble,
    );
  }

  Widget _buildTabLabel(Map<String, dynamic> conversation, bool isDesktop) {
    final isOnline = conversation['isOnline'] == true;
    final role = conversation['role'] as String;
    final userName = conversation['userName'] as String;

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Stack(
          children: [
            CircleAvatar(
              radius: isDesktop ? 20 : 14,
              backgroundColor: role == 'teacher'
                  ? Colors.purple
                  : Theme.of(context).primaryColor,
              child: Icon(
                role == 'teacher' ? Icons.school : Icons.admin_panel_settings,
                size: isDesktop ? 22 : 16,
                color: Colors.white,
              ),
            ),
            if (isOnline)
              Positioned(
                right: 0,
                bottom: 0,
                child: Container(
                  width: isDesktop ? 12 : 10,
                  height: isDesktop ? 12 : 10,
                  decoration: BoxDecoration(
                    color: Colors.green,
                    shape: BoxShape.circle,
                    border: Border.all(color: Colors.white, width: 2),
                  ),
                ),
              ),
          ],
        ),
        SizedBox(width: isDesktop ? 12 : 8),
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              userName,
              style: TextStyle(
                fontSize: isDesktop ? 16 : 13,
                fontWeight: isDesktop ? FontWeight.w600 : FontWeight.normal,
              ),
            ),
            SizedBox(height: isDesktop ? 4 : 2),
            Row(
              children: [
                Icon(
                  Icons.circle,
                  size: isDesktop ? 8 : 6,
                  color: isOnline ? Colors.green : Colors.grey,
                ),
                SizedBox(width: isDesktop ? 6 : 3),
                Text(
                  isOnline ? 'Online' : 'Offline',
                  style: TextStyle(
                    fontSize: isDesktop ? 12 : 9,
                    color: isOnline ? Colors.green : Colors.grey,
                  ),
                ),
              ],
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildMessageBubble(Map<String, dynamic> message, bool isOwn, bool isDesktop) {
    final content = message['content'] ?? '';
    final timestamp = message['timestamp'] as DateTime?;

    return Align(
      alignment: isOwn ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: EdgeInsets.only(bottom: isDesktop ? 16 : 12),
        constraints: BoxConstraints(
          maxWidth: isDesktop ? 500 : MediaQuery.of(context).size.width * 0.7,
        ),
        padding: EdgeInsets.symmetric(
          horizontal: isDesktop ? 20 : 16,
          vertical: isDesktop ? 14 : 12,
        ),
        decoration: BoxDecoration(
          color: isOwn
              ? Theme.of(context).primaryColor.withOpacity(0.9)
              : Colors.white,
          borderRadius: BorderRadius.only(
            topLeft: Radius.circular(isDesktop ? 20 : 16),
            topRight: Radius.circular(isDesktop ? 20 : 16),
            bottomLeft: isOwn
                ? Radius.circular(isDesktop ? 20 : 16)
                : const Radius.circular(4),
            bottomRight: isOwn
                ? const Radius.circular(4)
                : Radius.circular(isDesktop ? 20 : 16),
          ),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withOpacity(0.08),
              blurRadius: isDesktop ? 8 : 4,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              content,
              style: TextStyle(
                color: isOwn ? Colors.white : Colors.black87,
                fontSize: isDesktop ? 16 : 15,
                height: 1.4,
              ),
            ),
            SizedBox(height: isDesktop ? 6 : 4),
            Text(
              _formatTimestamp(timestamp),
              style: TextStyle(
                color: isOwn
                    ? Colors.white.withOpacity(0.7)
                    : Colors.grey.shade600,
                fontSize: isDesktop ? 12 : 11,
              ),
            ),
          ],
        ),
      ),
    );
  }

  String _formatTimestamp(DateTime? timestamp) {
    if (timestamp == null) return 'Unknown time';

    final now = DateTime.now();
    final difference = now.difference(timestamp);

    if (difference.inSeconds < 60) {
      return 'Just now';
    } else if (difference.inMinutes < 60) {
      return '${difference.inMinutes} min${difference.inMinutes > 1 ? 's' : ''} ago';
    } else if (difference.inHours < 24) {
      return '${difference.inHours} hour${difference.inHours > 1 ? 's' : ''} ago';
    } else if (difference.inDays < 7) {
      return '${difference.inDays} day${difference.inDays > 1 ? 's' : ''} ago';
    } else {
      return '${timestamp.day}/${timestamp.month}/${timestamp.year}';
    }
  }
}

// Separate stateful widget for each conversation to properly maintain state
class _ConversationView extends StatefulWidget {
  final String conversationId;
  final Map<String, dynamic> conversation;
  final Stream<List<Map<String, dynamic>>> messageStream;
  final ScrollController scrollController;
  final AuthService authService;
  final FirestoreService firestoreService;
  final bool isDesktop;
  final Set<String> markedAsReadConversations;
  final Widget Function(Map<String, dynamic>, bool, bool) buildMessageBubble;

  const _ConversationView({
    super.key,
    required this.conversationId,
    required this.conversation,
    required this.messageStream,
    required this.scrollController,
    required this.authService,
    required this.firestoreService,
    required this.isDesktop,
    required this.markedAsReadConversations,
    required this.buildMessageBubble,
  });

  @override
  State<_ConversationView> createState() => _ConversationViewState();
}

class _ConversationViewState extends State<_ConversationView>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  @override
  Widget build(BuildContext context) {
    super.build(context); // Required for AutomaticKeepAliveClientMixin

    return StreamBuilder<List<Map<String, dynamic>>>(
      stream: widget.messageStream,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting &&
            !snapshot.hasData) {
          return const Center(child: CircularProgressIndicator());
        }

        final messages = snapshot.data ?? [];

        // Only log when messages actually change, not on every rebuild
        if (snapshot.hasData) {
          debugPrint('📨 Received ${messages.length} messages for conversation: ${widget.conversationId}');
        }

        // Mark messages as read ONLY ONCE per conversation view
        if (messages.isNotEmpty &&
            widget.authService.currentUser != null &&
            !widget.markedAsReadConversations.contains(widget.conversationId)) {
          widget.markedAsReadConversations.add(widget.conversationId);
          debugPrint('📖 Marking messages as read for: ${widget.conversationId}');
          Future.microtask(() {
            widget.firestoreService.markMessagesAsRead(
              widget.conversationId,
              widget.authService.currentUser!.uid,
            );
          });
        }

        if (messages.isEmpty) {
          return Center(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(
                  Icons.chat_bubble_outline,
                  size: widget.isDesktop ? 80 : 64,
                  color: Colors.grey[300],
                ),
                const SizedBox(height: 16),
                Text(
                  'Start a conversation with ${widget.conversation['userName']}',
                  style: TextStyle(
                    color: Colors.grey[600],
                    fontSize: widget.isDesktop ? 16 : 14,
                  ),
                ),
              ],
            ),
          );
        }

        // Auto-scroll to bottom when messages load
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (widget.scrollController.hasClients) {
            widget.scrollController.jumpTo(
              widget.scrollController.position.maxScrollExtent,
            );
          }
        });

        return ListView.builder(
          controller: widget.scrollController,
          padding: EdgeInsets.all(widget.isDesktop ? 24 : 16),
          itemCount: messages.length,
          itemBuilder: (context, index) {
            final message = messages[index];
            final isOwn = message['senderId'] == widget.authService.currentUser!.uid;

            return widget.buildMessageBubble(message, isOwn, widget.isDesktop);
          },
        );
      },
    );
  }
}
