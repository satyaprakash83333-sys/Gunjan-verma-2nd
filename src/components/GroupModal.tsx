import React, { useState } from 'react';
import { Camera, Check, Loader2, Search, Users, X } from 'lucide-react';
import { DEFAULT_ASSETS, UserProfile } from '../types';
import { Avatar } from './Avatar';
import { searchUsers } from '../services/authService';
import { uploadUserAsset } from '../services/storageService';

interface GroupModalProps {
  currentUser: UserProfile;
  friends: UserProfile[];
  onClose: () => void;
  onCreateGroup: (params: {
    name: string;
    description: string;
    memberUids: string[];
    photoURL: string;
    bannerURL: string;
  }) => Promise<void>;
}

export const GroupModal: React.FC<GroupModalProps> = ({
  currentUser,
  friends,
  onClose,
  onCreateGroup,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [bannerURL, setBannerURL] = useState<string>(DEFAULT_ASSETS.PROFILE_BANNER);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSearch = async (val: string) => {
    setSearchQuery(val);
    if (!val.trim()) {
      setSearchResults([]);
      return;
    }
    try {
      const res = await searchUsers(val, currentUser.uid);
      setSearchResults(res);
    } catch {
      // ignore transient search error
    }
  };

  const toggleMember = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleUploadAsset = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'banner'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const url = await uploadUserAsset(currentUser.uid, kind, file);
      if (kind === 'avatar') setPhotoURL(url);
      else setBannerURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a group name.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onCreateGroup({
        name: name.trim(),
        description: description.trim(),
        memberUids: selectedUids,
        photoURL,
        bannerURL,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group.');
    } finally {
      setSubmitting(false);
    }
  };

  const candidateUsers = searchQuery.trim() ? searchResults : friends;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-teal-600" />
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              Create New Group
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Banner & Avatar Preview */}
          <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
            <div className="h-28 w-full relative bg-slate-200 dark:bg-slate-800">
              <img
                src={bannerURL}
                alt="Group banner"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <label className="absolute right-3 top-3 px-2.5 py-1.5 rounded-lg bg-black/60 hover:bg-black/75 text-white text-xs font-medium cursor-pointer flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5" />
                <span>Banner</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleUploadAsset(e, 'banner')}
                />
              </label>
            </div>
            <div className="px-4 pb-4 flex items-end gap-3 -mt-8 relative z-10">
              <label className="relative cursor-pointer group">
                <Avatar src={photoURL} name={name || 'Group'} size="lg" isGroup />
                <span className="absolute inset-0 rounded-full bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                  <Camera className="w-4 h-4" />
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleUploadAsset(e, 'avatar')}
                />
              </label>
              <div className="pb-1 text-xs text-slate-500 dark:text-slate-400">
                {uploading ? 'Uploading media...' : 'Tap photo or banner to customize'}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Group Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Design Team, Weekend Trip..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Description
              </label>
              <input
                type="text"
                maxLength={240}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this group about?"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Add Members
              </label>
              <span className="text-xs text-slate-500 font-mono-tabular">
                {selectedUids.length} selected
              </span>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => void handleSearch(e.target.value)}
                placeholder="Search by @username or User ID (KV-...)"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl">
              {candidateUsers.length === 0 ? (
                <p className="p-4 text-xs text-center text-slate-500">
                  {searchQuery
                    ? 'No matching users found.'
                    : 'Search by username or add friends first to invite members.'}
                </p>
              ) : (
                candidateUsers.map((u) => {
                  const selected = selectedUids.includes(u.uid);
                  return (
                    <button
                      key={u.uid}
                      type="button"
                      onClick={() => toggleMember(u.uid)}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={u.photoURL} name={u.displayName} size="sm" />
                        <div className="text-left min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                            {u.displayName}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            @{u.username} · {u.publicId}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                          selected
                            ? 'bg-teal-700 border-teal-700 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 p-2.5 rounded-xl">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploading}
              className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Create Group</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
