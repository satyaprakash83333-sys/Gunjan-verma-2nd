import React, { useState } from 'react';
import { Camera, Check, Eye, Loader2, X } from 'lucide-react';
import { DEFAULT_ASSETS, UserProfile } from '../types';
import { Avatar } from './Avatar';
import { uploadUserAsset } from '../services/storageService';

interface ProfileModalProps {
  profile: UserProfile;
  authHandle: string;
  onSaveProfile: (updates: {
    displayName: string;
    bio: string;
    photoURL: string;
    bannerURL: string;
    newUsername?: string;
  }) => Promise<void>;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  profile,
  onSaveProfile,
  onClose,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio || '');
  const [photoURL, setPhotoURL] = useState(profile.photoURL || '');
  const [bannerURL, setBannerURL] = useState(profile.bannerURL || DEFAULT_ASSETS.PROFILE_BANNER);
  const [previewMode, setPreviewMode] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'banner'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const url = await uploadUserAsset(profile.uid, kind, file);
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
    setSaving(true);
    setError('');
    try {
      await onSaveProfile({
        displayName,
        bio,
        photoURL,
        bannerURL,
        newUsername:
          username.trim().toLowerCase() !== profile.usernameLower ? username.trim() : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
            Customize Profile
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewMode((p) => !p)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 border transition-colors ${
                previewMode
                  ? 'bg-teal-700 border-teal-700 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{previewMode ? 'Edit Mode' : 'Preview Profile'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Live Profile Card (used both as Preview and Banner/Avatar Header) */}
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
            <div className="h-32 relative bg-slate-200 dark:bg-slate-800">
              <img
                src={bannerURL || DEFAULT_ASSETS.PROFILE_BANNER}
                alt="Profile banner"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              {!previewMode && (
                <label className="absolute right-3 top-3 px-2.5 py-1.5 rounded-lg bg-black/65 hover:bg-black/80 text-white text-xs font-medium cursor-pointer flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5" />
                  <span>Change Banner</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleUpload(e, 'banner')}
                  />
                </label>
              )}
            </div>

            <div className="px-5 pb-5 -mt-10 relative z-10">
              <div className="relative inline-block">
                <Avatar
                  src={photoURL}
                  name={displayName || username}
                  size="xl"
                  online
                  className="ring-4 ring-white dark:ring-slate-900 rounded-full"
                />
                {!previewMode && (
                  <label className="absolute bottom-0 right-0 p-1.5 rounded-full bg-teal-700 text-white cursor-pointer shadow-sm">
                    <Camera className="w-3.5 h-3.5" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleUpload(e, 'avatar')}
                    />
                  </label>
                )}
              </div>

              <div className="mt-3">
                <h4 className="text-lg font-bold text-slate-900 dark:text-white">
                  {displayName || 'Your Name'}
                </h4>
                <p className="text-xs text-slate-500 font-mono-tabular">
                  @{username || 'username'} · {profile.publicId}
                </p>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {bio || 'No bio added yet.'}
                </p>
              </div>
            </div>
          </div>

          {!previewMode && (
            <div className="space-y-3.5">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Username
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm">
                    @
                  </span>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    value={username}
                    onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                    className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Bio ({bio.length}/180)
                </label>
                <textarea
                  rows={3}
                  maxLength={180}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell people a bit about yourself..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-500">
                  Preset Banners
                </label>
                <div className="flex gap-2">
                  {[
                    DEFAULT_ASSETS.PROFILE_BANNER,
                    DEFAULT_ASSETS.AUTH_BACKDROP,
                    DEFAULT_ASSETS.CHAT_WALLPAPER,
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBannerURL(preset)}
                      className={`h-12 flex-1 rounded-xl overflow-hidden border-2 transition-all ${
                        bannerURL === preset ? 'border-teal-600' : 'border-transparent opacity-75'
                      }`}
                    >
                      <img
                        src={preset}
                        alt="Banner preset"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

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
              disabled={saving || uploading}
              className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold flex items-center gap-2"
            >
              {saving || uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>Save Profile</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
