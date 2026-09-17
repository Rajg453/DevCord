import { Router } from 'express';
import { createServer, getUserServers } from '../controllers/server.controller';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();

// Route to get all servers the logged-in user is a part of
// GET /api/servers
// We use the `requireAuth` middleware to ensure only logged-in users can access this
router.get('/', requireAuth, getUserServers);

// Route to create a new server
// POST /api/servers
router.post('/', requireAuth, createServer);

export default router;
