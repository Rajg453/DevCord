import mongoose, { Schema, Document } from 'mongoose';

// 1. Define the structure of a single emoji reaction on a message
export interface IReaction {
  emoji: string; // e.g. '👍', '❤️', '🔥'
  users: mongoose.Types.ObjectId[]; // List of user IDs who reacted with this emoji
}

// 2. Define the TypeScript interface for our Message.
// This tells TypeScript what data a Message should contain, giving us auto-complete and error checking.
export interface IMessage extends Document {
  user: string; // Username of the sender (kept for easy display & bot compatibility)
  authorId?: mongoose.Types.ObjectId; // Reference to the User document (used for edit/delete ownership checks)
  text: string;
  channelId: mongoose.Types.ObjectId; // Reference to the channel this message belongs to
  
  // --- Reply & Thread fields ---
  replyTo?: mongoose.Types.ObjectId | null; // Optional reference to another message being quote-replied
  parentMessageId?: mongoose.Types.ObjectId | null; // If set, this message is a reply inside a thread
  threadReplyCount: number; // Cached count of replies in this message's thread
  lastReplyAt?: Date | null; // Timestamp of the most recent reply in the thread

  // --- Edit & Delete fields ---
  isEdited: boolean; // True if the author edited the message
  editedAt?: Date | null; // Timestamp of the last edit
  isDeleted: boolean; // Soft-delete flag so threads/replies referencing this message don't break

  // --- Reactions ---
  reactions: IReaction[]; // Array of emoji reactions and the users who clicked them

  createdAt: Date;
  updatedAt: Date;
}

// 3. Define the Mongoose Schema.
// This tells MongoDB how our data should be structured in the database.
const MessageSchema: Schema = new Schema({
  user: { type: String, required: true },
  authorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  text: { type: String, required: true },
  channelId: { type: Schema.Types.ObjectId, ref: 'Channel', required: true }, // Every message needs a channel

  // Quote-reply: points to the message being replied to
  replyTo: { type: Schema.Types.ObjectId, ref: 'Message', default: null },

  // Threading: points to the parent message if this message lives inside a thread.
  // We add 'index: true' so MongoDB can fetch thread replies very fast.
  parentMessageId: { type: Schema.Types.ObjectId, ref: 'Message', default: null, index: true },
  threadReplyCount: { type: Number, default: 0 },
  lastReplyAt: { type: Date, default: null },

  // Edit / Soft-delete tracking
  isEdited: { type: Boolean, default: false },
  editedAt: { type: Date, default: null },
  isDeleted: { type: Boolean, default: false },

  // Emoji reactions list
  reactions: [
    {
      emoji: { type: String, required: true },
      users: [{ type: Schema.Types.ObjectId, ref: 'User' }]
    }
  ]
}, { 
  // Automatically add 'createdAt' and 'updatedAt' timestamps to every message
  timestamps: true 
});

// 4. Create the Model based on the Schema.
// We use this model to find, create, update, or delete messages in the database.
export const MessageModel = mongoose.model<IMessage>('Message', MessageSchema);
