import mongoose, { Schema, Document } from 'mongoose';

// 1. Define the TypeScript interface for our Server.
// This interface represents what a Server looks like in our code.
export interface IServer extends Document {
  name: string;
  ownerId: mongoose.Types.ObjectId; // Reference to the User who created it
  members: mongoose.Types.ObjectId[]; // Array of User IDs who joined
  createdAt: Date;
}

// 2. Define the Mongoose Schema for MongoDB.
// This tells MongoDB how to store a Server.
const ServerSchema: Schema = new Schema({
  // The name of the server (e.g., "My Gaming Server")
  name: { type: String, required: true, trim: true },
  
  // The owner is a reference to a specific User in the database
  ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  
  // Members is a list (array) of User references. 
  // When a user joins, we add their ID here.
  members: [{ type: Schema.Types.ObjectId, ref: 'User' }],
}, { 
  timestamps: true // Automatically creates 'createdAt' and 'updatedAt'
});

// 3. Export the Server model to be used in our routes.
export const ServerModel = mongoose.model<IServer>('Server', ServerSchema);
