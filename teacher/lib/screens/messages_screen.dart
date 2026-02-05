import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../services/webrtc_service.dart';
import '../services/auth_service.dart';
import '../services/messages_service.dart';
import '../services/students_service.dart';

class MessagesScreen extends StatefulWidget {
  const MessagesScreen({super.key});

  @override
  State<MessagesScreen> createState() => _MessagesScreenState();
}

class _MessagesScreenState extends State<MessagesScreen>
    with TickerProviderStateMixin, AutomaticKeepAliveClientMixin {
  late TabController _tabController;
  final Map<String, ScrollController> _scrollControllers = {}; // One per conversation
  final TextEditingController _messageController = TextEditingController();

  List<Map<String, dynamic>> _conversations = [];
  bool _isLoading = true;
  bool _isCacheLoaded = false; // Cache flag
  int _selectedConversationIndex = 0;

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
    _tabController = TabController(length: 1, vsync: this);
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
    final messagesService =
        Provider.of<MessagesService>(context, listen: false);
    final studentsService =
        Provider.of<StudentsService>(context, listen: false);

    if (authService.currentUser == null) return;

    setState(() => _isLoading = true);

    try {
      final teacherId = authService.currentUser!.uid;
      final conversations = <Map<String, dynamic>>[];

      if (studentsService.students.isEmpty) {
        await studentsService.fetchStudentsForTeacher(teacherId);
      }

      for (final student in studentsService.students) {
        conversations.add({
          'userId': student.uid,
          'userName': student.name,
          'role': 'student',
          'isOnline': student.isOnline,
          'conversationId': _getConversationId(teacherId, student.uid),
          'lastMessage': null,
          'lastMessageAt': null,
          'unreadCount': 0,
        });
      }

      // Load admin users
      final admins = await messagesService.getUsersByRole('admin');
      debugPrint('🔍 Found ${admins.length} admin users');
      if (admins.isNotEmpty) {
        Map<String, dynamic>? realAdmin;
        for (var admin in admins) {
          final adminUid = admin['uid'] as String?;
          final adminDocId = admin['id'] as String;

          debugPrint('   Checking admin: docId=$adminDocId, uid=$adminUid');

          if (adminUid != null && adminUid.isNotEmpty && !adminUid.startsWith('admin_system_')) {
            realAdmin = admin;
            debugPrint('   ✅ Using admin with Firebase UID: $adminUid');
            break;
          }
        }

        // Fallback to first admin if no Firebase UID found
        realAdmin ??= admins.first;

        final adminId = (realAdmin['id'] as String);
        final adminConversationId = _getConversationId(teacherId, adminId);

        debugPrint('👤 Teacher ID: $teacherId');
        debugPrint('👤 Admin ID (final): $adminId');
        debugPrint('💬 Admin conversation ID: $adminConversationId');

        conversations.add({
          'userId': adminId,
          'userName': realAdmin['name'] ?? realAdmin['username'] ?? 'Admin',
          'role': 'admin',
          'isOnline': realAdmin['isOnline'] == true || realAdmin['online'] == true,
          'conversationId': adminConversationId,
          'lastMessage': null,
          'lastMessageAt': null,
          'unreadCount': 0,
        });
      } else {
        debugPrint('⚠️ No admin users found in Firestore');
      }

      await _loadConversationPreviews(
        conversations,
        teacherId,
        messagesService,
      );

      if (mounted) {
        setState(() {
          _conversations = conversations;
          _isLoading = false;
          _isCacheLoaded = true; // Mark data as cached
          _selectedConversationIndex = 0;
          _setTabControllerLength(_conversations.length);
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
    MessagesService messagesService,
  ) {
    if (!_messageStreams.containsKey(conversationId)) {
      // Create and cache the stream - this prevents re-subscription on rebuild
      final baseStream = messagesService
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

  void _sendMessage(Map<String, dynamic> conversation) async {
    if (_messageController.text.trim().isEmpty) {
      return;
    }

    final authService = Provider.of<AuthService>(context, listen: false);
    final messagesService =
        Provider.of<MessagesService>(context, listen: false);

    final content = _messageController.text.trim();

    _messageController.clear();

    try {
      await messagesService.sendMessage(
        senderId: authService.currentUser!.uid,
        receiverId: conversation['userId'],
        content: content,
        senderName: authService.userName,
        receiverName: conversation['userName'],
        senderRole: 'teacher',
        receiverRole: conversation['role'],
      );

      // Refresh immediately for responsive UX, then auto-scroll
      final conversationId = conversation['conversationId'] as String;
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
      final messagesService = Provider.of<MessagesService>(context, listen: false);
      final latest = await messagesService.getMessagesForConversation(conversationId);
      final authService = Provider.of<AuthService>(context, listen: false);
      setState(() {
        _messageCache[conversationId] = latest;
        _messageStreams[conversationId] =
            Stream<List<Map<String, dynamic>>>.value(latest).asBroadcastStream();
        _updateConversationPreview(
          conversationId,
          latest,
          authService.currentUser?.uid,
        );
      });
    } catch (e) {
      debugPrint('⚠️ Failed to refresh conversation $conversationId: $e');
    }
  }

  void _setTabControllerLength(int length) {
    final targetLength = length < 1 ? 1 : length;
    if (_tabController.length == targetLength) {
      return;
    }

    _tabController.removeListener(_onTabChanged);
    _tabController.dispose();
    _tabController = TabController(length: targetLength, vsync: this);
    _tabController.addListener(_onTabChanged);
    _lastTabIndex = 0;
  }

  int _getActiveConversationIndex(bool isDesktop) {
    if (_conversations.isEmpty) {
      return 0;
    }
    if (isDesktop) {
      if (_selectedConversationIndex >= _conversations.length) {
        _selectedConversationIndex = 0;
      }
      return _selectedConversationIndex;
    }
    return _tabController.index;
  }

  Map<String, dynamic>? _getActiveConversation(bool isDesktop) {
    if (_conversations.isEmpty) {
      return null;
    }
    final index = _getActiveConversationIndex(isDesktop);
    return _conversations[index];
  }

  Future<void> _loadConversationPreviews(
    List<Map<String, dynamic>> conversations,
    String currentUserId,
    MessagesService messagesService,
  ) async {
    await Future.wait(conversations.map((conversation) async {
      final conversationId = conversation['conversationId'] as String;
      final messages =
          await messagesService.getMessagesForConversation(conversationId);
      final preview = _buildConversationPreview(messages, currentUserId);
      conversation['lastMessage'] = preview['lastMessage'];
      conversation['lastMessageAt'] = preview['lastMessageAt'];
      conversation['unreadCount'] = preview['unreadCount'];
    }));
  }

  Map<String, dynamic> _buildConversationPreview(
    List<Map<String, dynamic>> messages,
    String currentUserId,
  ) {
    if (messages.isEmpty) {
      return {
        'lastMessage': null,
        'lastMessageAt': null,
        'unreadCount': 0,
      };
    }

    final lastMessage = messages.last;
    final unreadCount = messages.where((msg) {
      final isRead = msg['isRead'] == true;
      final receiverId = msg['receiverId']?.toString();
      return receiverId == currentUserId && !isRead;
    }).length;

    return {
      'lastMessage': lastMessage['content'],
      'lastMessageAt': lastMessage['timestamp'],
      'unreadCount': unreadCount,
    };
  }

  void _updateConversationPreview(
    String conversationId,
    List<Map<String, dynamic>> messages,
    String? currentUserId,
  ) {
    if (currentUserId == null) {
      return;
    }
    final preview = _buildConversationPreview(messages, currentUserId);
    for (final conversation in _conversations) {
      if (conversation['conversationId'] == conversationId) {
        conversation['lastMessage'] = preview['lastMessage'];
        conversation['lastMessageAt'] = preview['lastMessageAt'];
        conversation['unreadCount'] = preview['unreadCount'];
        break;
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context); // Required for AutomaticKeepAliveClientMixin

    final authService = Provider.of<AuthService>(context);
    final messagesService = Provider.of<MessagesService>(context);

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
        final activeConversation = _getActiveConversation(isDesktop);

        return Scaffold(
          body: isDesktop
              ? Row(
                  children: [
                    _buildConversationList(),
                    Expanded(
                      child: Column(
                        children: [
                          Expanded(
                            child: activeConversation == null
                                ? const Center(child: Text('No conversations'))
                                : _buildConversationView(
                                    activeConversation,
                                    authService,
                                    messagesService,
                                    isDesktop,
                                  ),
                          ),
                          if (activeConversation != null)
                            _buildMessageInput(activeConversation, isDesktop),
                        ],
                      ),
                    ),
                  ],
                )
              : Center(
                  child: Container(
                    constraints: BoxConstraints(
                      maxWidth: isDesktop ? 900 : double.infinity,
                    ),
                    child: Column(
                      children: [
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
                              const SizedBox(height: 8),
                              TabBar(
                                controller: _tabController,
                                isScrollable: true,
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
                                labelPadding: const EdgeInsets.symmetric(horizontal: 16),
                              ),
                            ],
                          ),
                        ),
                        Expanded(
                          child: Container(
                            decoration: BoxDecoration(
                              color: isDesktop ? Colors.grey[50] : Colors.white,
                            ),
                            child: TabBarView(
                              controller: _tabController,
                              children: _conversations.map((conversation) {
                                return _buildConversationView(
                                  conversation,
                                  authService,
                                  messagesService,
                                  isDesktop,
                                );
                              }).toList(),
                            ),
                          ),
                        ),
                        if (activeConversation != null)
                          _buildMessageInput(activeConversation, isDesktop),
                      ],
                    ),
                  ),
                ),
        );
      },
    );
  }

  Widget _buildConversationList() {
    return Container(
      width: 280,
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border(
          right: BorderSide(color: Colors.grey.shade200, width: 1),
        ),
      ),
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 12),
            child: Row(
              children: [
                Icon(
                  Icons.chat_bubble_outline,
                  color: Theme.of(context).primaryColor,
                ),
                const SizedBox(width: 8),
                const Text(
                  'Messages',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
                ),
              ],
            ),
          ),
          const Divider(height: 1),
          Expanded(
            child: ListView.separated(
              itemCount: _conversations.length,
              separatorBuilder: (_, __) => Divider(
                height: 1,
                color: Colors.grey.shade200,
              ),
              itemBuilder: (context, index) {
                final conversation = _conversations[index];
                final isSelected = index == _selectedConversationIndex;
                final lastMessage = conversation['lastMessage'] as String?;
                final lastMessageAt = conversation['lastMessageAt'] as DateTime?;
                final unreadCount = conversation['unreadCount'] as int? ?? 0;
                final previewText = (lastMessage == null || lastMessage.trim().isEmpty)
                    ? 'No messages yet'
                    : lastMessage;
                return ListTile(
                  selected: isSelected,
                  selectedColor: Theme.of(context).primaryColor,
                  selectedTileColor:
                      Theme.of(context).primaryColor.withOpacity(0.08),
                  leading: _buildAvatar(conversation, true),
                  title: Text(
                    conversation['userName'] ?? 'Unknown',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  subtitle: Text(
                    previewText,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  trailing: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      if (lastMessageAt != null)
                        Text(
                          _formatPreviewTime(lastMessageAt),
                          style: TextStyle(
                            fontSize: 11,
                            color: Colors.grey.shade600,
                          ),
                        ),
                      if (unreadCount > 0) ...[
                        const SizedBox(height: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 6,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: Theme.of(context).primaryColor,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            unreadCount > 99 ? '99+' : unreadCount.toString(),
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                  onTap: () {
                    setState(() {
                      _selectedConversationIndex = index;
                    });
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildMessageInput(Map<String, dynamic> conversation, bool isDesktop) {
    return Container(
      padding: EdgeInsets.all(isDesktop ? 20 : 12),
      decoration: BoxDecoration(
        color: Colors.white,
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
                hintText: 'Message ${conversation['userName']}...',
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
              onSubmitted: (_) => _sendMessage(conversation),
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
              onPressed: () => _sendMessage(conversation),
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
    );
  }

  Widget _buildAvatar(Map<String, dynamic> conversation, bool isDesktop) {
    final role = conversation['role'] as String;
    final isOnline = conversation['isOnline'] == true;
    return Stack(
      children: [
        CircleAvatar(
          radius: isDesktop ? 20 : 14,
          backgroundColor:
              role == 'admin' ? Colors.orange : Theme.of(context).primaryColor,
          child: Icon(
            role == 'admin' ? Icons.admin_panel_settings : Icons.person,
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
    );
  }

  Widget _buildConversationView(
    Map<String, dynamic> conversation,
    AuthService authService,
    MessagesService messagesService,
    bool isDesktop,
  ) {
    final conversationId = conversation['conversationId'] as String;
    final scrollController = _getScrollController(conversationId);
    final messageStream = _getMessageStream(conversationId, messagesService);

    return _ConversationView(
      key: ValueKey(conversationId),
      conversationId: conversationId,
      conversation: conversation,
      messageStream: messageStream,
      scrollController: scrollController,
      authService: authService,
      messagesService: messagesService,
      isDesktop: isDesktop,
      markedAsReadConversations: _markedAsReadConversations,
      onMarkedRead: _markConversationRead,
      buildMessageBubble: _buildMessageBubble,
    );
  }

  Widget _buildTabLabel(Map<String, dynamic> conversation, bool isDesktop) {
    final isOnline = conversation['isOnline'] == true;
    final role = conversation['role'] as String;
    final userName = conversation['userName'] as String;
    final unreadCount = conversation['unreadCount'] as int? ?? 0;

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Stack(
          children: [
            CircleAvatar(
              radius: isDesktop ? 20 : 14,
              backgroundColor: role == 'admin'
                  ? Colors.orange
                  : Theme.of(context).primaryColor,
              child: Icon(
                role == 'admin' ? Icons.admin_panel_settings : Icons.person,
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
            if (unreadCount > 0)
              Positioned(
                right: -2,
                top: -2,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
                  decoration: BoxDecoration(
                    color: Theme.of(context).primaryColor,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: Colors.white, width: 1),
                  ),
                  child: Text(
                    unreadCount > 99 ? '99+' : unreadCount.toString(),
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 9,
                      fontWeight: FontWeight.w600,
                    ),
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

  String _formatPreviewTime(DateTime timestamp) {
    final now = DateTime.now();
    final difference = now.difference(timestamp);

    if (difference.inMinutes < 1) {
      return 'Now';
    }
    if (difference.inHours < 1) {
      return '${difference.inMinutes}m';
    }
    if (difference.inHours < 24) {
      return '${difference.inHours}h';
    }
    return '${timestamp.day}/${timestamp.month}';
  }

  void _markConversationRead(String conversationId) {
    var updated = false;
    for (final conversation in _conversations) {
      if (conversation['conversationId'] == conversationId) {
        if ((conversation['unreadCount'] ?? 0) != 0) {
          conversation['unreadCount'] = 0;
          updated = true;
        }
        break;
      }
    }
    if (!updated || !mounted) {
      return;
    }
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      setState(() {});
    });
  }
}

// Separate stateful widget for each conversation to properly maintain state
class _ConversationView extends StatefulWidget {
  final String conversationId;
  final Map<String, dynamic> conversation;
  final Stream<List<Map<String, dynamic>>> messageStream;
  final ScrollController scrollController;
  final AuthService authService;
  final MessagesService messagesService;
  final bool isDesktop;
  final Set<String> markedAsReadConversations;
  final void Function(String conversationId) onMarkedRead;
  final Widget Function(Map<String, dynamic>, bool, bool) buildMessageBubble;

  const _ConversationView({
    super.key,
    required this.conversationId,
    required this.conversation,
    required this.messageStream,
    required this.scrollController,
    required this.authService,
    required this.messagesService,
    required this.isDesktop,
    required this.markedAsReadConversations,
    required this.onMarkedRead,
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
            widget.messagesService.markMessagesAsRead(
              widget.conversationId,
              widget.authService.currentUser!.uid,
            );
          });
          WidgetsBinding.instance.addPostFrameCallback((_) {
            widget.onMarkedRead(widget.conversationId);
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
