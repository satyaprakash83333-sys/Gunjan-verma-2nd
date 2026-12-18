import { Timestamp } from 'firebase/firestore';

// Validation Synchronicity with firebase-blueprint.json & firestore.rules
export const VALIDATION = {
  ID_REGEX: /^[a-zA-Z0-9_-]{1,128}$/,
  USERNAME_REGEX: /^[a-zA-Z0-9_]{3,24}$/,
  PUBLIC_ID_REGEX: /^KV-[A-Z0-9]{6}$/,
  MAX_DISPLAY_NAME: 50,
  MAX_BIO: 180,
  MAX_URL_LENGTH: 800,
  MAX_MEDIA_URL_LENGTH: 1200,
  MAX_GROUP_NAME: 80,
  MAX_GROUP_DESC: 240,
  MAX_MESSAGE_TEXT: 4000,
  MAX_MEMBERS: 50,
  MAX_ADMINS: 20,
} as const;

export const DEFAULT_ASSETS = {
  AUTH_BACKDROP: '/src/assets/images/auth_studio_backdrop_1797594966041.jpg',
  PROFILE_BANNER: '/src/assets/images/profile_banner_minimal_1797594964511.jpg',
  CHAT_WALLPAPER: '/src/assets/images/chat_wallpaper_dunes_1797594966268.jpg',
} as const;

export interface UserSettings {
  themeMode: 'light' | 'dark';
  appBgColor: string;
  accentColor: string;
  chatBgPreset: 'solid' | 'dunes' | 'grid';
  chatBgColor: string;
  outgoingBubbleColor: string;
  incomingBubbleColor: string;
  soundEnabled: boolean;
  desktopNotifications: boolean;
  messagePreview: boolean;
  enterToSend: boolean;
  turnServerUrl: string;
  turnUsername: string;
  turnCredential: string;
}

export const DEFAULT_SETTINGS: UserSettings = {
  themeMode: 'light',
  appBgColor: '#f8fafc',
  accentColor: '#0f766e',
  chatBgPreset: 'solid',
  chatBgColor: '#f1f5f9',
  outgoingBubbleColor: '#0f766e',
  incomingBubbleColor: '#ffffff',
  soundEnabled: true,
  desktopNotifications: true,
  messagePreview: true,
  enterToSend: true,
  turnServerUrl: '',
  turnUsername: '',
  turnCredential: '',
};

export interface UserProfile {
  uid: string;
  publicId: string;
  username: string;
  usernameLower: string;
  displayName: string;
  bio: string;
  photoURL: string;
  bannerURL: string;
  discoverable: boolean;
  showOnlineStatus: boolean;
  showLastSeen: boolean;
  readReceipts: boolean;
  online: boolean;
  lastSeen: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserPrivateAccount {
  uid: string;
  email: string;
  authHandle: string;
  blockedUids: string[];
  settings: UserSettings;
  updatedAt: Timestamp | null;
}

export interface FriendRequest {
  id: string;
  fromUid: string;
  toUid: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type MessageType = 'text' | 'image' | 'video' | 'file' | 'audio' | 'system';

export interface Conversation {
  id: string;
  type: 'dm' | 'group';
  name: string;
  description: string;
  photoURL: string;
  bannerURL: string;
  createdBy: string;
  memberUids: string[];
  adminUids: string[];
  lastMessageText: string;
  lastMessageType: 'none' | MessageType;
  lastMessageSenderId: string;
  lastMessageSenderName: string;
  lastMessageAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ConversationMember {
  uid: string;
  role: 'admin' | 'member';
  muted: boolean;
  joinedAt: Timestamp | null;
  clearedAt: Timestamp | null;
  lastReadAt: Timestamp | null;
  typingAt: Timestamp | null;
}

export interface Message {
  id: string;
  senderId: string;
  senderName: string;
  senderPhoto: string;
  type: MessageType;
  text: string;
  mediaURL: string;
  mediaName: string;
  mediaMime: string;
  mediaSize: number;
  audioDuration: number;
  replyToId: string;
  replyToSenderName: string;
  replyToText: string;
  forwardedFrom: string;
  edited: boolean;
  deleted: boolean;
  deliveredTo: string[];
  seenBy: string[];
  reactions: Record<string, string[]>;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CallSession {
  id: string;
  callerId: string;
  callerName: string;
  callerPhoto: string;
  calleeId: string;
  calleeName: string;
  calleePhoto: string;
  participantUids: string[];
  conversationId: string;
  callType: 'voice' | 'video';
  status: 'ringing' | 'active' | 'ended' | 'rejected' | 'missed';
  screenSharingBy: string;
  offer: { type: RTCSdpType; sdp: string } | null;
  answer: { type: RTCSdpType; sdp: string } | null;
  durationSec: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type NavSection = 'chats' | 'friends' | 'calls' | 'settings';
