import { useState } from 'react';
import { Reply, MessageSquare, SmilePlus, Pencil, Trash2, Check, X } from 'lucide-react';
import type { Message, UserStatus } from '../types';

// Quick emoji choices for reactions
const QUICK_EMOJIS = ['👍', '❤️', '😂', '🔥', '👀', '🎉'];

interface MessageItemProps {
  msg: Message;
  currentUserId: string;
  authorStatus?: UserStatus;
  isThreadView?: boolean; // True when rendered inside the Thread side panel
  onReply?: (msg: Message) => void;
  onOpenThread?: (msg: Message) => void;
  onEdit: (messageId: string, newText: string) => void;
  onDelete: (messageId: string) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
}

/**
 * Reusable component to render a single chat message.
 * Used in both the Main Channel and the Thread Side Panel so we never duplicate UI logic!
 */
export function MessageItem({
  msg,
  currentUserId,
  authorStatus,
  isThreadView = false,
  onReply,
  onOpenThread,
  onEdit,
  onDelete,
  onToggleReaction
}: MessageItemProps) {
  // Local state for inline editing
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(msg.text);

  // Local state for showing/hiding the quick emoji picker
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  const isBot = msg.user.includes('[BOT]') || msg.user.includes('DevBot');
  const isOwner = Boolean(msg.authorId && msg.authorId === currentUserId);
  const formattedTime =
    msg.timestamp ||
    new Date(msg.createdAt || Date.now()).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    });

  // Save edited text when user presses Enter or clicks the Check button
  const handleSaveEdit = () => {
    const trimmed = editText.trim();
    if (trimmed && trimmed !== msg.text) {
      onEdit(msg._id, trimmed);
    }
    setIsEditing(false);
  };

  // Cancel editing and restore original text
  const handleCancelEdit = () => {
    setEditText(msg.text);
    setIsEditing(false);
  };

  return (
    <div className={`message-item ${msg.isDeleted ? 'deleted-message' : ''}`}>
      {/* Hover Action Bar (hidden for deleted messages) */}
      {!msg.isDeleted && !isEditing && (
        <div className="message-actions">
          <button
            className="action-btn"
            title="Add Reaction"
            onClick={() => setShowEmojiPicker((prev) => !prev)}
          >
            <SmilePlus size={15} />
          </button>

          {onReply && (
            <button
              className="action-btn"
              title="Reply"
              onClick={() => onReply(msg)}
            >
              <Reply size={15} />
            </button>
          )}

          {!isThreadView && onOpenThread && (
            <button
              className="action-btn"
              title="Open Thread"
              onClick={() => onOpenThread(msg)}
            >
              <MessageSquare size={15} />
            </button>
          )}

          {isOwner && (
            <>
              <button
                className="action-btn"
                title="Edit Message"
                onClick={() => {
                  setEditText(msg.text);
                  setIsEditing(true);
                }}
              >
                <Pencil size={15} />
              </button>
              <button
                className="action-btn danger"
                title="Delete Message"
                onClick={() => onDelete(msg._id)}
              >
                <Trash2 size={15} />
              </button>
            </>
          )}
        </div>
      )}

      {/* Quick Emoji Picker Popover */}
      {showEmojiPicker && !msg.isDeleted && (
        <div className="emoji-picker-popover">
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              className="emoji-option"
              onClick={() => {
                onToggleReaction(msg._id, emoji);
                setShowEmojiPicker(false);
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Avatar + Online/Offline Status Dot */}
      <div className="avatar-wrapper">
        <div className="avatar">{msg.user.charAt(0).toUpperCase()}</div>
        {!isBot && authorStatus && (
          <span className={`status-dot ${authorStatus}`} title={authorStatus} />
        )}
      </div>

      {/* Message Body */}
      <div className="message-content">
        {/* Quote-Reply Preview (if this message is replying to another message) */}
        {msg.replyTo && (
          <div className="reply-quote">
            <Reply size={12} className="reply-quote-icon" />
            <span className="reply-quote-user">@{msg.replyTo.user.replace(' [BOT]', '')}</span>
            <span className="reply-quote-text">
              {msg.replyTo.isDeleted ? 'Original message was deleted' : msg.replyTo.text}
            </span>
          </div>
        )}

        {/* Header: Username, Bot Badge, Timestamp */}
        <div className="message-header">
          <span className={`username ${isBot ? 'bot' : ''}`}>
            {msg.user.replace(' [BOT]', '')}
          </span>
          {isBot && <span className="bot-badge">APP</span>}
          <span className="timestamp">{formattedTime}</span>
        </div>

        {/* Message Text OR Inline Edit Input */}
        {isEditing ? (
          <div className="edit-input-wrapper">
            <input
              autoFocus
              type="text"
              className="edit-input"
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveEdit();
                if (e.key === 'Escape') handleCancelEdit();
              }}
            />
            <button className="edit-save-btn" onClick={handleSaveEdit} title="Save (Enter)">
              <Check size={14} />
            </button>
            <button className="edit-cancel-btn" onClick={handleCancelEdit} title="Cancel (Esc)">
              <X size={14} />
            </button>
          </div>
        ) : (
          <div className={`text ${isBot ? 'bot-text' : ''} ${msg.isDeleted ? 'deleted-text' : ''}`}>
            {msg.text}
            {msg.isEdited && !msg.isDeleted && (
              <span className="edited-tag">(edited)</span>
            )}
          </div>
        )}

        {/* Emoji Reaction Pills */}
        {msg.reactions && msg.reactions.length > 0 && !msg.isDeleted && (
          <div className="reactions-bar">
            {msg.reactions.map((reaction) => {
              const hasReacted = reaction.users.includes(currentUserId);
              return (
                <button
                  key={reaction.emoji}
                  className={`reaction-pill ${hasReacted ? 'reacted' : ''}`}
                  onClick={() => onToggleReaction(msg._id, reaction.emoji)}
                >
                  <span>{reaction.emoji}</span>
                  <span className="reaction-count">{reaction.users.length}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Thread Reply Count Badge (only shown in main channel when replies exist) */}
        {!isThreadView && (msg.threadReplyCount || 0) > 0 && onOpenThread && (
          <button className="thread-badge" onClick={() => onOpenThread(msg)}>
            <MessageSquare size={13} />
            <span>
              {msg.threadReplyCount} {msg.threadReplyCount === 1 ? 'reply' : 'replies'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
