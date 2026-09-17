import { Server } from 'socket.io';
import { IMessage, MessageModel } from '../models/Message';
import { BotHandler } from './botManager';

/**
 * Utility Bot handles simple commands like !ping and !help.
 * It is completely free and runs locally.
 */
export const utilityBot: BotHandler = async (message, io) => {
  const text = message.text.trim();
  
  // We only care about messages that start with "!"
  if (!text.startsWith('!')) return;

  let responseText = '';

  if (text === '!ping') {
    responseText = 'Pong! 🏓';
  } else if (text === '!help') {
    responseText = 'I am the Utility Bot [BOT]. Try typing `!ping` or `!roll`.';
  } else if (text === '!roll') {
    const roll = Math.floor(Math.random() * 6) + 1;
    responseText = `You rolled a ${roll}! 🎲`;
  }

  // If we found a matching command, send a response
  if (responseText) {
    console.log(`UtilityBot responding to command in channel ${message.channelId}`);
    
    // Save the bot's message to the database
    const botMessage = new MessageModel({ 
      user: 'UtilityBot [BOT]', 
      text: responseText,
      channelId: message.channelId
    });
    await botMessage.save();

    // Broadcast the bot's response to the specific channel
    io.to(message.channelId.toString()).emit('receiveMessage', botMessage);
  }
};
