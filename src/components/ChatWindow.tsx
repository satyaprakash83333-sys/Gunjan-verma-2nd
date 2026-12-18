import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Copy,
  Download,
  Edit3,
  Eraser,
  FileText,
  Forward,
  Info,
  MoreVertical,
  Phone,
  Reply,
  Search,
  SmilePlus,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  Conversation,
  ConversationMember,
  DEFAULT_ASSETS,
  Message,
  UserProfile,
  UserSettings,
} from '../types';
import { Avatar } from './Avatar';
import { MessageComposer } from './MessageComposer';
import { formatFileSize, formatLastSeen, formatMessageTime } from '../utils/formatters';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

interface ChatWindowProps {
  currentUser: UserProfile;
  conversation: Conversation;
  messages: Message[];
  membersMap: Record<string, ConversationMember>;
  usersCache: Record<string, UserProfile>;
  settings: UserSettings;
  isBlocked: boolean;
  onBackMobile: () => void;
  onStartCall: (targetUser: UserProfile, callType: 'voice' | 'video') => void;
  onOpenInfo: () => void;
  onSendText: (text: string, replyTo: Message | null) => Promise<void>;
  onSaveEdit: (msgId: string, newText: string) => Promise<void>;
  onDeleteMessage: (msgId: string) => Promise<void>;
  onReactMessage: (msg: Message, emoji: string) => Promise<void>;
  onForwardMessage: (msg: Message) => void;
  onSendFile: (file: File, kind: 'image' | 'video' | 'file', replyTo: Message | null) => Promise<void>;
  onSendVoice: (blob: Blob, durationSec: number, replyTo: Message | null) => Promise<void>;
  onTyping: () => void;
  onClearConversation: () => Promise<void>;
  onDeleteConversation: () => Promise<void>;
  uploadProgress: number | null;
}

