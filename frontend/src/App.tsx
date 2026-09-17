import { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { Send, Server as ServerIcon, Hash, LogOut, Plus } from 'lucide-react';
import './index.css';

// --- INTERFACES ---
interface Message {
  user: string;
  text: string;
  channelId: string;
  createdAt?: string;
  timestamp?: string;
}

interface User {
  id: string;
  username: string;
  email: string;
}

interface ServerData {
  _id: string;
  name: string;
}

interface ChannelData {
  _id: string;
  name: string;
  serverId: string;
}

const API_URL = 'http://localhost:5000/api';
const SOCKET_SERVER_URL = 'http://localhost:5000';

function App() {
  // --- STATE ---
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  
  // Auth State
  const [isLoginView, setIsLoginView] = useState(true);
  const [authEmail, setAuthEmail] = useState('');
  const [authUsername, setAuthUsername] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');

  // Data State
  const [servers, setServers] = useState<ServerData[]>([]);
  const [activeServerId, setActiveServerId] = useState<string | null>(null);
  
  const [channels, setChannels] = useState<ChannelData[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);

  // Chat State
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const socketRef = useRef<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Modal State
  const [showServerModal, setShowServerModal] = useState(false);
  const [newServerName, setNewServerName] = useState('');
  const [showChannelModal, setShowChannelModal] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');

  // --- LIFECYCLE ---
  // 1. Check local storage on mount
  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    if (savedToken && savedUser) {
      setToken(savedToken);
      setUser(JSON.parse(savedUser));
    }
  }, []);

  // 2. Fetch Servers when user logs in
  useEffect(() => {
    if (user && token) {
      fetchServers();
    }
  }, [user, token]);

  // 3. Fetch Channels when activeServerId changes
  useEffect(() => {
    if (activeServerId && token) {
      fetchChannels(activeServerId);
    } else {
      setChannels([]);
      setActiveChannelId(null);
    }
  }, [activeServerId, token]);

  // 4. Socket connection & join channel
  useEffect(() => {
    if (!user) return; 

    // Connect if not connected
    if (!socketRef.current) {
      socketRef.current = io(SOCKET_SERVER_URL);
    }

    // Set up listeners ONLY ONCE
    const socket = socketRef.current;
    
    // Remove previous listeners to avoid duplicates
    socket.off('messageHistory');
    socket.off('receiveMessage');

    socket.on('messageHistory', (history: Message[]) => {
      const formattedHistory = history.map(msg => ({
        ...msg,
        timestamp: new Date(msg.createdAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }));
      setMessages(formattedHistory);
    });

    socket.on('receiveMessage', (message: Omit<Message, 'timestamp'>) => {
      // Only add message if it belongs to the active channel
      // (The server room logic handles this, but double check on client is good)
      setMessages((prev) => [
        ...prev, 
        { ...message, timestamp: new Date(message.createdAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }
      ]);
    });

    // If we have an active channel, join it
    if (activeChannelId) {
      socket.emit('joinChannel', activeChannelId);
      // Clear previous messages until history loads
      setMessages([]);
    }

    return () => {
      // Cleanup happens on unmount
    };
  }, [user, activeChannelId]);

  // Scroll to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);


  // --- API CALLS ---
  const fetchServers = async () => {
    try {
      const res = await fetch(`${API_URL}/servers`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setServers(data);
        if (data.length > 0 && !activeServerId) {
          setActiveServerId(data[0]._id);
        }
      }
    } catch (e) {
      console.error("Failed to fetch servers");
    }
  };

  const fetchChannels = async (serverId: string) => {
    try {
      const res = await fetch(`${API_URL}/channels/${serverId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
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
    } catch (e) {
      console.error("Failed to fetch channels");
    }
  };

  const handleCreateServer = async () => {
    if (!newServerName.trim()) return;
    try {
      const res = await fetch(`${API_URL}/servers`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ name: newServerName })
      });
      if (res.ok) {
        setShowServerModal(false);
        setNewServerName('');
        fetchServers(); // Refresh list
      }
    } catch (e) {
      console.error("Failed to create server");
    }
  };

  const handleCreateChannel = async () => {
    if (!newChannelName.trim() || !activeServerId) return;
    try {
      const res = await fetch(`${API_URL}/channels`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ name: newChannelName, serverId: activeServerId })
      });
      if (res.ok) {
        setShowChannelModal(false);
        setNewChannelName('');
        fetchChannels(activeServerId); // Refresh list
      }
    } catch (e) {
      console.error("Failed to create channel");
    }
  };


  // --- HANDLERS ---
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
        body: JSON.stringify(body),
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
    } catch (err) {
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
    setActiveServerId(null);
    setActiveChannelId(null);
    socketRef.current?.disconnect();
    socketRef.current = null;
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputValue.trim() && socketRef.current && user && activeChannelId) {
      socketRef.current.emit('sendMessage', {
        user: user.username, 
        text: inputValue.trim(),
        channelId: activeChannelId
      });
      setInputValue('');
    }
  };


  // --- RENDER LOGIC ---

  if (!user || !token) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <h2>{isLoginView ? 'Welcome Back' : 'Create an Account'}</h2>
          {authError && <div className="auth-error">{authError}</div>}
          <form className="auth-form" onSubmit={handleAuthSubmit}>
            {!isLoginView && (
              <input type="text" className="auth-input" placeholder="Username" value={authUsername} onChange={(e) => setAuthUsername(e.target.value)} required />
            )}
            <input type="email" className="auth-input" placeholder="Email" value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} required />
            <input type="password" className="auth-input" placeholder="Password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} required />
            <button type="submit" className="auth-btn">{isLoginView ? 'Login' : 'Register'}</button>
          </form>
          <div className="auth-toggle" onClick={() => { setIsLoginView(!isLoginView); setAuthError(''); }}>
            {isLoginView ? "Need an account? Register" : "Already have an account? Login"}
          </div>
        </div>
      </div>
    );
  }

  const activeServerName = servers.find(s => s._id === activeServerId)?.name || 'Server';
  const activeChannelName = channels.find(c => c._id === activeChannelId)?.name || 'channel';

  return (
    <div className="app-container">
      {/* 1. SERVER SIDEBAR */}
      <div className="sidebar">
        {servers.map(server => (
          <div 
            key={server._id}
            className={`server-icon ${activeServerId === server._id ? 'active' : ''}`}
            onClick={() => setActiveServerId(server._id)}
            title={server.name}
          >
            {server.name.charAt(0).toUpperCase()}
          </div>
        ))}
        
        <div className="server-icon" onClick={() => setShowServerModal(true)} title="Add Server">
          <Plus size={24} />
        </div>
        
        <div className="server-icon logout-btn" onClick={handleLogout} title="Logout">
          <LogOut size={20} />
        </div>
      </div>

      {/* 2. CHANNEL SIDEBAR */}
      {activeServerId && (
        <div className="channel-sidebar">
          <div className="channel-sidebar-header">
            {activeServerName}
          </div>
          
          <div className="channel-category">
            <span className="category-name">TEXT CHANNELS</span>
            <button className="add-channel-icon" onClick={() => setShowChannelModal(true)} title="Create Channel">
              <Plus size={16} />
            </button>
          </div>

          <div className="channel-list">
            {channels.map(channel => (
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
        </div>
      )}

      {/* 3. MAIN CHAT AREA */}
      <div className="main-chat">
        {activeChannelId ? (
          <>
            <div className="chat-header">
              <Hash size={24} className="header-hash" />
              <span>{activeChannelName}</span>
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
                messages.map((msg, index) => (
                  <div key={index} className="message-item">
                    <div className="avatar">
                      {msg.user.charAt(0).toUpperCase()}
                    </div>
                    <div className="message-content">
                      <div className="message-header">
                        <span className={`username ${msg.user.includes('[BOT]') || msg.user.includes('DevBot') ? 'bot' : ''}`}>
                          {msg.user.replace(' [BOT]', '')}
                        </span>
                        {msg.user.includes('[BOT]') && (
                          <span className="bot-badge">APP</span>
                        )}
                        <span className="timestamp">{msg.timestamp}</span>
                      </div>
                      <div className={`text ${msg.user.includes('[BOT]') || msg.user.includes('DevBot') ? 'bot-text' : ''}`}>
                        {msg.text}
                      </div>
                    </div>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="input-area">
              <form onSubmit={handleSendMessage} className="input-wrapper">
                <input
                  type="text"
                  className="chat-input"
                  placeholder={`Message #${activeChannelName}`}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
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

      {/* MODALS */}
      {showServerModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3>Create a Server</h3>
            <p style={{color: 'var(--text-secondary)', fontSize: '0.9rem'}}>Your server is where you and your friends hang out.</p>
            <input 
              autoFocus
              type="text" 
              placeholder="Server Name" 
              value={newServerName} 
              onChange={e => setNewServerName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleCreateServer()}
            />
            <div className="modal-actions">
              <button className="btn-cancel" onClick={() => setShowServerModal(false)}>Cancel</button>
              <button className="btn-primary" onClick={handleCreateServer}>Create</button>
            </div>
          </div>
        </div>
      )}

      {showChannelModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3>Create a Channel</h3>
            <p style={{color: 'var(--text-secondary)', fontSize: '0.9rem'}}>Channels are where your team communicates.</p>
            <input 
              autoFocus
              type="text" 
              placeholder="new-channel" 
              value={newChannelName} 
              onChange={e => setNewChannelName(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
              onKeyDown={e => e.key === 'Enter' && handleCreateChannel()}
            />
            <div className="modal-actions">
              <button className="btn-cancel" onClick={() => setShowChannelModal(false)}>Cancel</button>
              <button className="btn-primary" onClick={handleCreateChannel}>Create</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default App;
