import React, { useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  Edit3,
  Lock,
  LogOut,
  Moon,
  Palette,
  PhoneCall,
  ShieldAlert,
  Sun,
  Trash2,
} from 'lucide-react';
import { UserProfile, UserSettings } from '../types';
import { Avatar } from './Avatar';

const ACCENT_PRESETS = [
  { label: 'Teal', value: '#0f766e' },
  { label: 'Cobalt', value: '#1d4ed8' },
  { label: 'Indigo', value: '#4338ca' },
  { label: 'Emerald', value: '#047857' },
  { label: 'Amber', value: '#b45309' },
  { label: 'Rose', value: '#be123c' },
];

const BUBBLE_PRESETS = ['#0f766e', '#1d4ed8', '#334155', '#047857', '#6d28d9', '#be123c'];

interface SettingsViewProps {
  profile: UserProfile;
  settings: UserSettings;
  blockedUids: string[];
  usersCache: Record<string, UserProfile>;
  onUpdateSettings: (next: UserSettings) => Promise<void>;
  onUpdatePrivacy: (
    updates: Partial<
      Pick<UserProfile, 'discoverable' | 'showOnlineStatus' | 'showLastSeen' | 'readReceipts'>
    >
  ) => Promise<void>;
  onUnblockUser: (targetUid: string) => Promise<void>;
  onOpenProfileEditor: () => void;
  onLogout: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  settings,
  blockedUids,
  usersCache,
  onUpdateSettings,
  onUpdatePrivacy,
  onUnblockUser,
  onOpenProfileEditor,
  onLogout,
  onDeleteAccount,
}) => {
  const [copiedId, setCopiedId] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const patchSettings = async (patch: Partial<UserSettings>) => {
    const next = { ...settings, ...patch };
    await onUpdateSettings(next);
    setSavedNotice('Saved');
    window.setTimeout(() => setSavedNotice(''), 1200);
  };

  const toggleDesktopNotifs = async () => {
    if (!settings.desktopNotifications && 'Notification' in window) {
      await Notification.requestPermission();
    }
    await patchSettings({ desktopNotifications: !settings.desktopNotifications });
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 max-w-4xl mx-auto w-full space-y-6 pb-20">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Settings</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Customize themes, chat appearance, privacy, notifications, and account
          </p>
        </div>
        {savedNotice && (
          <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
            <Check className="w-3.5 h-3.5" />
            <span>{savedNotice}</span>
          </span>
        )}
      </div>

      {/* Account & Profile Summary */}
      <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Avatar src={profile.photoURL} name={profile.displayName} size="lg" online />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {profile.displayName}
              </h3>
              <p className="text-xs text-slate-500 font-mono-tabular">
                @{profile.username} · {profile.publicId}
              </p>
              {profile.bio && (
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{profile.bio}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(profile.publicId).catch(() => {});
                setCopiedId(true);
                window.setTimeout(() => setCopiedId(false), 1500);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5"
            >
              {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId ? 'Copied' : 'Copy ID'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenProfileEditor}
              style={{ backgroundColor: settings.accentColor }}
              className="px-3.5 py-2 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Profile &amp; Banner</span>
            </button>
          </div>
        </div>
      </section>

      {/* Appearance & Theme Customization */}
      <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
        <div className="flex items-center gap-2">
          <Palette className="w-5 h-5 text-teal-600" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Appearance &amp; Theme
          </h3>
        </div>

        {/* Light / Dark Mode */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Color Mode</p>
            <p className="text-xs text-slate-500">Switch between Light and Dark surfaces</p>
          </div>
          <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() =>
                void patchSettings({
                  themeMode: 'light',
                  appBgColor: '#f8fafc',
                  chatBgColor: '#f1f5f9',
                })
              }
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 ${
                settings.themeMode === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void patchSettings({
                  themeMode: 'dark',
                  appBgColor: '#0b1120',
                  chatBgColor: '#0f172a',
                })
              }
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 ${
                settings.themeMode === 'dark'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Dark</span>
            </button>
          </div>
        </div>

        {/* Theme Accent Color */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Accent Color</p>
            <p className="text-xs text-slate-500">Buttons, active tabs, and highlights</p>
          </div>
          <div className="flex items-center gap-2">
            {ACCENT_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                aria-label={p.label}
                onClick={() => void patchSettings({ accentColor: p.value })}
                style={{ backgroundColor: p.value }}
                className={`w-7 h-7 rounded-full border-2 transition-transform ${
                  settings.accentColor === p.value
                    ? 'border-slate-900 dark:border-white scale-110'
                    : 'border-transparent'
                }`}
              />
            ))}
            <input
              type="color"
              value={settings.accentColor}
              onChange={(e) => void patchSettings({ accentColor: e.target.value })}
              aria-label="Custom accent color"
              className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
            />
          </div>
        </div>

        {/* App Background & Chat Background */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">App Background</p>
              <p className="text-xs text-slate-500 font-mono-tabular">{settings.appBgColor}</p>
            </div>
            <input
              type="color"
              value={settings.appBgColor}
              onChange={(e) => void patchSettings({ appBgColor: e.target.value })}
              className="w-9 h-9 rounded-lg cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">Chat Background</p>
              <p className="text-xs text-slate-500 font-mono-tabular">{settings.chatBgColor}</p>
            </div>
            <input
              type="color"
              value={settings.chatBgColor}
              onChange={(e) => void patchSettings({ chatBgColor: e.target.value })}
              className="w-9 h-9 rounded-lg cursor-pointer"
            />
          </div>
        </div>

        {/* Chat Wallpaper Preset */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Chat Wallpaper</p>
            <p className="text-xs text-slate-500">Backdrop pattern behind message threads</p>
          </div>
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {(['solid', 'grid', 'dunes'] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => void patchSettings({ chatBgPreset: preset })}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize ${
                  settings.chatBgPreset === preset
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* Message Bubble Colors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              Outgoing Bubble Color
            </p>
            <div className="flex items-center gap-2">
              {BUBBLE_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => void patchSettings({ outgoingBubbleColor: c })}
                  style={{ backgroundColor: c }}
                  className={`w-6 h-6 rounded-full border-2 ${
                    settings.outgoingBubbleColor === c
                      ? 'border-slate-900 dark:border-white scale-110'
                      : 'border-transparent'
                  }`}
                />
              ))}
              <input
                type="color"
                value={settings.outgoingBubbleColor}
                onChange={(e) => void patchSettings({ outgoingBubbleColor: e.target.value })}
                className="w-7 h-7 rounded cursor-pointer"
              />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              Incoming Bubble Color (Light)
            </p>
            <div className="flex items-center gap-2">
              {['#ffffff', '#f1f5f9', '#e2e8f0', '#ecfeff', '#f0fdf4'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => void patchSettings({ incomingBubbleColor: c })}
                  style={{ backgroundColor: c }}
                  className={`w-6 h-6 rounded-full border ${
                    settings.incomingBubbleColor === c
                      ? 'border-teal-600 ring-2 ring-teal-500/40'
                      : 'border-slate-300'
                  }`}
                />
              ))}
              <input
                type="color"
                value={settings.incomingBubbleColor}
                onChange={(e) => void patchSettings({ incomingBubbleColor: e.target.value })}
                className="w-7 h-7 rounded cursor-pointer"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Notifications & Keyboard */}
      <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center gap-2">
          <Bell className="w-5 h-5 text-teal-600" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Notifications &amp; Messaging
          </h3>
        </div>

        {[
          {
            label: 'Notification Sounds',
            desc: 'Play ringtones and subtle alert tones',
            checked: settings.soundEnabled,
            onToggle: () => void patchSettings({ soundEnabled: !settings.soundEnabled }),
          },
          {
            label: 'Browser Notifications',
            desc: 'Show system alerts for incoming calls and messages',
            checked: settings.desktopNotifications,
            onToggle: () => void toggleDesktopNotifs(),
          },
          {
            label: 'Message Previews',
            desc: 'Display message snippets in notifications',
            checked: settings.messagePreview,
            onToggle: () => void patchSettings({ messagePreview: !settings.messagePreview }),
          },
          {
            label: 'Enter Key Sends Message',
            desc: 'Press Enter to send (Shift+Enter inserts a new line)',
            checked: settings.enterToSend,
            onToggle: () => void patchSettings({ enterToSend: !settings.enterToSend }),
          },
        ].map((item) => (
          <div
            key={item.label}
            className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 first:border-t-0 first:pt-0"
          >
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{item.label}</p>
              <p className="text-xs text-slate-500">{item.desc}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={item.checked}
              onClick={item.onToggle}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                item.checked ? 'bg-teal-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  item.checked ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        ))}
      </section>

      {/* Privacy & Blocked Users */}
      <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="w-5 h-5 text-teal-600" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Privacy &amp; Safety
          </h3>
        </div>

        {[
          {
            label: 'Discoverable in Search',
            desc: 'Allow other users to find you by username or User ID',
            checked: profile.discoverable,
            onToggle: () => void onUpdatePrivacy({ discoverable: !profile.discoverable }),
          },
          {
            label: 'Show Online Status',
            desc: 'Let contacts see when you are active',
            checked: profile.showOnlineStatus,
            onToggle: () => void onUpdatePrivacy({ showOnlineStatus: !profile.showOnlineStatus }),
          },
          {
            label: 'Show Last Seen',
            desc: 'Share your last active timestamp',
            checked: profile.showLastSeen,
            onToggle: () => void onUpdatePrivacy({ showLastSeen: !profile.showLastSeen }),
          },
          {
            label: 'Read Receipts',
            desc: 'Send seen checkmarks when you read messages',
            checked: profile.readReceipts,
            onToggle: () => void onUpdatePrivacy({ readReceipts: !profile.readReceipts }),
          },
        ].map((item) => (
          <div
            key={item.label}
            className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800"
          >
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{item.label}</p>
              <p className="text-xs text-slate-500">{item.desc}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={item.checked}
              onClick={item.onToggle}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                item.checked ? 'bg-teal-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  item.checked ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        ))}

        {/* Blocked Users List */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            Blocked Users · {blockedUids.length}
          </p>
          {blockedUids.length === 0 ? (
            <p className="text-xs text-slate-500">You have not blocked anyone.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
              {blockedUids.map((uid) => {
                const u = usersCache[uid];
                return (
                  <div key={uid} className="px-3.5 py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Avatar src={u?.photoURL} name={u?.displayName || uid} size="xs" />
                      <span className="text-sm font-medium">
                        {u?.displayName || uid} (@{u?.username || 'user'})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onUnblockUser(uid)}
                      className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium hover:bg-slate-200 dark:hover:bg-slate-700"
                    >
                      Unblock
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* WebRTC STUN / TURN Advanced Calling Config */}
      <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center gap-2">
          <PhoneCall className="w-5 h-5 text-teal-600" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            WebRTC STUN / TURN Relay
          </h3>
        </div>
        <p className="text-xs text-slate-500">
          Google STUN servers are enabled by default. Optionally add a custom TURN server for strict
          corporate or symmetric carrier NATs.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={settings.turnServerUrl}
            onChange={(e) => void patchSettings({ turnServerUrl: e.target.value })}
            placeholder="turn:relay.example.com:3478"
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
          />
          <input
            type="text"
            value={settings.turnUsername}
            onChange={(e) => void patchSettings({ turnUsername: e.target.value })}
            placeholder="TURN username"
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
          />
          <input
            type="password"
            value={settings.turnCredential}
            onChange={(e) => void patchSettings({ turnCredential: e.target.value })}
            placeholder="TURN credential"
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
          />
        </div>
      </section>

      {/* Account Actions */}
      <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-rose-600" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Manage Account
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => void onLogout()}
            className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-medium text-slate-800 dark:text-slate-100 flex items-center gap-2 min-h-[44px]"
          >
            <LogOut className="w-4 h-4" />
            <span>Log Out</span>
          </button>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-sm font-medium flex items-center gap-2 min-h-[44px]"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete Account</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void onDeleteAccount()}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold min-h-[44px]"
              >
                Confirm Permanent Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-2.5 rounded-xl text-sm text-slate-500"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
