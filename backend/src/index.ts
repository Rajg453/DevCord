import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import { Server } from 'socket.io';
import mongoose from 'mongoose';
import { MessageModel } from './models/Message';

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

// Import the new bot manager
import { handleBots } from './bots/botManager';

// Real-time Chat Logic Setup with Socket.io
io.on('connection', (socket) => {
  console.log(`A user connected with ID: ${socket.id}`);

  // Listen for a user joining a specific channel
  socket.on('joinChannel', async (channelId: string) => {
    socket.rooms.forEach((room) => {
      if (room !== socket.id) {
        socket.leave(room);
      }
    });

    socket.join(channelId);
    console.log(`Socket ${socket.id} joined channel ${channelId}`);

    try {
      const previousMessages = await MessageModel.find({ channelId }).sort({ createdAt: 1 }).limit(50);
      socket.emit('messageHistory', previousMessages);
    } catch (err) {
      console.error("Failed to load message history for channel", err);
    }
  });

  // Listen for 'sendMessage' events from the frontend
  socket.on('sendMessage', async (data: { user: string; text: string; channelId: string }) => {
    if (!data.channelId) return;

    try {
      // 1. Save the new message
      const newMessage = new MessageModel({ 
        user: data.user, 
        text: data.text,
        channelId: data.channelId
      });
      await newMessage.save();

      // 2. Broadcast to human users
      io.to(data.channelId).emit('receiveMessage', newMessage);

      // 3. NEW BOT SYSTEM: Pass the message to our Bot Manager
      // We don't await this because we don't want bots to slow down the chat for humans!
      handleBots(newMessage, io);

    } catch (err) {
      console.error("Error handling message:", err);
    }
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
  });
});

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
