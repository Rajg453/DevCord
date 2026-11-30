// Shared TypeScript interfaces for DevCord frontend

export type UserStatus = 'online' | 'idle' | 'dnd' | 'offline';

export interface User {
  id: string;
  username: string;
  email: string;
}

export interface Member {
  _id: string;
  username: string;
  status: UserStatus;
  isBot?: boolean;
  lastSeen?: string;
}

export interface Reaction {
  emoji: string;
  users: string[]; // Array of user IDs who reacted
}

export interface ReplyPreview {
  _id: string;
  user: string;
  text: string;
  isDeleted?: boolean;
}

export interface Message {
  _id: string;
  user: string;
  authorId?: string | null;
  text: string;
  channelId: string;
  replyTo?: ReplyPreview | null;
  parentMessageId?: string | null;
  threadReplyCount?: number;
  lastReplyAt?: string | null;
  isEdited?: boolean;
  editedAt?: string | null;
  isDeleted?: boolean;
  reactions?: Reaction[];
  createdAt?: string;
  timestamp?: string;
}

export interface ServerData {
  _id: string;
  name: string;
}

export interface ChannelData {
  _id: string;
  name: string;
  serverId: string;
}
