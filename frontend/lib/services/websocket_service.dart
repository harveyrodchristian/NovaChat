import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:web_socket_channel/web_socket_channel.dart';
import 'package:web_socket_channel/status.dart' as status;

class Message {
  final String sender;
  final String recipient;
  final String content;
  final DateTime timestamp;
  final String type;

  Message({
    required this.sender,
    required this.recipient,
    required this.content,
    required this.timestamp,
    required this.type,
  });

  factory Message.fromJson(Map<String, dynamic> json) {
    return Message(
      sender: json['sender'] ?? '',
      recipient: json['recipient'] ?? '',
      content: json['content'] ?? '',
      timestamp: json['timestamp'] != null 
          ? DateTime.parse(json['timestamp']) 
          : DateTime.now(),
      type: json['type'] ?? 'chat',
    );
  }

  Map<String, dynamic> toJson() => {
    'sender': sender,
    'recipient': recipient,
    'content': content,
    'timestamp': timestamp.toIso8601String(),
    'type': type,
  };
}

class WebSocketService extends ChangeNotifier {
  WebSocketChannel? _channel;
  bool _isConnected = false;
  String? _username;
  final List<Message> _messages = [];
  StreamSubscription? _subscription;
  Timer? _reconnectTimer;

  bool get isConnected => _isConnected;
  List<Message> get messages => List.unmodifiable(_messages);

  // Connect to Go WebSocket Server
  void connect(String username) {
    if (_isConnected && _username == username) return;
    
    _username = username;
    _disconnectInternal();

    final wsUrl = Uri.parse('ws://localhost:8082/ws?username=$username');
    if (kDebugMode) {
      print('[WebSocket] Connecting to $wsUrl');
    }

    try {
      _channel = WebSocketChannel.connect(wsUrl);
      _isConnected = true;
      notifyListeners();

      _subscription = _channel!.stream.listen(
        (data) {
          _handleIncomingMessage(data);
        },
        onError: (err) {
          if (kDebugMode) {
            print('[WebSocket] Connection error: $err');
          }
          _handleDisconnect();
        },
        onDone: () {
          if (kDebugMode) {
            print('[WebSocket] Connection closed by server');
          }
          _handleDisconnect();
        },
      );
    } catch (e) {
      if (kDebugMode) {
        print('[WebSocket] Connection setup failed: $e');
      }
      _handleDisconnect();
    }
  }

  void _handleIncomingMessage(dynamic data) {
    try {
      final Map<String, dynamic> jsonMap = jsonDecode(data.toString());
      final message = Message.fromJson(jsonMap);
      
      _messages.add(message);
      notifyListeners();
    } catch (e) {
      if (kDebugMode) {
        print('[WebSocket] Failed to parse incoming message: $e');
      }
    }
  }

  void sendMessage(String recipient, String content, {String type = 'chat'}) {
    if (!_isConnected || _channel == null || _username == null) {
      if (kDebugMode) {
        print('[WebSocket] Cannot send message: not connected');
      }
      return;
    }

    final message = Message(
      sender: _username!,
      recipient: recipient,
      content: content,
      timestamp: DateTime.now(),
      type: type,
    );

    _channel!.sink.add(jsonEncode(message.toJson()));
  }

  void _handleDisconnect() {
    _isConnected = false;
    notifyListeners();
    _reconnectTimer?.cancel();
    
    // Attempt reconnect every 5 seconds if a username is set
    if (_username != null) {
      _reconnectTimer = Timer(const Duration(seconds: 5), () {
        if (kDebugMode) {
          print('[WebSocket] Retrying connection...');
        }
        connect(_username!);
      });
    }
  }

  void _disconnectInternal() {
    _subscription?.cancel();
    _subscription = null;
    _channel?.sink.close(status.goingAway);
    _channel = null;
    _isConnected = false;
  }

  void disconnect() {
    _username = null;
    _reconnectTimer?.cancel();
    _reconnectTimer = null;
    _disconnectInternal();
    notifyListeners();
  }

  @override
  void dispose() {
    disconnect();
    super.dispose();
  }
}
