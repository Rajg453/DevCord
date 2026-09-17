import mongoose, { Schema, Document } from 'mongoose';

// 1. Define the TypeScript interface for a Channel.
export interface IChannel extends Document {
  name: string;
  serverId: mongoose.Types.ObjectId; // The server this channel belongs to
  createdAt: Date;
}

// 2. Define the Mongoose Schema.
const ChannelSchema: Schema = new Schema({
  // The name of the channel (e.g., "general")
  name: { type: String, required: true, trim: true, lowercase: true },
  
  // Every channel must belong to a server
  serverId: { type: Schema.Types.ObjectId, ref: 'Server', required: true },
}, { 
  timestamps: true 
});

// 3. Export the Channel model.
export const ChannelModel = mongoose.model<IChannel>('Channel', ChannelSchema);
