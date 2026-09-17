import { Server } from 'socket.io';
import { IMessage, MessageModel } from '../models/Message';
import { BotHandler } from './botManager';

// List of bad words the bot will look for. 
// In a real app, this would be a much longer list!
const BANNED_WORDS = ['spam', 'scam', 'hack'];

/**
 * Moderation Bot reads every message.
 * If it finds a banned word, it deletes the message and warns the channel.
 */
export const moderationBot: BotHandler = async (message, io) => {
  const text = message.text.toLowerCase();
  
  // Check if the message contains any of the banned words
  const containsBadWord = BANNED_WORDS.some(word => text.includes(word));

  if (containsBadWord) {
    console.log(`ModerationBot flagged a message from ${message.user}`);
    
    // 1. Delete the offensive message from the database
    await MessageModel.findByIdAndDelete(message._id);

    // 2. We need to tell the frontend to remove the message from the UI (Advanced feature)
    // For this beginner version, we will just send a warning message.
    
    // 3. Send a warning from the bot
    const warningMessage = new MessageModel({ 
      user: 'AutoMod [BOT]', 
      text: `⚠️ **Warning:** A message from ${message.user} was deleted for containing banned words.`,
      channelId: message.channelId
    });
    await warningMessage.save();

    // Broadcast the warning
    io.to(message.channelId.toString()).emit('receiveMessage', warningMessage);
    
    // (Optional) Emit a special event so the frontend can remove the deleted message from state
    io.to(message.channelId.toString()).emit('messageDeleted', message._id);
  }
};
