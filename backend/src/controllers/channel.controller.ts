import { Response } from 'express';
import { ChannelModel } from '../models/Channel';
import { ServerModel } from '../models/Server';
import { AuthRequest } from '../middleware/auth.middleware';

/**
 * Creates a new channel within a server
 */
export const createChannel = async (req: AuthRequest, res: Response) => {
  try {
    const { name, serverId } = req.body;
    const userId = req.user?.userId;

    if (!name || !serverId) {
      return res.status(400).json({ error: 'Channel name and serverId are required.' });
    }

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized.' });
    }

    // Optional: Check if the user is actually a member of this server
    const server = await ServerModel.findOne({ _id: serverId, members: userId });
    if (!server) {
      return res.status(403).json({ error: 'You do not have permission to create a channel here.' });
    }

    // 1. Create the new channel
    const newChannel = new ChannelModel({
      name,
      serverId
    });
    await newChannel.save();

    res.status(201).json({ message: 'Channel created successfully!', channel: newChannel });
  } catch (error) {
    console.error('Error creating channel:', error);
    res.status(500).json({ error: 'Failed to create channel.' });
  }
};

/**
 * Gets all channels for a specific server
 */
export const getServerChannels = async (req: AuthRequest, res: Response) => {
  try {
    const { serverId } = req.params;
    const userId = req.user?.userId;
    
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized.' });
    }

    // Optional: Ensure the user is a member of the server before showing channels
    const server = await ServerModel.findOne({ _id: serverId, members: userId });
    if (!server) {
      return res.status(403).json({ error: 'You are not a member of this server.' });
    }

    // Fetch all channels that belong to this server
    const channels = await ChannelModel.find({ serverId });
    
    res.json(channels);
  } catch (error) {
    console.error('Error fetching channels:', error);
    res.status(500).json({ error: 'Failed to fetch channels.' });
  }
};
