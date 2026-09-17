import mongoose, { Schema, Document } from 'mongoose';

// 1. Define the TypeScript interface for our User.
export interface IUser extends Document {
  username: string;
  email: string;
  passwordHash: string;
  servers: mongoose.Types.ObjectId[]; // List of servers the user has joined
  isBot: boolean; // Flag to identify if the user is a bot
  createdAt: Date;
}

// 2. Define the Mongoose Schema.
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
}, { 
  timestamps: true 
});

// 3. Create the Model based on the Schema.
export const UserModel = mongoose.model<IUser>('User', UserSchema);
