import { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { Send, Hash, LogOut, Plus, Users, X, MessageSquare, Reply } from 'lucide-react';
import './index.css';
import type { Message, User, ServerData, ChannelData, Member, UserStatus, Reaction } from './types';
import { MessageItem } from './components/MessageItem';

const API_URL = 'http://localhost:5000/api';
const SOCKET_SERVER_URL = 'http://localhost:5000';

/**
 * Helper to format a list of typing usernames into a readable sentence.
 * Example: ["Alex"] -> "Alex is typing..."
 *          ["Alex", "Sam"] -> "Alex and Sam are typing..."
 */
function formatTypingText(usernames: string[]): string {
  if (usernames.length === 0) return '';
  if (usernames.length === 1) return `${usernames[0]} is typing...`;
  if (usernames.length === 2) return `${usernames[0]} and ${usernames[1]} are typing...`;
  return `${usernames[0]}, ${usernames[1]}, and ${usernames.length - 2} other(s) are typing...`;
}

function App() {
  // --- AUTH & USER STATE ---
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [myStatus, setMyStatus] = useState<UserStatus>('online');

  const [isLoginView, setIsLoginView] = useState(true);
  const [authEmail, setAuthEmail] = useState('');
  const [authUsername, setAuthUsername] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');

  // --- SERVERS & CHANNELS STATE ---
  const [servers, setServers] = useState<ServerData[]>([]);
  const [activeServerId, setActiveServerId] = useState<string | null>(null);
  const [channels, setChannels] = useState<ChannelData[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);

  // --- MAIN CHAT STATE ---
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [replyingTo, setReplyingTo] = useState<Message | null>(null); // Quote-reply target
  const [typingUsers, setTypingUsers] = useState<string[]>([]); // Usernames typing in main channel

  // --- THREAD PANEL STATE ---
  const [activeThreadParent, setActiveThreadParent] = useState<Message | null>(null);
  const [threadMessages, setThreadMessages] = useState<Message[]>([]);
  const [threadInputValue, setThreadInputValue] = useState('');
  const [threadTypingUsers, setThreadTypingUsers] = useState<string[]>([]);

  // --- PRESENCE / MEMBERS SIDEBAR STATE ---
  const [members, setMembers] = useState<Member[]>([]);
  const [showMembersSidebar, setShowMembersSidebar] = useState(true);

  // --- MODALS ---
  const [showServerModal, setShowServerModal] = useState(false);
  const [newServerName, setNewServerName] = useState('');
  const [showChannelModal, setShowChannelModal] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [modalError, setModalError] = useState('');

  // --- REFS ---
  const socketRef = useRef<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);

  // Refs for typing debounce timers so we don't spam the server on every keystroke
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const threadTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isThreadTypingRef = useRef(false);

  // Keep a ref to activeChannelId & activeThreadParent for socket listeners
  const activeChannelIdRef = useRef<string | null>(null);
  activeChannelIdRef.current = activeChannelId;
  const activeThreadParentRef = useRef<Message | null>(null);
  activeThreadParentRef.current = activeThreadParent;

  // --- 1. LOAD SAVED SESSION ON MOUNT ---
  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    if (savedToken && savedUser) {
      setToken(savedToken);
      setUser(JSON.parse(savedUser));
    }
  }, []);

  // --- 2. FETCH SERVERS WHEN LOGGED IN ---
  useEffect(() => {
    if (user && token) {
      fetchServers();
    }
  }, [user, token]);

  // --- 3. FETCH CHANNELS WHEN SERVER CHANGES ---
  useEffect(() => {
    if (activeServerId && token) {
      fetchChannels(activeServerId);
    } else {
      setChannels([]);
      setActiveChannelId(null);
    }
  }, [activeServerId, token]);

  // --- 4. SOCKET.IO CONNECTION & EVENT LISTENERS ---
  useEffect(() => {
    if (!user || !token) return;

    // Connect with JWT token in handshake.auth (verified by backend io.use middleware)
    if (!socketRef.current) {
      socketRef.current = io(SOCKET_SERVER_URL, {
        auth: { token }
      });
    }

    const socket = socketRef.current;

    // Helper to format timestamps consistently
    const withTimestamp = (msg: Message): Message => ({
      ...msg,
      timestamp: new Date(msg.createdAt || Date.now()).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      })
    });

    // Handle invalid/expired token on socket connection
    socket.off('connect_error');
    socket.on('connect_error', (err) => {
      if (err.message.includes('Authentication error')) {
        handleLogout();
        setAuthError('Session expired. Please log in again.');
      }
    });

    // Clear old listeners before registering (prevents duplicate events on re-render)
    socket.off('messageHistory');
    socket.off('receiveMessage');
    socket.off('messageUpdated');
    socket.off('messageDeleted');
    socket.off('messageReactionUpdated');
    socket.off('threadHistory');
    socket.off('receiveThreadMessage');
    socket.off('threadCountUpdated');
    socket.off('userTyping');
    socket.off('userStoppedTyping');
    socket.off('membersList');
    socket.off('presenceUpdate');

    // Channel message history
    socket.on('messageHistory', (history: Message[]) => {
      setMessages(history.map(withTimestamp));
    });

    // New channel message
    socket.on('receiveMessage', (message: Message) => {
      setMessages((prev) => [...prev, withTimestamp(message)]);
    });

    // Message edited (could be in main channel or inside an open thread)
    socket.on('messageUpdated', (updated: Message) => {
      const formatted = withTimestamp(updated);
      if (updated.parentMessageId) {
        setThreadMessages((prev) =>
          prev.map((m) => (m._id === updated._id ? formatted : m))
        );
      } else {
        setMessages((prev) =>
          prev.map((m) => (m._id === updated._id ? formatted : m))
        );
        // Also update the thread header if the parent message itself was edited
        setActiveThreadParent((prev) =>
          prev && prev._id === updated._id ? formatted : prev
        );
      }
    });

    // Message soft-deleted
    socket.on(
      'messageDeleted',
      (payload: { messageId: string; parentMessageId: string | null; text: string; isDeleted: boolean }) => {
        const applyDelete = (list: Message[]) =>
          list.map((m) =>
            m._id === payload.messageId
              ? { ...m, text: payload.text, isDeleted: true }
              : m
          );

        if (payload.parentMessageId) {
          setThreadMessages(applyDelete);
        } else {
          setMessages(applyDelete);
          setActiveThreadParent((prev) =>
            prev && prev._id === payload.messageId
              ? { ...prev, text: payload.text, isDeleted: true }
              : prev
          );
        }
      }
    );

    // Emoji reactions updated
    socket.on(
      'messageReactionUpdated',
      (payload: { messageId: string; reactions: Reaction[]; parentMessageId: string | null }) => {
        const applyReactions = (list: Message[]) =>
          list.map((m) =>
            m._id === payload.messageId ? { ...m, reactions: payload.reactions } : m
          );

        if (payload.parentMessageId) {
          setThreadMessages(applyReactions);
        } else {
          setMessages(applyReactions);
          setActiveThreadParent((prev) =>
            prev && prev._id === payload.messageId
              ? { ...prev, reactions: payload.reactions }
              : prev
          );
        }
      }
    );

    // Thread history loaded
    socket.on('threadHistory', (data: { parentMessageId: string; replies: Message[] }) => {
      if (activeThreadParentRef.current?._id === data.parentMessageId) {
        setThreadMessages(data.replies.map(withTimestamp));
      }
    });

    // New reply inside the currently open thread
    socket.on('receiveThreadMessage', (reply: Message) => {
      setThreadMessages((prev) => [...prev, withTimestamp(reply)]);
    });

    // Update "X replies" badge in the main channel when someone replies in a thread
    socket.on(
      'threadCountUpdated',
      (data: { messageId: string; threadReplyCount: number; lastReplyAt: string }) => {
        setMessages((prev) =>
          prev.map((m) =>
            m._id === data.messageId
              ? { ...m, threadReplyCount: data.threadReplyCount, lastReplyAt: data.lastReplyAt }
              : m
          )
        );
      }
    );

    // Typing indicators (handles both channel & thread)
    socket.on(
      'userTyping',
      (data: { username: string; channelId: string; parentMessageId: string | null }) => {
        if (data.parentMessageId) {
          if (activeThreadParentRef.current?._id === data.parentMessageId) {
            setThreadTypingUsers((prev) =>
              prev.includes(data.username) ? prev : [...prev, data.username]
            );
          }
        } else if (activeChannelIdRef.current === data.channelId) {
          setTypingUsers((prev) =>
            prev.includes(data.username) ? prev : [...prev, data.username]
          );
        }
      }
    );

    socket.on(
      'userStoppedTyping',
      (data: { username: string; channelId: string; parentMessageId: string | null }) => {
        if (data.parentMessageId) {
          setThreadTypingUsers((prev) => prev.filter((u) => u !== data.username));
        } else {
          setTypingUsers((prev) => prev.filter((u) => u !== data.username));
        }
      }
    );

    // Online / Offline presence
    socket.on('membersList', (list: Member[]) => {
      setMembers(list);
    });

    socket.on(
      'presenceUpdate',
      (data: { userId: string; username: string; status: UserStatus; lastSeen?: string }) => {
        setMembers((prev) => {
          const exists = prev.some((m) => m._id === data.userId);
          if (!exists) {
            return [...prev, { _id: data.userId, username: data.username, status: data.status }];
          }
          return prev.map((m) =>
            m._id === data.userId
              ? { ...m, status: data.status, lastSeen: data.lastSeen || m.lastSeen }
              : m
          );
        });
      }
    );

    // Join the active channel whenever activeChannelId changes
    if (activeChannelId) {
      socket.emit('joinChannel', activeChannelId);
      setMessages([]);
      setTypingUsers([]);
      setReplyingTo(null);
      setActiveThreadParent(null);
      setThreadMessages([]);
    }
  }, [user, token, activeChannelId]);

  // Auto-scroll main chat and thread panel
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages]);

  // --- API CALLS ---
  const fetchServers = async () => {
    try {
      const res = await fetch(`${API_URL}/servers`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401 || res.status === 403) {
        handleLogout();
        setAuthError('Session expired. Please log in again.');
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setServers(data);
        if (data.length > 0 && !activeServerId) {
          setActiveServerId(data[0]._id);
        }
      }
    } catch {
      console.error('Failed to fetch servers');
    }
  };

  const fetchChannels = async (serverId: string) => {
    try {
      const res = await fetch(`${API_URL}/channels/${serverId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setChannels(data);
        if (data.length > 0) {
          setActiveChannelId(data[0]._id);
        } else {
          setActiveChannelId(null);
        }
      }
    } catch {
      console.error('Failed to fetch channels');
    }
  };

  const handleCreateServer = async () => {
    if (!newServerName.trim()) {
      setModalError('Please enter a server name.');
      return;
    }
    setModalError('');
    try {
      const res = await fetch(`${API_URL}/servers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ name: newServerName.trim() })
      });
      const data = await res.json();
      if (res.ok) {
        setShowServerModal(false);
        setNewServerName('');
        if (data.server?._id) {
          setActiveServerId(data.server._id);
        }
        fetchServers();
      } else if (res.status === 401 || res.status === 403) {
        setShowServerModal(false);
        handleLogout();
        setAuthError('Session expired. Please log in again.');
      } else {
        setModalError(data.error || 'Failed to create server.');
      }
    } catch {
      setModalError('Cannot reach backend server (port 5000). Make sure the backend is running.');
    }
  };

  const handleCreateChannel = async () => {
    if (!newChannelName.trim() || !activeServerId) {
      setModalError('Please enter a channel name.');
      return;
    }
    setModalError('');
    try {
      const res = await fetch(`${API_URL}/channels`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ name: newChannelName.trim(), serverId: activeServerId })
      });
      const data = await res.json();
      if (res.ok) {
        setShowChannelModal(false);
        setNewChannelName('');
        fetchChannels(activeServerId);
      } else if (res.status === 401 || res.status === 403) {
        setShowChannelModal(false);
        handleLogout();
        setAuthError('Session expired. Please log in again.');
      } else {
        setModalError(data.error || 'Failed to create channel.');
      }
    } catch {
      setModalError('Cannot reach backend server (port 5000). Make sure the backend is running.');
    }
  };

  // --- AUTH HANDLERS ---
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    const endpoint = isLoginView ? '/auth/login' : '/auth/register';
    const body = isLoginView
      ? { email: authEmail, password: authPassword }
      : { email: authEmail, username: authUsername, password: authPassword };

    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await response.json();
      if (!response.ok) {
        setAuthError(data.error || 'Authentication failed');
        return;
      }
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
    } catch {
      setAuthError('Network error. Is the backend running?');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
    setMessages([]);
    setServers([]);
    setChannels([]);
    setMembers([]);
    setActiveServerId(null);
    setActiveChannelId(null);
    setActiveThreadParent(null);
    socketRef.current?.disconnect();
    socketRef.current = null;
  };

  // --- TYPING INDICATOR HELPERS ---
  const handleChannelInputChange = (value: string) => {
    setInputValue(value);
    if (!socketRef.current || !activeChannelId) return;

    if (!isTypingRef.current && value.trim()) {
      isTypingRef.current = true;
      socketRef.current.emit('typingStart', { channelId: activeChannelId });
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      if (isTypingRef.current && socketRef.current && activeChannelId) {
        isTypingRef.current = false;
        socketRef.current.emit('typingStop', { channelId: activeChannelId });
      }
    }, 2000);
  };

  const handleThreadInputChange = (value: string) => {
    setThreadInputValue(value);
    if (!socketRef.current || !activeChannelId || !activeThreadParent) return;

    if (!isThreadTypingRef.current && value.trim()) {
      isThreadTypingRef.current = true;
      socketRef.current.emit('typingStart', {
        channelId: activeChannelId,
        parentMessageId: activeThreadParent._id
      });
    }

    if (threadTypingTimeoutRef.current) clearTimeout(threadTypingTimeoutRef.current);
    threadTypingTimeoutRef.current = setTimeout(() => {
      if (isThreadTypingRef.current && socketRef.current && activeChannelId && activeThreadParent) {
        isThreadTypingRef.current = false;
        socketRef.current.emit('typingStop', {
          channelId: activeChannelId,
          parentMessageId: activeThreadParent._id
        });
      }
    }, 2000);
  };

  // --- MESSAGE & THREAD ACTION HANDLERS ---
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || !socketRef.current || !activeChannelId) return;

    socketRef.current.emit('sendMessage', {
      text: inputValue.trim(),
      channelId: activeChannelId,
      replyTo: replyingTo?._id || null
    });

    // Clear typing indicator immediately on send
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (isTypingRef.current) {
      isTypingRef.current = false;
      socketRef.current.emit('typingStop', { channelId: activeChannelId });
    }

    setInputValue('');
    setReplyingTo(null);
  };

  const handleSendThreadMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!threadInputValue.trim() || !socketRef.current || !activeChannelId || !activeThreadParent) {
      return;
    }

    socketRef.current.emit('sendMessage', {
      text: threadInputValue.trim(),
      channelId: activeChannelId,
      parentMessageId: activeThreadParent._id
    });

    if (threadTypingTimeoutRef.current) clearTimeout(threadTypingTimeoutRef.current);
    if (isThreadTypingRef.current) {
      isThreadTypingRef.current = false;
      socketRef.current.emit('typingStop', {
        channelId: activeChannelId,
        parentMessageId: activeThreadParent._id
      });
    }

    setThreadInputValue('');
  };

  const handleOpenThread = (parentMsg: Message) => {
    if (!socketRef.current) return;
    if (activeThreadParent && activeThreadParent._id !== parentMsg._id) {
      socketRef.current.emit('leaveThread', activeThreadParent._id);
    }
    setActiveThreadParent(parentMsg);
    setThreadMessages([]);
    setThreadTypingUsers([]);
    socketRef.current.emit('joinThread', parentMsg._id);
  };

  const handleCloseThread = () => {
    if (activeThreadParent && socketRef.current) {
      socketRef.current.emit('leaveThread', activeThreadParent._id);
    }
    setActiveThreadParent(null);
    setThreadMessages([]);
    setThreadTypingUsers([]);
  };

  const handleEditMessage = (messageId: string, newText: string) => {
    socketRef.current?.emit('editMessage', { messageId, newText });
  };

  const handleDeleteMessage = (messageId: string) => {
    socketRef.current?.emit('deleteMessage', { messageId });
  };

  const handleToggleReaction = (messageId: string, emoji: string) => {
    socketRef.current?.emit('toggleReaction', { messageId, emoji });
  };

  const handleStatusChange = (newStatus: UserStatus) => {
    setMyStatus(newStatus);
    socketRef.current?.emit('updateStatus', newStatus);
  };

  // Helper to look up a message author's live online/offline status
  const getAuthorStatus = (authorId?: string | null): UserStatus | undefined => {
    if (!authorId) return undefined;
    return members.find((m) => m._id === authorId)?.status;
  };

  // --- LOGIN / REGISTER VIEW ---
  if (!user || !token) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <h2>{isLoginView ? 'Welcome Back' : 'Create an Account'}</h2>
          {authError && <div className="auth-error">{authError}</div>}
          <form className="auth-form" onSubmit={handleAuthSubmit}>
            {!isLoginView && (
              <input
                type="text"
                className="auth-input"
                placeholder="Username"
                value={authUsername}
                onChange={(e) => setAuthUsername(e.target.value)}
                required
              />
            )}
            <input
              type="email"
              className="auth-input"
              placeholder="Email"
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
              required
            />
            <input
              type="password"
              className="auth-input"
              placeholder="Password"
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
              required
            />
            <button type="submit" className="auth-btn">
              {isLoginView ? 'Login' : 'Register'}
            </button>
          </form>
          <div
            className="auth-toggle"
            onClick={() => {
              setIsLoginView(!isLoginView);
              setAuthError('');
            }}
          >
            {isLoginView ? 'Need an account? Register' : 'Already have an account? Login'}
          </div>
        </div>
      </div>
    );
  }

  const activeServerName = servers.find((s) => s._id === activeServerId)?.name || 'Server';
  const activeChannelName = channels.find((c) => c._id === activeChannelId)?.name || 'channel';

  const onlineMembers = members.filter((m) => m.status !== 'offline');
  const offlineMembers = members.filter((m) => m.status === 'offline');

  return (
    <div className="app-container">
      {/* 1. SERVER SIDEBAR */}
      <div className="sidebar">
        {servers.map((server) => (
          <div
            key={server._id}
            className={`server-icon ${activeServerId === server._id ? 'active' : ''}`}
            onClick={() => setActiveServerId(server._id)}
            title={server.name}
          >
            {server.name.charAt(0).toUpperCase()}
          </div>
        ))}

        <div
          className="server-icon"
          onClick={() => {
            setModalError('');
            setShowServerModal(true);
          }}
          title="Add Server"
        >
          <Plus size={24} />
        </div>

        <div className="server-icon logout-btn" onClick={handleLogout} title="Logout">
          <LogOut size={20} />
        </div>
      </div>

      {/* 2. CHANNEL SIDEBAR + USER STATUS FOOTER */}
      {activeServerId && (
        <div className="channel-sidebar">
          <div className="channel-sidebar-header">{activeServerName}</div>

          <div className="channel-category">
            <span className="category-name">TEXT CHANNELS</span>
            <button
              className="add-channel-icon"
              onClick={() => {
                setModalError('');
                setShowChannelModal(true);
              }}
              title="Create Channel"
            >
              <Plus size={16} />
            </button>
          </div>

          <div className="channel-list">
            {channels.map((channel) => (
              <div
                key={channel._id}
                className={`channel-item ${activeChannelId === channel._id ? 'active' : ''}`}
                onClick={() => setActiveChannelId(channel._id)}
              >
                <Hash size={18} className="channel-hash" />
                <span className="channel-name">{channel.name}</span>
              </div>
            ))}
          </div>

          {/* Current User Profile & Status Switcher */}
          <div className="user-profile-bar">
            <div className="avatar-wrapper">
              <div className="avatar small">{user.username.charAt(0).toUpperCase()}</div>
              <span className={`status-dot ${myStatus}`} />
            </div>
            <div className="user-profile-info">
              <span className="user-profile-name">{user.username}</span>
              <select
                className="status-select"
                value={myStatus}
                onChange={(e) => handleStatusChange(e.target.value as UserStatus)}
              >
                <option value="online">Online</option>
                <option value="idle">Idle</option>
                <option value="dnd">Do Not Disturb</option>
                <option value="offline">Invisible</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* 3. MAIN CHAT AREA */}
      <div className="main-chat">
        {activeChannelId ? (
          <>
            <div className="chat-header">
              <div className="chat-header-left">
                <Hash size={24} className="header-hash" />
                <span>{activeChannelName}</span>
              </div>
              <button
                className={`header-toggle-btn ${showMembersSidebar ? 'active' : ''}`}
                onClick={() => setShowMembersSidebar((prev) => !prev)}
                title="Toggle Members List"
              >
                <Users size={20} />
              </button>
            </div>

            <div className="message-list">
              {messages.length === 0 ? (
                <div className="empty-channel">
                  <div className="empty-icon-wrapper">
                    <Hash size={48} />
                  </div>
                  <h3>Welcome to #{activeChannelName}!</h3>
                  <p>This is the start of the #{activeChannelName} channel.</p>
                </div>
              ) : (
                messages.map((msg) => (
                  <MessageItem
                    key={msg._id}
                    msg={msg}
                    currentUserId={user.id}
                    authorStatus={getAuthorStatus(msg.authorId)}
                    onReply={(target) => setReplyingTo(target)}
                    onOpenThread={handleOpenThread}
                    onEdit={handleEditMessage}
                    onDelete={handleDeleteMessage}
                    onToggleReaction={handleToggleReaction}
                  />
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Typing Indicator & Input Area */}
            <div className="input-area">
              {typingUsers.length > 0 && (
                <div className="typing-indicator">
                  <span className="typing-dots">
                    <span />
                    <span />
                    <span />
                  </span>
                  <span>{formatTypingText(typingUsers)}</span>
                </div>
              )}

              {replyingTo && (
                <div className="replying-banner">
                  <div className="replying-banner-text">
                    <Reply size={14} />
                    <span>
                      Replying to <strong>@{replyingTo.user.replace(' [BOT]', '')}</strong>:{' '}
                      {replyingTo.text.slice(0, 60)}
                      {replyingTo.text.length > 60 ? '...' : ''}
                    </span>
                  </div>
                  <button
                    className="cancel-reply-btn"
                    onClick={() => setReplyingTo(null)}
                    title="Cancel Reply"
                  >
                    <X size={15} />
                  </button>
                </div>
              )}

              <form onSubmit={handleSendMessage} className="input-wrapper">
                <input
                  type="text"
                  className="chat-input"
                  placeholder={`Message #${activeChannelName}`}
                  value={inputValue}
                  onChange={(e) => handleChannelInputChange(e.target.value)}
                />
                <button type="submit" className="send-btn" disabled={!inputValue.trim()}>
                  <Send size={18} />
                </button>
              </form>
            </div>
          </>
        ) : (
          <div className="empty-state">
            <div className="empty-icon-wrapper">
              <Hash size={64} />
            </div>
            <h2>No Channel Selected</h2>
            <p>Select a channel from the sidebar or create a new one to start chatting!</p>
          </div>
        )}
      </div>

      {/* 4. DISCUSSION THREAD SIDE PANEL */}
      {activeThreadParent && (
        <div className="thread-panel">
          <div className="thread-header">
            <div className="thread-header-title">
              <MessageSquare size={18} />
              <span>Thread</span>
            </div>
            <button className="close-thread-btn" onClick={handleCloseThread} title="Close Thread">
              <X size={18} />
            </button>
          </div>

          <div className="thread-messages">
            {/* Parent message at the top of the thread */}
            <div className="thread-parent-wrapper">
              <MessageItem
                msg={activeThreadParent}
                currentUserId={user.id}
                authorStatus={getAuthorStatus(activeThreadParent.authorId)}
                isThreadView={true}
                onEdit={handleEditMessage}
                onDelete={handleDeleteMessage}
                onToggleReaction={handleToggleReaction}
              />
              <div className="thread-divider">
                <span>
                  {threadMessages.length}{' '}
                  {threadMessages.length === 1 ? 'Reply' : 'Replies'}
                </span>
              </div>
            </div>

            {threadMessages.map((reply) => (
              <MessageItem
                key={reply._id}
                msg={reply}
                currentUserId={user.id}
                authorStatus={getAuthorStatus(reply.authorId)}
                isThreadView={true}
                onEdit={handleEditMessage}
                onDelete={handleDeleteMessage}
                onToggleReaction={handleToggleReaction}
              />
            ))}
            <div ref={threadEndRef} />
          </div>

          <div className="input-area thread-input-area">
            {threadTypingUsers.length > 0 && (
              <div className="typing-indicator">
                <span className="typing-dots">
                  <span />
                  <span />
                  <span />
                </span>
                <span>{formatTypingText(threadTypingUsers)}</span>
              </div>
            )}

            <form onSubmit={handleSendThreadMessage} className="input-wrapper">
              <input
                type="text"
                className="chat-input"
                placeholder="Reply in thread..."
                value={threadInputValue}
                onChange={(e) => handleThreadInputChange(e.target.value)}
              />
              <button type="submit" className="send-btn" disabled={!threadInputValue.trim()}>
                <Send size={18} />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 5. MEMBERS SIDEBAR (ONLINE / OFFLINE STATUS) */}
      {showMembersSidebar && (
        <div className="members-sidebar">
          <div className="members-section-title">ONLINE — {onlineMembers.length}</div>
          {onlineMembers.map((member) => (
            <div key={member._id} className="member-item">
              <div className="avatar-wrapper">
                <div className="avatar small">{member.username.charAt(0).toUpperCase()}</div>
                <span className={`status-dot ${member.status}`} />
              </div>
              <span className="member-name">{member.username}</span>
              {member.isBot && <span className="bot-badge">APP</span>}
            </div>
          ))}

          <div className="members-section-title" style={{ marginTop: '16px' }}>
            OFFLINE — {offlineMembers.length}
          </div>
          {offlineMembers.map((member) => (
            <div key={member._id} className="member-item offline">
              <div className="avatar-wrapper">
                <div className="avatar small">{member.username.charAt(0).toUpperCase()}</div>
                <span className="status-dot offline" />
              </div>
              <span className="member-name">{member.username}</span>
              {member.isBot && <span className="bot-badge">APP</span>}
            </div>
          ))}
        </div>
      )}

      {/* MODALS */}
      {showServerModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3>Create a Server</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Your server is where you and your friends hang out.
            </p>
            {modalError && <div className="auth-error">{modalError}</div>}
            <input
              autoFocus
              type="text"
              placeholder="Server Name"
              value={newServerName}
              onChange={(e) => setNewServerName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreateServer()}
            />
            <div className="modal-actions">
              <button className="btn-cancel" onClick={() => setShowServerModal(false)}>
                Cancel
              </button>
              <button className="btn-primary" onClick={handleCreateServer}>
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {showChannelModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3>Create a Channel</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Channels are where your team communicates.
            </p>
            {modalError && <div className="auth-error">{modalError}</div>}
            <input
              autoFocus
              type="text"
              placeholder="new-channel"
              value={newChannelName}
              onChange={(e) =>
                setNewChannelName(e.target.value.toLowerCase().replace(/\s+/g, '-'))
              }
              onKeyDown={(e) => e.key === 'Enter' && handleCreateChannel()}
            />
            <div className="modal-actions">
              <button className="btn-cancel" onClick={() => setShowChannelModal(false)}>
                Cancel
              </button>
              <button className="btn-primary" onClick={handleCreateChannel}>
                Create
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
