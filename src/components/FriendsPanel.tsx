import React, { useState } from 'react';
import {
  Check,
  Copy,
  Loader2,
  MessageSquare,
  Phone,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { FriendRequest, UserProfile } from '../types';
import { Avatar } from './Avatar';
import { searchUsers } from '../services/authService';
import { formatLastSeen } from '../utils/formatters';

interface FriendsPanelProps {
  currentUser: UserProfile;
  friendRequests: FriendRequest[];
  usersCache: Record<string, UserProfile>;
  blockedUids: string[];
  onSendRequest: (targetUid: string) => Promise<void>;
  onRespondRequest: (reqId: string, status: 'accepted' | 'declined') => Promise<void>;
  onRemoveFriend: (reqId: string) => Promise<void>;
  onStartChat: (target: UserProfile) => Promise<void>;
  onStartCall: (target: UserProfile, callType: 'voice' | 'video') => void;
}

export const FriendsPanel: React.FC<FriendsPanelProps> = ({
  currentUser,
  friendRequests,
  usersCache,
  blockedUids,
  onSendRequest,
  onRespondRequest,
  onRemoveFriend,
  onStartChat,
  onStartCall,
}) => {
  const [queryStr, setQueryStr] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<UserProfile[]>([]);
  const [copiedId, setCopiedId] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = queryStr.trim();
    if (!q) {
      setResults([]);
      return;
    }
    setSearching(true);
    setError('');
    try {
      const found = await searchUsers(q, currentUser.uid);
      setResults(found);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const incomingPending = friendRequests.filter(
    (r) => r.status === 'pending' && r.toUid === currentUser.uid
  );
  const outgoingPending = friendRequests.filter(
    (r) => r.status === 'pending' && r.fromUid === currentUser.uid
  );
  const acceptedFriends = friendRequests.filter((r) => r.status === 'accepted');

  const getRelationForUser = (uid: string) =>
    friendRequests.find(
      (r) =>
        (r.fromUid === currentUser.uid && r.toUid === uid) ||
        (r.toUid === currentUser.uid && r.fromUid === uid)
    );

  const copyMyId = () => {
    navigator.clipboard.writeText(currentUser.publicId).catch(() => {});
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 space-y-6 max-w-4xl mx-auto w-full">
      {/* My Shareable Identity Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Avatar src={currentUser.photoURL} name={currentUser.displayName} size="md" online />
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {currentUser.displayName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
              @{currentUser.username} · ID: {currentUser.publicId}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={copyMyId}
          className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center justify-center gap-2 transition-colors min-h-[40px]"
        >
          {copiedId ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
          <span>{copiedId ? 'User ID Copied' : `Copy ID (${currentUser.publicId})`}</span>
        </button>
      </div>

      {/* Find Users Search */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Find People by Username or User ID
        </h3>
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryStr}
              onChange={(e) => setQueryStr(e.target.value)}
              placeholder="Search @username or KV-XXXXXX..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium flex items-center gap-2 min-h-[44px]"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Search</span>}
          </button>
        </form>

        {error && <p className="text-xs text-rose-600">{error}</p>}

        {queryStr.trim() && !searching && results.length === 0 && (
          <p className="text-xs text-slate-500 py-2">
            No matching discoverable users found for &quot;{queryStr.trim()}&quot;.
          </p>
        )}

        {results.length > 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
            {results.map((u) => {
              const rel = getRelationForUser(u.uid);
              const isBlocked = blockedUids.includes(u.uid);
              return (
                <div
                  key={u.uid}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={u.photoURL}
                      name={u.displayName}
                      size="md"
                      online={u.showOnlineStatus ? u.online : undefined}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {u.displayName}
                      </p>
                      <p className="text-xs text-slate-500 font-mono-tabular truncate">
                        @{u.username} · {u.publicId}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!isBlocked && (
                      <button
                        type="button"
                        onClick={() => void onStartChat(u)}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium flex items-center gap-1.5 min-h-[40px]"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Message</span>
                      </button>
                    )}
                    {rel?.status === 'accepted' ? (
                      <span className="px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Friends</span>
                      </span>
                    ) : rel?.status === 'pending' ? (
                      <span className="px-3 py-2 text-xs text-slate-500">
                        {rel.fromUid === currentUser.uid ? 'Request Sent' : 'Requested You'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyUid === u.uid}
                        onClick={async () => {
                          setBusyUid(u.uid);
                          try {
                            await onSendRequest(u.uid);
                          } finally {
                            setBusyUid(null);
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium flex items-center gap-1.5 min-h-[40px]"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Add Friend</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Incoming Friend Requests */}
      {incomingPending.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Incoming Friend Requests · {incomingPending.length}
          </h3>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
            {incomingPending.map((req) => {
              const u = usersCache[req.fromUid];
              return (
                <div key={req.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={u?.photoURL} name={u?.displayName || 'User'} size="md" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {u?.displayName || req.fromUid}
                      </p>
                      <p className="text-xs text-slate-500 font-mono-tabular truncate">
                        @{u?.username || 'user'} · {u?.publicId || ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onRespondRequest(req.id, 'accepted')}
                      className="px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium flex items-center gap-1 min-h-[40px]"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onRespondRequest(req.id, 'declined')}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-rose-600 min-h-[40px] min-w-[40px] flex items-center justify-center"
                      aria-label="Decline request"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Outgoing Friend Requests */}
      {outgoingPending.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Sent Requests · {outgoingPending.length}
          </h3>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
            {outgoingPending.map((req) => {
              const u = usersCache[req.toUid];
              return (
                <div key={req.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={u?.photoURL} name={u?.displayName || 'User'} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {u?.displayName || req.toUid}
                      </p>
                      <p className="text-xs text-slate-500">@{u?.username || 'user'} · Pending</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onRemoveFriend(req.id)}
                    className="px-3 py-1.5 rounded-lg text-xs text-slate-500 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Friends Directory */}
      <div className="space-y-2.5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Friends · {acceptedFriends.length}
        </h3>
        {acceptedFriends.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No friends added yet
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Search by @username or User ID above to add friends and start private conversations.
            </p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
            {acceptedFriends.map((req) => {
              const friendUid = req.fromUid === currentUser.uid ? req.toUid : req.fromUid;
              const friend = usersCache[friendUid];
              if (!friend) return null;
              const isBlocked = blockedUids.includes(friend.uid);

              return (
                <div
                  key={req.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={friend.photoURL}
                      name={friend.displayName}
                      size="md"
                      online={friend.showOnlineStatus ? friend.online : undefined}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {friend.displayName}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        @{friend.username} ·{' '}
                        {friend.online && friend.showOnlineStatus
                          ? 'Online'
                          : friend.showLastSeen
                            ? formatLastSeen(friend.lastSeen)
                            : friend.publicId}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isBlocked && (
                      <>
                        <button
                          type="button"
                          onClick={() => void onStartChat(friend)}
                          aria-label="Message friend"
                          className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 min-h-[40px] min-w-[40px] flex items-center justify-center"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartCall(friend, 'voice')}
                          aria-label="Voice call friend"
                          className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 min-h-[40px] min-w-[40px] flex items-center justify-center"
                        >
                          <Phone className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartCall(friend, 'video')}
                          aria-label="Video call friend"
                          className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 min-h-[40px] min-w-[40px] flex items-center justify-center"
                        >
                          <Video className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void onRemoveFriend(req.id)}
                      aria-label="Remove friend"
                      className="p-2.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 min-h-[40px] min-w-[40px] flex items-center justify-center"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
