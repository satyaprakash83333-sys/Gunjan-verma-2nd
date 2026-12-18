import React from 'react';
import { Forward, X } from 'lucide-react';
import { Conversation, Message, UserProfile } from '../types';
import { Avatar } from './Avatar';

interface ForwardModalProps {
  message: Message;
  conversations: Conversation[];
  currentUser: UserProfile;
  usersCache: Record<string, UserProfile>;
  onForwardTo: (conv: Conversation) => Promise<void>;
  onClose: () => void;
}

export const ForwardModal: React.FC<ForwardModalProps> = ({
  message,
  conversations,
  currentUser,
  usersCache,
  onForwardTo,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md max-h-[80vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Forward className="w-5 h-5 text-teal-600" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Forward Message
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 truncate">
          {message.text || `[${message.type}] ${message.mediaName}`}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {conversations.map((conv) => {
            const otherUid =
              conv.type === 'dm'
                ? conv.memberUids.find((u) => u !== currentUser.uid) || ''
                : '';
            const other = otherUid ? usersCache[otherUid] : undefined;
            const title =
              conv.type === 'group' ? conv.name : other?.displayName || other?.username || 'Chat';
            const photo = conv.type === 'group' ? conv.photoURL : other?.photoURL;

            return (
              <button
                key={conv.id}
                type="button"
                onClick={async () => {
                  await onForwardTo(conv);
                  onClose();
                }}
                className="w-full px-5 py-3 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar src={photo} name={title} size="sm" isGroup={conv.type === 'group'} />
                  <div className="text-left min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {conv.type === 'group' ? `${conv.memberUids.length} members` : 'Direct message'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                  Send
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
