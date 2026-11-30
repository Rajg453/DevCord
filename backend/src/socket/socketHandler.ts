import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MessageModel } from '../models/Message';
import { UserModel, UserStatus } from '../models/User';
import { handleBots } from '../bots/botManager';

// Use the same JWT secret as auth.middleware.ts so tokens match
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_dev_key_123';

// In-memory map to track online users and all their active browser tabs (socket IDs).
// Key = userId, Value = Set of socket.id strings.
// Using a Set ensures a user stays "online" if they close 1 of 2 open tabs!
const onlineUsers = new Map<string, Set<string>>();

/**
 * Helper to fetch all registered users (without passwords) so the frontend
 * can display the Online / Offline Members list.
 */
const getMembersSnapshot = async () => {
  return UserModel.find({}, 'username status isBot lastSeen').sort({ username: 1 }).lean();
};

/**
 * Sets up all Socket.io middleware and real-time event listeners.
 */
export const setupSocket = (io: Server) => {
  // =========================================================================
  // PHASE 0: SOCKET AUTHENTICATION MIDDLEWARE
  // Runs once when a client tries to connect. Verifies the JWT token.
  // =========================================================================
  io.use((socket: Socket, next) => {
    // The frontend sends the token inside: io(URL, { auth: { token } })
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error('Authentication error: No token provided.'));
    }

    try {
      // Decode and verify the JWT token
      const decoded = jwt.verify(token, JWT_SECRET) as { userId: string; username: string };

      // Attach the verified user info to socket.data so every event handler can trust it
      socket.data.userId = decoded.userId;
      socket.data.username = decoded.username;
      next();
    } catch (err) {
      return next(new Error('Authentication error: Invalid or expired token.'));
    }
  });

  // =========================================================================
  // MAIN CONNECTION HANDLER
  // =========================================================================
  io.on('connection', async (socket: Socket) => {
    const userId = socket.data.userId as string;
    const username = socket.data.username as string;
    console.log(`User connected: ${username} (${socket.id})`);

    // -----------------------------------------------------------------------
    // PHASE 2: ONLINE / OFFLINE PRESENCE TRACKING
    // -----------------------------------------------------------------------
    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    const userSockets = onlineUsers.get(userId)!;
    userSockets.add(socket.id);

    // If this is the user's first active connection, mark them online in DB & notify everyone
    if (userSockets.size === 1) {
      try {
        await UserModel.findByIdAndUpdate(userId, { status: 'online' });
        io.emit('presenceUpdate', { userId, username, status: 'online' });
      } catch (err) {
        console.error('Failed to update user online status:', err);
      }
    }

    // Send the full members list (with online/offline statuses) to the newly connected user
    try {
      const members = await getMembersSnapshot();
      socket.emit('membersList', members);
    } catch (err) {
      console.error('Failed to load members list:', err);
    }

    // Allow a user to manually switch their status (e.g., Online, Idle, Do Not Disturb)
    socket.on('updateStatus', async (status: UserStatus) => {
      const allowed: UserStatus[] = ['online', 'idle', 'dnd', 'offline'];
      if (!allowed.includes(status)) return;

      try {
        await UserModel.findByIdAndUpdate(userId, { status });
        io.emit('presenceUpdate', { userId, username, status });
      } catch (err) {
        console.error('Failed to update custom status:', err);
      }
    });

    // -----------------------------------------------------------------------
    // JOIN CHANNEL (Loads top-level messages, excluding thread replies)
    // -----------------------------------------------------------------------
    socket.on('joinChannel', async (channelId: string) => {
      // Leave any previous channel or thread rooms (keep socket.id's personal room)
      socket.rooms.forEach((room) => {
        if (room !== socket.id) {
          socket.leave(room);
        }
      });

      socket.join(channelId);
      console.log(`${username} joined channel ${channelId}`);

      try {
        // Only fetch top-level messages (parentMessageId: null) so thread replies
        // stay organized inside their thread panel instead of cluttering the main chat.
        // .populate('replyTo', ...) fetches the quoted message's author & text.
        const previousMessages = await MessageModel.find({
          channelId,
          parentMessageId: null
        })
          .sort({ createdAt: 1 })
          .limit(50)
          .populate('replyTo', 'user text isDeleted')
          .lean();

        socket.emit('messageHistory', previousMessages);
      } catch (err) {
        console.error('Failed to load message history for channel:', err);
      }
    });

    // -----------------------------------------------------------------------
    // PHASE 5: DISCUSSION THREADS (Join / Leave Thread Rooms)
    // -----------------------------------------------------------------------
    socket.on('joinThread', async (parentMessageId: string) => {
      const threadRoom = `thread:${parentMessageId}`;
      socket.join(threadRoom);

      try {
        // Fetch all replies belonging to this specific parent message
        const replies = await MessageModel.find({ parentMessageId })
          .sort({ createdAt: 1 })
          .populate('replyTo', 'user text isDeleted')
          .lean();

        socket.emit('threadHistory', { parentMessageId, replies });
      } catch (err) {
        console.error('Failed to load thread history:', err);
      }
    });

    socket.on('leaveThread', (parentMessageId: string) => {
      socket.leave(`thread:${parentMessageId}`);
    });

    // -----------------------------------------------------------------------
    // SEND MESSAGE (Supports normal messages, quote-replies, & thread replies)
    // -----------------------------------------------------------------------
    socket.on(
      'sendMessage',
      async (data: {
        text: string;
        channelId: string;
        replyTo?: string | null;
        parentMessageId?: string | null;
      }) => {
        if (!data.channelId || !data.text?.trim()) return;

        try {
          // 1. Create and save the new message using verified socket.data user info
          const newMessage = new MessageModel({
            user: username,
            authorId: new mongoose.Types.ObjectId(userId),
            text: data.text.trim(),
            channelId: data.channelId,
            replyTo: data.replyTo ? new mongoose.Types.ObjectId(data.replyTo) : null,
            parentMessageId: data.parentMessageId
              ? new mongoose.Types.ObjectId(data.parentMessageId)
              : null
          });

          await newMessage.save();

          // Populate 'replyTo' so clients immediately see the quoted message snippet
          await newMessage.populate('replyTo', 'user text isDeleted');

          if (data.parentMessageId) {
            // 2a. Thread Reply: increment the parent message's reply counter
            const updatedParent = await MessageModel.findByIdAndUpdate(
              data.parentMessageId,
              {
                $inc: { threadReplyCount: 1 },
                lastReplyAt: new Date()
              },
              { new: true }
            );

            // Broadcast the reply to everyone currently viewing this thread
            io.to(`thread:${data.parentMessageId}`).emit('receiveThreadMessage', newMessage);

            // Notify the main channel so the "X replies" badge updates in real time
            if (updatedParent) {
              io.to(data.channelId).emit('threadCountUpdated', {
                messageId: data.parentMessageId,
                threadReplyCount: updatedParent.threadReplyCount,
                lastReplyAt: updatedParent.lastReplyAt
              });
            }
          } else {
            // 2b. Normal Channel Message: broadcast to the channel
            io.to(data.channelId).emit('receiveMessage', newMessage);

            // Pass to Bot Manager asynchronously so bots don't block human chat
            handleBots(newMessage, io);
          }
        } catch (err) {
          console.error('Error handling sendMessage:', err);
        }
      }
    );

    // -----------------------------------------------------------------------
    // PHASE 3: EDIT & DELETE MESSAGES (With Ownership Verification)
    // -----------------------------------------------------------------------
    socket.on('editMessage', async (data: { messageId: string; newText: string }) => {
      if (!data.messageId || !data.newText?.trim()) return;

      try {
        const message = await MessageModel.findById(data.messageId);
        if (!message || message.isDeleted) return;

        // Security check: Only the original author can edit their message
        if (message.authorId?.toString() !== userId) {
          return;
        }

        message.text = data.newText.trim();
        message.isEdited = true;
        message.editedAt = new Date();
        await message.save();
        await message.populate('replyTo', 'user text isDeleted');

        // Emit update to the channel (or thread room if it's a thread reply)
        if (message.parentMessageId) {
          io.to(`thread:${message.parentMessageId.toString()}`).emit('messageUpdated', message);
        } else {
          io.to(message.channelId.toString()).emit('messageUpdated', message);
        }
      } catch (err) {
        console.error('Error editing message:', err);
      }
    });

    socket.on('deleteMessage', async (data: { messageId: string }) => {
      if (!data.messageId) return;

      try {
        const message = await MessageModel.findById(data.messageId);
        if (!message) return;

        // Security check: Only the original author can delete their message
        if (message.authorId?.toString() !== userId) {
          return;
        }

        // Soft-delete: keeps the document intact so thread replies & quote-replies don't break
        message.isDeleted = true;
        message.text = 'This message was deleted.';
        await message.save();

        const payload = {
          messageId: message._id.toString(),
          channelId: message.channelId.toString(),
          parentMessageId: message.parentMessageId?.toString() || null,
          text: message.text,
          isDeleted: true
        };

        if (message.parentMessageId) {
          io.to(`thread:${message.parentMessageId.toString()}`).emit('messageDeleted', payload);
        } else {
          io.to(message.channelId.toString()).emit('messageDeleted', payload);
        }
      } catch (err) {
        console.error('Error deleting message:', err);
      }
    });

    // -----------------------------------------------------------------------
    // PHASE 4: MESSAGE REACTIONS (Toggle Emoji On/Off)
    // -----------------------------------------------------------------------
    socket.on('toggleReaction', async (data: { messageId: string; emoji: string }) => {
      if (!data.messageId || !data.emoji) return;

      try {
        const message = await MessageModel.findById(data.messageId);
        if (!message || message.isDeleted) return;

        const existingReaction = message.reactions.find((r) => r.emoji === data.emoji);

        if (existingReaction) {
          // Check if this user already reacted with this emoji
          const userIndex = existingReaction.users.findIndex((id) => id.toString() === userId);
          if (userIndex > -1) {
            // Remove user's reaction
            existingReaction.users.splice(userIndex, 1);
            // If nobody has this reaction anymore, remove the emoji pill completely
            if (existingReaction.users.length === 0) {
              message.reactions = message.reactions.filter((r) => r.emoji !== data.emoji);
            }
          } else {
            // Add user's reaction to existing emoji
            existingReaction.users.push(new mongoose.Types.ObjectId(userId));
          }
        } else {
          // First person to react with this emoji
          message.reactions.push({
            emoji: data.emoji,
            users: [new mongoose.Types.ObjectId(userId)]
          });
        }

        await message.save();

        const payload = {
          messageId: message._id.toString(),
          reactions: message.reactions,
          parentMessageId: message.parentMessageId?.toString() || null
        };

        if (message.parentMessageId) {
          io.to(`thread:${message.parentMessageId.toString()}`).emit('messageReactionUpdated', payload);
        } else {
          io.to(message.channelId.toString()).emit('messageReactionUpdated', payload);
        }
      } catch (err) {
        console.error('Error toggling reaction:', err);
      }
    });

    // -----------------------------------------------------------------------
    // PHASE 1: TYPING INDICATORS (Purely In-Memory, No DB)
    // -----------------------------------------------------------------------
    socket.on('typingStart', (data: { channelId: string; parentMessageId?: string | null }) => {
      if (!data.channelId) return;
      const targetRoom = data.parentMessageId ? `thread:${data.parentMessageId}` : data.channelId;

      // socket.to(...) sends to everyone in the room EXCEPT the person typing
      socket.to(targetRoom).emit('userTyping', {
        userId,
        username,
        channelId: data.channelId,
        parentMessageId: data.parentMessageId || null
      });
    });

    socket.on('typingStop', (data: { channelId: string; parentMessageId?: string | null }) => {
      if (!data.channelId) return;
      const targetRoom = data.parentMessageId ? `thread:${data.parentMessageId}` : data.channelId;

      socket.to(targetRoom).emit('userStoppedTyping', {
        userId,
        username,
        channelId: data.channelId,
        parentMessageId: data.parentMessageId || null
      });
    });

    // -----------------------------------------------------------------------
    // DISCONNECT HANDLER
    // -----------------------------------------------------------------------
    socket.on('disconnect', async () => {
      console.log(`User disconnected: ${username} (${socket.id})`);

      const sockets = onlineUsers.get(userId);
      if (sockets) {
        sockets.delete(socket.id);

        // Only mark the user offline when ALL their tabs/connections have closed
        if (sockets.size === 0) {
          onlineUsers.delete(userId);
          const lastSeen = new Date();
          try {
            await UserModel.findByIdAndUpdate(userId, { status: 'offline', lastSeen });
            io.emit('presenceUpdate', { userId, username, status: 'offline', lastSeen });
          } catch (err) {
            console.error('Failed to update user offline status:', err);
          }
        }
      }
    });
  });
};
