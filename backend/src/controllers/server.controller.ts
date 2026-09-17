import { Response } from 'express';
import { ServerModel } from '../models/Server';
import { UserModel } from '../models/User';
import { AuthRequest } from '../middleware/auth.middleware';

/**
 * Creates a new server
 */
export const createServer = async (req: AuthRequest, res: Response) => {
  try {
    const { name } = req.body;
    const userId = req.user?.userId;

    if (!name) {
      return res.status(400).json({ error: 'Server name is required.' });
    }

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized.' });
    }

    // 1. Create the new server in the database
    // The creator is automatically added to the 'members' list
    const newServer = new ServerModel({
      name,
      ownerId: userId,
      members: [userId]
    });
    await newServer.save();

    // 2. Add this server to the user's list of joined servers
    await UserModel.findByIdAndUpdate(userId, {
      $push: { servers: newServer._id }
    });

    res.status(201).json({ message: 'Server created successfully!', server: newServer });
  } catch (error) {
    console.error('Error creating server:', error);
    res.status(500).json({ error: 'Failed to create server.' });
  }
};

/**
 * Gets all servers the user is a member of
 */
export const getUserServers = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized.' });
    }

    // Find all servers where the members array contains this user's ID
    const servers = await ServerModel.find({ members: userId });
    
    res.json(servers);
  } catch (error) {
    console.error('Error fetching servers:', error);
    res.status(500).json({ error: 'Failed to fetch servers.' });
  }
};
