import mongoose, { Schema, Document } from 'mongoose';

// 1. Define allowed presence statuses for a user
export type UserStatus = 'online' | 'idle' | 'dnd' | 'offline';

// 2. Define the TypeScript interface for our User.
export interface IUser extends Document {
  username: string;
  email: string;
  passwordHash: string;
  servers: mongoose.Types.ObjectId[]; // List of servers the user has joined
  isBot: boolean; // Flag to identify if the user is a bot
  status: UserStatus; // Current online/offline presence status
  lastSeen: Date; // Timestamp of when the user was last active/offline
  createdAt: Date;
}

// 3. Define the Mongoose Schema.
const UserSchema: Schema = new Schema({
  // Username must be unique so two people can't claim the same name
  username: { type: String, required: true, unique: true, trim: true },
  
  // Email must be unique for login purposes
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  
  // We NEVER store plain text passwords. This will be the encrypted hash.
  passwordHash: { type: String, required: true },
  
  // Servers is a list of Server references.
  servers: [{ type: Schema.Types.ObjectId, ref: 'Server' }],

  // isBot helps us display the [BOT] badge on the frontend
  isBot: { type: Boolean, default: false },

  // Presence status: tracks if the user is online, idle, do-not-disturb, or offline
  status: {
    type: String,
    enum: ['online', 'idle', 'dnd', 'offline'],
    default: 'offline'
  },

  // Stores the last time the user disconnected so we can show "Last seen..."
  lastSeen: { type: Date, default: Date.now },
}, { 
  timestamps: true 
});

// 4. Create the Model based on the Schema.
export const UserModel = mongoose.model<IUser>('User', UserSchema);
