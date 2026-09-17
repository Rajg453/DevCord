import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UserModel } from '../models/User';

// We use this secret to sign our JSON Web Tokens.
// It should be stored in the .env file in production.
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_dev_key_123';

/**
 * Handles User Registration (Sign Up)
 */
export const registerUser = async (req: Request, res: Response) => {
  try {
    const { username, email, password } = req.body;

    // 1. Validation: Check if they provided all fields
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'Please provide username, email, and password.' });
    }

    // 2. Check if the user already exists in the database
    const existingUser = await UserModel.findOne({ $or: [{ email }, { username }] });
    if (existingUser) {
      return res.status(400).json({ error: 'Username or email already exists.' });
    }

    // 3. Hash the password for security
    // The "10" is the "salt rounds" - making it computationally hard for hackers to crack
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // 4. Save the new user to MongoDB
    const newUser = new UserModel({
      username,
      email,
      passwordHash,
    });
    await newUser.save();

    // 5. Generate a JWT token so they are immediately logged in
    const token = jwt.sign({ userId: newUser._id, username: newUser.username }, JWT_SECRET, { expiresIn: '7d' });

    // 6. Send the token and user data back to the frontend
    res.status(201).json({
      message: 'User registered successfully!',
      token,
      user: { id: newUser._id, username: newUser.username, email: newUser.email }
    });

  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Server error during registration.' });
  }
};

/**
 * Handles User Login
 */
export const loginUser = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    // 1. Find the user by their email
    const user = await UserModel.findOne({ email });
    
    // If we can't find them, return a generic error (don't tell hackers the email doesn't exist)
    if (!user) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    // 2. Compare the password they typed with the encrypted hash in the database
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    // 3. Generate a JWT token since the password is correct
    const token = jwt.sign({ userId: user._id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });

    // 4. Send the token and user data back to the frontend
    res.json({
      message: 'Login successful!',
      token,
      user: { id: user._id, username: user.username, email: user.email }
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server error during login.' });
  }
};
