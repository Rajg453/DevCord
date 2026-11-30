import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import { Server } from 'socket.io';
import mongoose from 'mongoose';

// Load environment variables from a .env file into process.env
// This keeps sensitive data like database passwords safe and out of the code
dotenv.config();

// Initialize the Express application
// Express is a framework that makes building web servers in Node.js very easy
const app = express();

// Create an HTTP server using the Express app
// We need this raw HTTP server so we can attach Socket.io to it later for real-time chat
const server = http.createServer(app);

// Initialize Socket.io and attach it to our HTTP server
// We configure CORS (Cross-Origin Resource Sharing) to allow our frontend to connect
const io = new Server(server, {
  cors: {
    origin: '*', // In production, we'll change this to our specific frontend URL
    methods: ['GET', 'POST']
  }
});

// Middleware Setup

// 1. CORS Middleware: Allows our frontend to make HTTP requests (like login) to this backend
app.use(cors());

// 2. JSON Parser Middleware: Allows our server to understand JSON data sent in requests
app.use(express.json());

import authRoutes from './routes/auth.routes';
import serverRoutes from './routes/server.routes';
import channelRoutes from './routes/channel.routes';

// Basic Route for testing
// When someone visits the root URL ('/'), they will see this message
app.get('/', (req: Request, res: Response) => {
  res.send('Devcord Backend is Running!');
});

// Use our Authentication Routes
// Any request starting with /api/auth will be handled by auth.routes.ts
app.use('/api/auth', authRoutes);

// Use our Server Routes
app.use('/api/servers', serverRoutes);

// Use our Channel Routes
app.use('/api/channels', channelRoutes);

// Import the Socket.io setup handler
import { setupSocket } from './socket/socketHandler';

// Initialize all real-time Socket.io events (Auth, Presence, Typing, Threads, Reactions, Edit/Delete)
setupSocket(io);

// Database connection string from .env (fallback to a local test database)
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/devcord';

// Connect to MongoDB before starting the server
mongoose.connect(MONGODB_URI)
  .then(() => {
    console.log('📦 Successfully connected to MongoDB!');
    
    // Define the port our server will run on
    const PORT = process.env.PORT || 5000;

    // Start the server only AFTER the database connects successfully
    server.listen(PORT, () => {
      console.log(`🚀 Server is running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('❌ MongoDB connection error:', err);
  });
