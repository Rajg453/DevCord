import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

// Extend the Express Request interface to include the user data we get from the token
export interface AuthRequest extends Request {
  user?: { userId: string; username: string };
}

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_dev_key_123';

/**
 * Middleware to protect routes.
 * It checks if the user has sent a valid JWT token in the Authorization header.
 */
export const requireAuth = (req: AuthRequest, res: Response, next: NextFunction) => {
  // 1. Get the token from the header (format is usually "Bearer <token>")
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  // 2. Extract just the token string
  const token = authHeader.split(' ')[1];

  try {
    // 3. Verify the token using our secret key
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: string; username: string };
    
    // 4. Attach the decoded user data to the request object so the next function can use it
    req.user = decoded;
    
    // 5. Move on to the actual route handler
    next();
  } catch (error) {
    return res.status(403).json({ error: 'Invalid or expired token.' });
  }
};
