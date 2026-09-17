import { Server } from 'socket.io';
import { IMessage } from '../models/Message';
import { moderationBot } from './moderationBot';
import { utilityBot } from './utilityBot';

// A Bot handler is a function that takes the incoming message, the socket.io server instance,
// and can decide to reply to the channel or do something else.
export type BotHandler = (message: IMessage, io: Server) => Promise<void>;

// We register all our active bots here
const activeBots: BotHandler[] = [
  moderationBot,
  utilityBot
];

/**
 * The Bot Manager is the brain of our bot system.
 * Every time a real user sends a message, index.ts calls this function.
 * This function then shows the message to every active bot to see if they want to respond.
 */
export const handleBots = async (message: IMessage, io: Server) => {
  // We don't want bots replying to other bots! That could create an infinite loop.
  // Wait, right now our message model doesn't explicitly store if the sender was a bot,
  // but we can check the username (e.g., if it has [BOT] or if it matches a known bot name).
  if (message.user.includes('[BOT]')) {
    return;
  }

  // Pass the message to each bot independently
  for (const bot of activeBots) {
    try {
      await bot(message, io);
    } catch (error) {
      console.error('Error executing a bot:', error);
    }
  }
};
