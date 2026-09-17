import { Router } from 'express';
import { createChannel, getServerChannels } from '../controllers/channel.controller';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();

// Route to get all channels for a specific server
// GET /api/channels/:serverId
router.get('/:serverId', requireAuth, getServerChannels);

// Route to create a new channel in a server
// POST /api/channels
router.post('/', requireAuth, createChannel);

export default router;
