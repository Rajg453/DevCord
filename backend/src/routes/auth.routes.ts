import { Router } from 'express';
import { registerUser, loginUser } from '../controllers/auth.controller';

const router = Router();

// Route for registering a new user: POST /api/auth/register
router.post('/register', registerUser);

// Route for logging in an existing user: POST /api/auth/login
router.post('/login', loginUser);

export default router;
