import React, { useState } from 'react';
import {
  Camera,
  Check,
  LogOut,
  Phone,
  Search,
  Shield,
  ShieldOff,
  Trash2,
  UserMinus,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { Conversation, DEFAULT_ASSETS, UserProfile } from '../types';
import { Avatar } from './Avatar';
import { searchUsers } from '../services/authService';
import { uploadUserAsset } from '../services/storageService';
import { formatLastSeen } from '../utils/formatters';

interface ChatInfoDrawerProps {
  currentUser: UserProfile;
  conversation: Conversation;
  usersCache: Record<string, UserProfile>;
  isBlocked: boolean;
  onClose: () => void;
  onStartCall: (target: UserProfile, callType: 'voice' | 'video') => void;
  onToggleBlock: (targetUid: string) => Promise<void>;
  onUpdateGroup: (
    updates: Partial<Pick<Conversation, 'name' | 'description' | 'photoURL' | 'bannerURL'>>
  ) => Promise<void>;
  onAddMember: (target: UserProfile) => Promise<void>;
  onRemoveMember: (targetUid: string, targetUsername: string) => Promise<void>;
  onToggleAdmin: (targetUid: string, makeAdmin: boolean) => Promise<void>;
  onLeaveGroup: () => Promise<void>;
  onDeleteGroup: () => Promise<void>;
}

export const ChatInfoDrawer: React.FC<ChatInfoDrawerProps> = ({
  currentUser,
  conversation,
  usersCache,
  isBlocked,
  onClose,
  onStartCall,
  onToggleBlock,
  onUpdateGroup,
  onAddMember,
  onRemoveMember,
  onToggleAdmin,
  onLeaveGroup,
  onDeleteGroup,
}) => {
  const isGroup = conversation.type === 'group';
  const isAdmin = conversation.adminUids.includes(currentUser.uid);
  const otherUid = !isGroup
    ? conversation.memberUids.find((u) => u !== currentUser.uid) || ''
    : '';
  const otherUser = otherUid ? usersCache[otherUid] : undefined;

  const [editingGroup, setEditingGroup] = useState(false);
  const [groupName, setGroupName] = useState(conversation.name);
  const [groupDesc, setGroupDesc] = useState(conversation.description);
  const [addSearch, setAddSearch] = useState('');
  const [addResults, setAddResults] = useState<UserProfile[]>([]);
  const [error, setError] = useState('');

  const handleGroupAssetUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'banner'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const url = await uploadUserAsset(currentUser.uid, kind, file);
      await onUpdateGroup(kind === 'avatar' ? { photoURL: url } : { bannerURL: url });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    }
  };

  const handleSaveGroupMeta = async () => {
    try {
      await onUpdateGroup({ name: groupName, description: groupDesc });
      setEditingGroup(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleMemberSearch = async (val: string) => {
    setAddSearch(val);
    if (!val.trim()) {
      setAddResults([]);
      return;
    }
    const found = await searchUsers(val, currentUser.uid);
    setAddResults(found.filter((u) => !conversation.memberUids.includes(u.uid)));
  };

  const bannerImg = isGroup
    ? conversation.bannerURL || DEFAULT_ASSETS.PROFILE_BANNER
    : otherUser?.bannerURL || DEFAULT_ASSETS.PROFILE_BANNER;

  return (
    <div className="fixed inset-y-0 right-0 z-40 w-full sm:w-96 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col shadow-xl">
      <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          {isGroup ? 'Group Info' : 'Contact Info'}
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Banner + Avatar Header */}
        <div className="relative">
          <div className="h-32 bg-slate-200 dark:bg-slate-800 relative overflow-hidden">
            <img
              src={bannerImg}
              alt="Profile banner"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            {isGroup && isAdmin && (
              <label className="absolute right-3 top-3 px-2.5 py-1.5 rounded-lg bg-black/60 text-white text-xs cursor-pointer flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5" />
                <span>Banner</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleGroupAssetUpload(e, 'banner')}
                />
              </label>
            )}
          </div>

          <div className="px-5 pb-5 -mt-10 relative z-10">
            <div className="flex items-end justify-between gap-3">
              <div className="relative">
                <Avatar
                  src={isGroup ? conversation.photoURL : otherUser?.photoURL}
                  name={isGroup ? conversation.name : otherUser?.displayName || 'User'}
                  size="xl"
                  isGroup={isGroup}
                  className="ring-4 ring-white dark:ring-slate-900 rounded-full"
                />
                {isGroup && isAdmin && (
                  <label className="absolute bottom-0 right-0 p-1.5 rounded-full bg-teal-700 text-white cursor-pointer shadow-sm">
                    <Camera className="w-3.5 h-3.5" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleGroupAssetUpload(e, 'avatar')}
                    />
                  </label>
                )}
              </div>
              {isGroup && isAdmin && !editingGroup && (
                <button
                  type="button"
                  onClick={() => setEditingGroup(true)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Edit Group
                </button>
              )}
            </div>

            {editingGroup && isGroup ? (
              <div className="mt-4 space-y-2.5">
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  maxLength={80}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
                <textarea
                  rows={2}
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  maxLength={240}
                  placeholder="Group description"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingGroup(false)}
                    className="px-3 py-1.5 text-xs text-slate-500"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveGroupMeta()}
                    className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <h4 className="text-lg font-bold text-slate-900 dark:text-white">
                  {isGroup ? conversation.name : otherUser?.displayName || 'User'}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
                  {isGroup
                    ? `${conversation.memberUids.length} members`
                    : otherUser
                      ? `@${otherUser.username} · ${otherUser.publicId}`
                      : ''}
                </p>
                {(isGroup ? conversation.description : otherUser?.bio) && (
                  <p className="mt-2.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {isGroup ? conversation.description : otherUser?.bio}
                  </p>
                )}
                {!isGroup && otherUser && (
                  <p className="mt-2 text-xs text-slate-500">
                    {otherUser.online && otherUser.showOnlineStatus
                      ? 'Active now'
                      : otherUser.showLastSeen
                        ? formatLastSeen(otherUser.lastSeen)
                        : 'Status hidden'}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {error && (
          <p className="mx-5 mb-3 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-600">
            {error}
          </p>
        )}

        {/* DM Quick Actions */}
        {!isGroup && otherUser && (
          <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            {!isBlocked && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onStartCall(otherUser, 'voice')}
                  className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-medium flex items-center justify-center gap-2"
                >
                  <Phone className="w-4 h-4 text-teal-600" />
                  <span>Voice Call</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartCall(otherUser, 'video')}
                  className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-medium flex items-center justify-center gap-2"
                >
                  <Video className="w-4 h-4 text-teal-600" />
                  <span>Video Call</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void onToggleBlock(otherUser.uid)}
              className={`w-full py-2.5 px-4 rounded-xl text-sm font-medium flex items-center justify-center gap-2 border transition-colors ${
                isBlocked
                  ? 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  : 'border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
              }`}
            >
              {isBlocked ? <Shield className="w-4 h-4" /> : <ShieldOff className="w-4 h-4" />}
              <span>{isBlocked ? 'Unblock User' : 'Block User'}</span>
            </button>
          </div>
        )}

        {/* Group Members & Management */}
        {isGroup && (
          <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
            {isAdmin && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Add Member
                </p>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={addSearch}
                    onChange={(e) => void handleMemberSearch(e.target.value)}
                    placeholder="Search @username or KV-ID..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                {addResults.length > 0 && (
                  <div className="border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                    {addResults.map((u) => (
                      <div key={u.uid} className="px-3 py-2 flex items-center justify-between">
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar src={u.photoURL} name={u.displayName} size="xs" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium truncate">{u.displayName}</p>
                            <p className="text-[11px] text-slate-500 truncate">@{u.username}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void onAddMember(u);
                            setAddSearch('');
                            setAddResults([]);
                          }}
                          className="p-1.5 rounded-lg bg-teal-700 text-white hover:bg-teal-800"
                          aria-label="Add to group"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Members · {conversation.memberUids.length}
              </p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {conversation.memberUids.map((uid) => {
                  const member = usersCache[uid];
                  const memberIsAdmin = conversation.adminUids.includes(uid);
                  const isSelf = uid === currentUser.uid;
                  return (
                    <div key={uid} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          src={member?.photoURL}
                          name={member?.displayName || 'Member'}
                          size="sm"
                          online={member?.showOnlineStatus ? member.online : undefined}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                            {member?.displayName || uid} {isSelf ? '(You)' : ''}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            @{member?.username || 'user'} · {memberIsAdmin ? 'Admin' : 'Member'}
                          </p>
                        </div>
                      </div>
                      {isAdmin && !isSelf && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void onToggleAdmin(uid, !memberIsAdmin)}
                            title={memberIsAdmin ? 'Demote from Admin' : 'Make Admin'}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Shield
                              className={`w-4 h-4 ${memberIsAdmin ? 'text-teal-600' : ''}`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onRemoveMember(uid, member?.username || 'member')
                            }
                            title="Remove member"
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <UserMinus className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={() => void onLeaveGroup()}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                <span>Leave Group</span>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => void onDeleteGroup()}
                  className="w-full py-2.5 px-4 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-sm font-medium flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Group</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