export const ChatWindow: React.FC<ChatWindowProps> = ({
  currentUser,
  conversation,
  messages,
  membersMap,
  usersCache,
  settings,
  isBlocked,
  onBackMobile,
  onStartCall,
  onOpenInfo,
  onSendText,
  onSaveEdit,
  onDeleteMessage,
  onReactMessage,
  onForwardMessage,
  onSendFile,
  onSendVoice,
  onTyping,
  onClearConversation,
  onDeleteConversation,
  uploadProgress,
}) => {
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showMenu, setShowMenu] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef<number>(0);

  const otherUid =
    conversation.type === 'dm'
      ? conversation.memberUids.find((u) => u !== currentUser.uid) || ''
      : '';
  const otherUser = otherUid ? usersCache[otherUid] : undefined;

  const title =
    conversation.type === 'group'
      ? conversation.name
      : otherUser?.displayName || otherUser?.username || 'Direct Chat';
  const avatarSrc =
    conversation.type === 'group' ? conversation.photoURL : otherUser?.photoURL;

  const myMember = membersMap[currentUser.uid];
  const clearedMillis = myMember?.clearedAt?.toMillis() || 0;

  // Typing users within last 4 seconds
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 2000);
    return () => window.clearInterval(id);
  }, []);

  const typingNames = useMemo(() => {
    return Object.values(membersMap)
      .filter((m) => m.uid !== currentUser.uid && m.typingAt && nowMs - m.typingAt.toMillis() < 4200)
      .map((m) => usersCache[m.uid]?.displayName || usersCache[m.uid]?.username || 'Someone');
  }, [membersMap, currentUser.uid, nowMs, usersCache]);

  const subtitle = useMemo(() => {
    if (typingNames.length > 0) {
      return typingNames.length === 1
        ? `${typingNames[0]} is typing...`
        : `${typingNames.length} people typing...`;
    }
    if (conversation.type === 'group') {
      return `${conversation.memberUids.length} members`;
    }
    if (!otherUser) return 'Connecting...';
    if (otherUser.online && otherUser.showOnlineStatus) return 'Online';
    if (otherUser.showLastSeen) return formatLastSeen(otherUser.lastSeen);
    return `@${otherUser.username}`;
  }, [typingNames, conversation, otherUser]);

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((m) => {
      const createdMs = m.createdAt?.toMillis() || Date.now();
      if (clearedMillis > 0 && createdMs <= clearedMillis) return false;
      if (!q) return true;
      return (
        m.text.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        m.mediaName.toLowerCase().includes(q)
      );
    });
  }, [messages, clearedMillis, searchQuery]);

  // Smooth scroll when new messages arrive
  useEffect(() => {
    if (visibleMessages.length !== prevMsgCountRef.current) {
      prevMsgCountRef.current = visibleMessages.length;
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [visibleMessages.length]);

  useEffect(() => {
    setReplyingTo(null);
    setEditingMessage(null);
    setActiveActionMsgId(null);
    setShowSearch(false);
    setSearchQuery('');
    setShowMenu(false);
  }, [conversation.id]);

  const handleSendTextCb = useCallback(
    async (text: string) => {
      await onSendText(text, replyingTo);
      setReplyingTo(null);
    },
    [onSendText, replyingTo]
  );

  const handleSaveEditCb = useCallback(
    async (msgId: string, newText: string) => {
      await onSaveEdit(msgId, newText);
      setEditingMessage(null);
    },
    [onSaveEdit]
  );

  const handleSendFileCb = useCallback(
    async (file: File, kind: 'image' | 'video' | 'file') => {
      await onSendFile(file, kind, replyingTo);
      setReplyingTo(null);
    },
    [onSendFile, replyingTo]
  );

  const handleSendVoiceCb = useCallback(
    async (blob: Blob, durationSec: number) => {
      await onSendVoice(blob, durationSec, replyingTo);
      setReplyingTo(null);
    },
    [onSendVoice, replyingTo]
  );

  const handleCopy = (msg: Message) => {
    if (!msg.text) return;
    navigator.clipboard.writeText(msg.text).catch(() => {});
    setCopiedId(msg.id);
    setActiveActionMsgId(null);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  const chatBgStyle: React.CSSProperties =
    settings.chatBgPreset === 'dunes'
      ? {
          backgroundImage: `linear-gradient(rgba(15,23,42,${
            settings.themeMode === 'dark' ? '0.82' : '0.18'
          }), rgba(15,23,42,${settings.themeMode === 'dark' ? '0.82' : '0.18'})), url(${DEFAULT_ASSETS.CHAT_WALLPAPER})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : settings.chatBgPreset === 'grid'
        ? {
            backgroundColor: settings.chatBgColor,
            backgroundImage:
              'radial-gradient(rgba(148,163,184,0.22) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }
        : {
            backgroundColor: settings.chatBgColor,
          };

  const isAdmin = conversation.adminUids.includes(currentUser.uid);

  return (
    <div className="flex flex-col h-full w-full overflow-hidden">
      {/* Chat Header */}
      <header className="shrink-0 h-16 px-3 sm:px-5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Back to chats"
            className="md:hidden p-2 -ml-1 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onOpenInfo}
            className="flex items-center gap-3 min-w-0 text-left hover:opacity-90 transition-opacity"
          >
            <Avatar
              src={avatarSrc}
              name={title}
              isGroup={conversation.type === 'group'}
              online={
                conversation.type === 'dm' && otherUser?.showOnlineStatus
                  ? otherUser.online
                  : undefined
              }
            />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                {title}
              </h2>
              <p
                className={`text-xs truncate ${
                  typingNames.length > 0
                    ? 'text-teal-600 dark:text-teal-400 font-medium'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {subtitle}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0 relative">
          {conversation.type === 'dm' && otherUser && !isBlocked && (
            <>
              <button
                type="button"
                onClick={() => onStartCall(otherUser, 'voice')}
                aria-label="Voice call"
                className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <Phone className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => onStartCall(otherUser, 'video')}
                aria-label="Video call"
                className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <Video className="w-5 h-5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setShowSearch((p) => !p);
              setSearchQuery('');
            }}
            aria-label="Search in conversation"
            className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <Search className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onOpenInfo}
            aria-label="Conversation info"
            className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <Info className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowMenu((p) => !p)}
            aria-label="More options"
            className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {showMenu && (
            <div className="absolute right-0 top-12 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-lg py-1.5 z-30">
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  void onClearConversation();
                }}
                className="w-full px-4 py-2.5 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5"
              >
                <Eraser className="w-4 h-4" />
                <span>Clear Messages</span>
              </button>
              {(conversation.type === 'dm' || isAdmin) && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    void onDeleteConversation();
                  }}
                  className="w-full px-4 py-2.5 text-left text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>
                    {conversation.type === 'group' ? 'Delete Group' : 'Delete Chat'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* In-Chat Search Strip */}
      {showSearch && (
        <div className="shrink-0 px-4 py-2 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search messages in this chat..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <span className="text-xs text-slate-500 font-mono-tabular">
              {visibleMessages.length} found
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setShowSearch(false);
              setSearchQuery('');
            }}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Message Feed */}
      <div
        className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-2.5"
        style={chatBgStyle}
        onClick={() => {
          if (activeActionMsgId) setActiveActionMsgId(null);
          if (showMenu) setShowMenu(false);
        }}
      >
        {visibleMessages.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <div className="px-5 py-3 rounded-2xl bg-white/85 dark:bg-slate-900/85 border border-slate-200/80 dark:border-slate-800 text-center max-w-xs">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {searchQuery ? 'No matching messages' : 'No messages yet'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {searchQuery
                  ? 'Try another search term.'
                  : 'Send a message, photo, voice note, or start a call.'}
              </p>
            </div>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            if (msg.type === 'system') {
              return (
                <div key={msg.id} className="flex justify-center py-1">
                  <span className="text-xs text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-900/80 px-3 py-1 rounded-lg border border-slate-200/60 dark:border-slate-800">
                    {msg.text}
                  </span>
                </div>
              );
            }

            const isOwn = msg.senderId === currentUser.uid;
            const otherMembers = conversation.memberUids.filter((u) => u !== currentUser.uid);
            const isSeenByOther =
              otherMembers.length > 0 && otherMembers.some((u) => msg.seenBy?.includes(u));
            const isDeliveredToOther =
              otherMembers.length > 0 && otherMembers.some((u) => msg.deliveredTo?.includes(u));

            const reactionEntries = Object.entries(msg.reactions || {}).filter(
              ([, uids]) => Array.isArray(uids) && uids.length > 0
            );

            return (
              <div
                key={msg.id}
                className={`group flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`flex items-end gap-2 max-w-[85%] sm:max-w-[70%] ${
                    isOwn ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  {!isOwn && conversation.type === 'group' && (
                    <Avatar
                      src={usersCache[msg.senderId]?.photoURL || msg.senderPhoto}
                      name={msg.senderName}
                      size="xs"
                      className="mb-1"
                    />
                  )}

                  <div className="relative">
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveActionMsgId((prev) => (prev === msg.id ? null : msg.id));
                      }}
                      style={
                        isOwn
                          ? { backgroundColor: settings.outgoingBubbleColor, color: '#ffffff' }
                          : {
                              backgroundColor:
                                settings.themeMode === 'dark'
                                  ? '#1e293b'
                                  : settings.incomingBubbleColor,
                              color: settings.themeMode === 'dark' ? '#f8fafc' : '#0f172a',
                            }
                      }
                      className={`rounded-2xl px-3.5 py-2.5 shadow-xs cursor-pointer transition-transform ${
                        isOwn ? 'rounded-br-md' : 'rounded-bl-md border border-slate-200/70 dark:border-slate-700/70'
                      }`}
                    >
                      {!isOwn && conversation.type === 'group' && (
                        <p className="text-xs font-semibold opacity-80 mb-0.5">
                          {msg.senderName}
                        </p>
                      )}

                      {msg.forwardedFrom && !msg.deleted && (
                        <p className="text-[11px] opacity-75 italic mb-1 flex items-center gap-1">
                          <Forward className="w-3 h-3" />
                          <span>Forwarded from {msg.forwardedFrom}</span>
                        </p>
                      )}

                      {msg.replyToId && !msg.deleted && (
                        <div className="mb-1.5 px-2.5 py-1.5 rounded-xl bg-black/10 dark:bg-black/25 text-xs">
                          <p className="font-semibold opacity-90 truncate">
                            {msg.replyToSenderName}
                          </p>
                          <p className="opacity-80 truncate">{msg.replyToText}</p>
                        </div>
                      )}

                      {/* Media Content */}
                      {!msg.deleted && msg.type === 'image' && msg.mediaURL && (
                        <div className="mb-1.5">
                          <img
                            src={msg.mediaURL}
                            alt={msg.mediaName || 'Shared photo'}
                            referrerPolicy="no-referrer"
                            onClick={(e) => {
                              e.stopPropagation();
                              setLightboxImage(msg.mediaURL);
                            }}
                            className="max-h-72 rounded-xl object-cover cursor-zoom-in"
                          />
                        </div>
                      )}

                      {!msg.deleted && msg.type === 'video' && msg.mediaURL && (
                        <div className="mb-1.5">
                          <video
                            src={msg.mediaURL}
                            controls
                            playsInline
                            className="max-h-72 rounded-xl bg-black"
                            onClick={(e) => e.stopPropagation()}
                          />
                        </div>
                      )}

                      {!msg.deleted && msg.type === 'audio' && msg.mediaURL && (
                        <div className="my-1 min-w-[210px]" onClick={(e) => e.stopPropagation()}>
                          <audio src={msg.mediaURL} controls className="w-full h-9" />
                        </div>
                      )}

                      {!msg.deleted && msg.type === 'file' && msg.mediaURL && (
                        <a
                          href={msg.mediaURL}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="mb-1.5 flex items-center gap-2.5 p-2.5 rounded-xl bg-black/10 dark:bg-black/25 hover:bg-black/15 transition-colors"
                        >
                          <FileText className="w-5 h-5 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold truncate">{msg.mediaName}</p>
                            <p className="text-[11px] opacity-75 font-mono-tabular">
                              {formatFileSize(msg.mediaSize)}
                            </p>
                          </div>
                          <Download className="w-4 h-4 shrink-0" />
                        </a>
                      )}

                      {/* Message Text */}
                      {(msg.text || msg.deleted) && (
                        <p
                          className={`text-[14.5px] leading-relaxed whitespace-pre-wrap break-words ${
                            msg.deleted ? 'italic opacity-70' : ''
                          }`}
                        >
                          {msg.text}
                        </p>
                      )}

                      {/* Footer Metadata: Edited · Time · Receipts */}
                      <div className="mt-1 flex items-center justify-end gap-1.5 text-[11px] opacity-75 font-mono-tabular">
                        {msg.edited && !msg.deleted && <span>edited</span>}
                        <span>{formatMessageTime(msg.createdAt)}</span>
                        {isOwn && !msg.deleted && (
                          <span aria-label={isSeenByOther ? 'Seen' : isDeliveredToOther ? 'Delivered' : 'Sent'}>
                            {isSeenByOther ? (
                              <CheckCheck className="w-3.5 h-3.5 text-sky-200" />
                            ) : isDeliveredToOther ? (
                              <CheckCheck className="w-3.5 h-3.5" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Reactions Strip */}
                    {reactionEntries.length > 0 && (
                      <div
                        className={`flex flex-wrap gap-1 mt-1 ${
                          isOwn ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        {reactionEntries.map(([emoji, uids]) => {
                          const reacted = uids.includes(currentUser.uid);
                          return (
                            <button
                              key={emoji}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void onReactMessage(msg, emoji);
                              }}
                              className={`px-2 py-0.5 rounded-lg text-xs border transition-colors ${
                                reacted
                                  ? 'bg-teal-50 dark:bg-teal-950 border-teal-400 text-teal-800 dark:text-teal-200'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {emoji} <span className="font-mono-tabular">{uids.length}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Context Action Popover */}
                    {activeActionMsgId === msg.id && !msg.deleted && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={`mt-1.5 p-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg z-30 space-y-2 ${
                          isOwn ? 'ml-auto' : 'mr-auto'
                        }`}
                      >
                        <div className="flex items-center gap-1 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                          {QUICK_REACTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => {
                                setActiveActionMsgId(null);
                                void onReactMessage(msg, emoji);
                              }}
                              className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-base flex items-center justify-center"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingTo(msg);
                              setEditingMessage(null);
                              setActiveActionMsgId(null);
                            }}
                            className="px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                          >
                            <Reply className="w-3.5 h-3.5" />
                            <span>Reply</span>
                          </button>
                          {msg.text && (
                            <button
                              type="button"
                              onClick={() => handleCopy(msg)}
                              className="px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setActiveActionMsgId(null);
                              onForwardMessage(msg);
                            }}
                            className="px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                          >
                            <Forward className="w-3.5 h-3.5" />
                            <span>Forward</span>
                          </button>
                          {isOwn && msg.type === 'text' && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMessage(msg);
                                setReplyingTo(null);
                                setActiveActionMsgId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                          {(isOwn || isAdmin) && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveActionMsgId(null);
                                void onDeleteMessage(msg.id);
                              }}
                              className="px-2.5 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Quick Hover React Button on Desktop */}
                  {!msg.deleted && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveActionMsgId((prev) => (prev === msg.id ? null : msg.id));
                      }}
                      aria-label="Message actions"
                      className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hidden sm:flex"
                    >
                      <SmilePlus className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Blocked Warning or Smooth Composer */}
      {isBlocked ? (
        <div className="shrink-0 p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500 dark:text-slate-400">
          You have blocked this user. Unblock them in Info or Settings to resume messaging.
        </div>
      ) : (
        <MessageComposer
          convId={conversation.id}
          enterToSend={settings.enterToSend}
          accentColor={settings.accentColor}
          replyingTo={replyingTo}
          editingMessage={editingMessage}
          onCancelReply={() => setReplyingTo(null)}
          onCancelEdit={() => setEditingMessage(null)}
          onSendText={handleSendTextCb}
          onSaveEdit={handleSaveEditCb}
          onSendFile={handleSendFileCb}
          onSendVoice={handleSendVoiceCb}
          onTyping={onTyping}
          uploadProgress={uploadProgress}
        />
      )}

      {/* Image Lightbox */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Close preview"
            className="absolute top-4 right-4 p-2.5 rounded-xl bg-white/10 text-white hover:bg-white/20"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxImage}
            alt="Full preview"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[90vh] rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
