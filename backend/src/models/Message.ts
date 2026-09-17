import mongoose, { Schema, Document } from 'mongoose';

// 1. Define the TypeScript interface for our Message.
// This tells TypeScript what data a Message should contain, giving us auto-complete and error checking.
export interface IMessage extends Document {
  user: string;
  text: string;
  channelId: mongoose.Types.ObjectId; // Reference to the channel this message belongs to
  createdAt: Date;
}

// 2. Define the Mongoose Schema.
// This tells MongoDB how our data should be structured in the database.
const MessageSchema: Schema = new Schema({
  user: { type: String, required: true },
  text: { type: String, required: true },
  channelId: { type: Schema.Types.ObjectId, ref: 'Channel', required: true }, // Every message needs a channel
}, { 
  // Automatically add 'createdAt' and 'updatedAt' timestamps to every message
  timestamps: true 
});

// 3. Create the Model based on the Schema.
// We use this model to find, create, update, or delete messages in the database.
export const MessageModel = mongoose.model<IMessage>('Message', MessageSchema);
