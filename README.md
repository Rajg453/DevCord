# 🚀 DevCord

Welcome to **DevCord**! This is a Full-Stack, real-time chat application inspired by Discord. It allows users to create servers, join text channels, and chat instantly with friends. It even includes an automated AI Bot system!

## 🌟 Features

*   **User Authentication**: Secure Login and Registration system.
*   **Servers & Channels**: Create your own communities (Servers) and organize conversations (Text Channels).
*   **Real-time Messaging**: Chat instantly without refreshing the page, powered by WebSockets!
*   **🤖 AI Bot System**: An integrated bot manager that uses HuggingFace AI to read and respond to messages in the chat automatically!
*   **Modern UI**: A beautiful, responsive user interface built with React and Vite.

## 🛠️ Technology Stack

**Frontend (The Visual App)**
*   React (with Vite for fast performance)
*   Lucide-React (for beautiful icons)
*   Socket.io-client (for real-time connection)

**Backend (The Server Engine)**
*   Node.js & Express (for the API)
*   MongoDB & Mongoose (for the Database)
*   Socket.io (for real-time message broadcasting)
*   HuggingFace Inference (for AI bot capabilities)

## 🚀 Getting Started (For Beginners!)

If you want to run this project on your own computer, follow these simple steps:

### 1. Prerequisites
Make sure you have [Node.js](https://nodejs.org/) installed on your computer.

### 2. Start the Backend
1. Open a terminal and navigate to the `backend` folder: `cd backend`
2. Install the required packages: `npm install`
3. Run the development server: `npm run dev`
*(The backend runs on http://localhost:5000)*

### 3. Start the Frontend
1. Open a **new** terminal and navigate to the `frontend` folder: `cd frontend`
2. Install the required packages: `npm install`
3. Run the development app: `npm run dev`
*(The frontend usually runs on http://localhost:5173 - check your terminal for the exact link!)*

Now, open your web browser, go to the frontend link, and start chatting! 🎉

---
*Created as a learning project.*
