import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  Phone,
  Search,
  Settings,
  Users,
  UserPlus,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  CallSession,
  Conversation,
  ConversationMember,
  DEFAULT_SETTINGS,
  FriendRequest,
  Message,
  NavSection,
  UserPrivateAccount,
  UserProfile,
  UserSettings,
} from './types';
import {
  changeUsername,
  deleteAccountData,
  logoutUser,
  updateBlockedUsers,
  updatePresence,
  updateUserProfileDetails,
  updateUserSettings,
} from './services/authService';
import {
  addGroupMember,
  clearConversationForMe,
  createGroupConversation,
  deleteConversation,
  editMessage,
  getOrCreateDmConversation,
  leaveGroup,
  markMessagesDeliveredAndSeen,
  removeFriendOrRequest,
  removeGroupMember,
  respondFriendRequest,
  sendFriendRequest,
  sendMessage,
  softDeleteMessage,
  toggleGroupAdminRole,
  toggleMessageReaction,
  updateGroupDetails,
  updateTypingTimestamp,
} from './services/chatService';
import { uploadConversationMedia } from './services/storageService';
import { ActiveCallMedia, WebRTCCallManager } from './services/webrtcService';
import { AuthScreen } from './components/AuthScreen';
import { Avatar } from './components/Avatar';
import { BrandLogo } from './components/BrandLogo';
import { CallHistoryPanel } from './components/CallHistoryPanel';
import { CallOverlay } from './components/CallOverlay';
import { ChatInfoDrawer } from './components/ChatInfoDrawer';
import { ChatWindow } from './components/ChatWindow';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ForwardModal } from './components/ForwardModal';
import { FriendsPanel } from './components/FriendsPanel';
import { GroupModal } from './components/GroupModal';
import { ProfileModal } from './components/ProfileModal';
import { SettingsView } from './components/SettingsView';
import { formatConversationTime, playRingtoneBeep } from './utils/formatters';

const LOCAL_SETTINGS_KEY = 'gunjan_cached_settings_v1';

function loadCachedSettings(): UserSettings {
  try {
    const raw =
      localStorage.getItem(LOCAL_SETTINGS_KEY) ||
      localStorage.getItem('kova_cached_settings_v1');
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<User | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateAccount, setPrivateAccount] = useState<UserPrivateAccount | null>(null);
  const [settings, setSettings] = useState<UserSettings>(loadCachedSettings);

  const [navSection, setNavSection] = useState<NavSection>('chats');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [chatFilter, setChatFilter] = useState('');

  const [messages, setMessages] = useState<Message[]>([]);
  const [membersMap, setMembersMap] = useState<Record<string, ConversationMember>>({});
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [calls, setCalls] = useState<CallSession[]>([]);
  const [usersCache, setUsersCache] = useState<Record<string, UserProfile>>({});

  // Modals / Drawers
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [forwardingMsg, setForwardingMsg] = useState<Message | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [toastError, setToastError] = useState('');

  // WebRTC Calling state
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);
  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [callMedia, setCallMedia] = useState<ActiveCallMedia | null>(null);

  const callManagerRef = useRef<WebRTCCallManager | null>(null);
  const lastTypingSentRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToastError(msg);
    window.setTimeout(() => setToastError(''), 4500);
  }, []);

  // Apply theme & CSS custom properties immediately and persist locally
  useEffect(() => {
    const root = document.documentElement;
    if (settings.themeMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.style.setProperty('--kova-accent', settings.accentColor);
    root.style.setProperty('--kova-app-bg', settings.appBgColor);
    root.style.setProperty('--kova-chat-bg', settings.chatBgColor);
    try {
      localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota
    }
  }, [settings]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setPrivateAccount(null);
        setPendingGoogleUser(null);
        setConversations([]);
        setActiveConvId(null);
        setAuthReady(true);
        return;
      }

      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (!snap.exists()) {
          setPendingGoogleUser(user);
          setProfile(null);
        } else {
          setPendingGoogleUser(null);
        }
      } catch (err) {
        console.warn('Initial profile lookup error:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const uid = firebaseUser?.uid || '';

  // Subscribe to own profile & private settings when authenticated & onboarded
  useEffect(() => {
    if (!uid || pendingGoogleUser) return;

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const p = snap.data() as UserProfile;
          setProfile(p);
          setUsersCache((prev) => ({ ...prev, [p.uid]: p }));
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'users', uid, 'private', 'account'),
      (snap) => {
        if (snap.exists()) {
          const acc = snap.data() as UserPrivateAccount;
          setPrivateAccount(acc);
          if (acc.settings) {
            setSettings({ ...DEFAULT_SETTINGS, ...acc.settings });
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/private/account`)
    );

    return () => {
      unsubProfile();
      unsubPrivate();
    };
  }, [uid, pendingGoogleUser]);

  // Online / offline presence lifecycle
  useEffect(() => {
    if (!profile?.uid) return;
    void updatePresence(profile.uid, true);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void updatePresence(profile.uid, true);
      } else {
        void updatePresence(profile.uid, false);
      }
    };
    const handleUnload = () => {
      void updatePresence(profile.uid, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [profile?.uid]);

  // Subscribe to conversations
  useEffect(() => {
    if (!profile?.uid) return;
    const q = query(
      collection(db, 'conversations'),
      where('memberUids', 'array-contains', profile.uid),
      limit(50)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Conversation);
        list.sort((a, b) => {
          const ta = a.lastMessageAt?.toMillis() || a.updatedAt?.toMillis() || 0;
          const tb = b.lastMessageAt?.toMillis() || b.updatedAt?.toMillis() || 0;
          return tb - ta;
        });
        setConversations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
    );
  }, [profile?.uid]);

  // Subscribe to friend requests (sent + received)
  useEffect(() => {
    if (!profile?.uid) return;
    let fromList: FriendRequest[] = [];
    let toList: FriendRequest[] = [];

    const mergeAndSet = () => {
      const map = new Map<string, FriendRequest>();
      for (const r of [...fromList, ...toList]) {
        map.set(r.id, r);
      }
      setFriendRequests(Array.from(map.values()));
    };

    const unsubFrom = onSnapshot(
      query(
        collection(db, 'friendRequests'),
        where('fromUid', '==', profile.uid),
        limit(50)
      ),
      (snap) => {
        fromList = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequest, 'id'>) }));
        mergeAndSet();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'friendRequests')
    );

    const unsubTo = onSnapshot(
      query(
        collection(db, 'friendRequests'),
        where('toUid', '==', profile.uid),
        limit(50)
      ),
      (snap) => {
        toList = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequest, 'id'>) }));
        mergeAndSet();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'friendRequests')
    );

    return () => {
      unsubFrom();
      unsubTo();
    };
  }, [profile?.uid]);

  // Subscribe to call history & incoming ringing calls
  useEffect(() => {
    if (!profile?.uid) return;
    const q = query(
      collection(db, 'calls'),
      where('participantUids', 'array-contains', profile.uid),
      limit(40)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as CallSession);
        list.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setCalls(list);

        const ringingForMe = list.find(
          (c) => c.calleeId === profile.uid && c.status === 'ringing'
        );
        setIncomingCall((prev) => {
          if (ringingForMe && (!prev || prev.id !== ringingForMe.id)) {
            if (settings.desktopNotifications && 'Notification' in window && Notification.permission === 'granted') {
              new Notification(`Incoming ${ringingForMe.callType} call`, {
                body: `${ringingForMe.callerName} is calling you on GUNJAN`,
              });
            }
          }
          return ringingForMe || null;
        });

        setActiveCall((prev) => {
          if (!prev) return null;
          const updated = list.find((c) => c.id === prev.id);
          return updated || prev;
        });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'calls')
    );
  }, [profile?.uid, settings.desktopNotifications]);

  // Ringtone sound for incoming call
  useEffect(() => {
    if (!incomingCall || activeCall || !settings.soundEnabled) return;
    const stopBeep = playRingtoneBeep();
    return stopBeep;
  }, [incomingCall, activeCall, settings.soundEnabled]);

  // Hydrate usersCache for all UIDs referenced in conversations, friends, calls, blocked list
  useEffect(() => {
    if (!profile?.uid) return;
    const needed = new Set<string>();
    conversations.forEach((c) => c.memberUids.forEach((u) => needed.add(u)));
    friendRequests.forEach((r) => {
      needed.add(r.fromUid);
      needed.add(r.toUid);
    });
    calls.forEach((c) => c.participantUids.forEach((u) => needed.add(u)));
    privateAccount?.blockedUids?.forEach((u) => needed.add(u));

    const missing = Array.from(needed).filter((u) => u && !usersCache[u]);
    if (missing.length === 0) return;

    let cancelled = false;
    Promise.all(
      missing.slice(0, 30).map(async (targetUid) => {
        try {
          const snap = await getDoc(doc(db, 'users', targetUid));
          return snap.exists() ? (snap.data() as UserProfile) : null;
        } catch {
          return null;
        }
      })
    ).then((fetched) => {
      if (cancelled) return;
      const patch: Record<string, UserProfile> = {};
      fetched.forEach((u) => {
        if (u) patch[u.uid] = u;
      });
      if (Object.keys(patch).length > 0) {
        setUsersCache((prev) => ({ ...prev, ...patch }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [profile?.uid, conversations, friendRequests, calls, privateAccount?.blockedUids, usersCache]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  // Live listener for active DM peer's presence/profile updates
  useEffect(() => {
    if (!profile?.uid || !activeConversation || activeConversation.type !== 'dm') return;
    const peerUid = activeConversation.memberUids.find((u) => u !== profile.uid);
    if (!peerUid) return;
    return onSnapshot(
      doc(db, 'users', peerUid),
      (snap) => {
        if (snap.exists()) {
          const u = snap.data() as UserProfile;
          setUsersCache((prev) => ({ ...prev, [u.uid]: u }));
        }
      },
      () => {}
    );
  }, [profile?.uid, activeConversation]);

  // Subscribe to messages & members of active conversation
  useEffect(() => {
    if (!profile?.uid || !activeConvId) {
      setMessages([]);
      setMembersMap({});
      return;
    }

    const msgQ = query(
      collection(db, 'conversations', activeConvId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(150)
    );
    const unsubMsgs = onSnapshot(
      msgQ,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Message);
        setMessages(list);
        void markMessagesDeliveredAndSeen(
          activeConvId,
          profile.uid,
          list,
          profile.readReceipts
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${activeConvId}/messages`)
    );

    const unsubMembers = onSnapshot(
      collection(db, 'conversations', activeConvId, 'members'),
      (snap) => {
        const next: Record<string, ConversationMember> = {};
        snap.docs.forEach((d) => {
          const m = d.data() as ConversationMember;
          next[m.uid] = m;
        });
        setMembersMap(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${activeConvId}/members`)
    );

    return () => {
      unsubMsgs();
      unsubMembers();
    };
  }, [profile?.uid, profile?.readReceipts, activeConvId]);

  // Cleanup call manager on unmount
  useEffect(() => {
    return () => {
      callManagerRef.current?.cleanup();
    };
  }, []);

  const ensureCallManager = useCallback(() => {
    if (!callManagerRef.current) {
      callManagerRef.current = new WebRTCCallManager(
        (media) => setCallMedia(media),
        () => {
          callManagerRef.current?.cleanup();
          setActiveCall(null);
          setCallMedia(null);
        }
      );
    }
    return callManagerRef.current;
  }, []);

  const handleStartCall = useCallback(
    async (target: UserProfile, callType: 'voice' | 'video') => {
      if (!profile) return;
      if (privateAccount?.blockedUids.includes(target.uid)) {
        showToast('Unblock this user before calling.');
        return;
      }
      try {
        const conv = await getOrCreateDmConversation(profile, target);
        const mgr = ensureCallManager();
        const session = await mgr.startOutgoingCall({
          caller: profile,
          callee: target,
          callType,
          conversationId: conv.id,
          settings,
        });
        setActiveCall(session);
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Could not start call. Please allow microphone/camera permissions.'
        );
      }
    },
    [profile, privateAccount?.blockedUids, ensureCallManager, settings, showToast]
  );

  const handleAcceptIncomingCall = useCallback(async () => {
    if (!incomingCall || !profile) return;
    try {
      const mgr = ensureCallManager();
      await mgr.acceptIncomingCall(incomingCall, profile, settings);
      setActiveCall({ ...incomingCall, status: 'active' });
      setIncomingCall(null);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Could not answer call. Check microphone/camera permissions.'
      );
    }
  }, [incomingCall, profile, ensureCallManager, settings, showToast]);

  const handleRejectIncomingCall = useCallback(async () => {
    if (!incomingCall) return;
    const mgr = ensureCallManager();
    await mgr.rejectCall(incomingCall.id);
    setIncomingCall(null);
  }, [incomingCall, ensureCallManager]);

  const handleEndActiveCall = useCallback(
    async (durationSec: number) => {
      if (!activeCall) return;
      const wasMissed = activeCall.status === 'ringing' && activeCall.callerId === profile?.uid;
      const mgr = ensureCallManager();
      await mgr.endCall(activeCall.id, durationSec, wasMissed);
      setActiveCall(null);
      setCallMedia(null);
    },
    [activeCall, profile?.uid, ensureCallManager]
  );

  const handleTyping = useCallback(() => {
    if (!activeConvId || !profile?.uid) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current > 2400) {
      lastTypingSentRef.current = now;
      void updateTypingTimestamp(activeConvId, profile.uid);
    }
  }, [activeConvId, profile?.uid]);

  const handleStartChatWithUser = useCallback(
    async (target: UserProfile) => {
      if (!profile) return;
      const conv = await getOrCreateDmConversation(profile, target);
      setUsersCache((prev) => ({ ...prev, [target.uid]: target }));
      setActiveConvId(conv.id);
      setNavSection('chats');
    },
    [profile]
  );

  const friendsList = useMemo(() => {
    if (!profile) return [];
    return friendRequests
      .filter((r) => r.status === 'accepted')
      .map((r) => {
        const friendUid = r.fromUid === profile.uid ? r.toUid : r.fromUid;
        return usersCache[friendUid];
      })
      .filter((u): u is UserProfile => Boolean(u));
  }, [friendRequests, profile, usersCache]);

  const pendingRequestCount = useMemo(() => {
    if (!profile) return 0;
    return friendRequests.filter((r) => r.status === 'pending' && r.toUid === profile.uid).length;
  }, [friendRequests, profile]);

  const filteredConversations = useMemo(() => {
    const q = chatFilter.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      if (conv.type === 'group') {
        return conv.name.toLowerCase().includes(q);
      }
      const otherUid = conv.memberUids.find((u) => u !== profile?.uid) || '';
      const other = usersCache[otherUid];
      return (
        other?.displayName.toLowerCase().includes(q) ||
        other?.username.toLowerCase().includes(q) ||
        conv.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [conversations, chatFilter, profile?.uid, usersCache]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200">
        <div className="flex flex-col items-center gap-3">
          <BrandLogo size="lg" accentColor={settings.accentColor} />
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
            <span className="text-xs font-medium">Loading GUNJAN...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!firebaseUser || pendingGoogleUser || !profile) {
    return (
      <AuthScreen
        pendingGoogleUser={pendingGoogleUser}
        onGoogleOnboardingNeeded={(u) => setPendingGoogleUser(u)}
        onAuthComplete={async () => {
          setPendingGoogleUser(null);
          if (auth.currentUser) {
            const snap = await getDoc(doc(db, 'users', auth.currentUser.uid));
            if (snap.exists()) {
              setProfile(snap.data() as UserProfile);
            }
          }
        }}
      />
    );
  }

  const blockedUids = privateAccount?.blockedUids || [];
  const activeDmOtherUid =
    activeConversation?.type === 'dm'
      ? activeConversation.memberUids.find((u) => u !== profile.uid) || ''
      : '';
  const isActiveChatBlocked = Boolean(activeDmOtherUid && blockedUids.includes(activeDmOtherUid));

  const showMobileChatOnly = Boolean(navSection === 'chats' && activeConversation);

  return (
    <div
      className="h-dvh w-full flex flex-col md:flex-row overflow-hidden text-slate-900 dark:text-slate-100"
      style={{ backgroundColor: settings.appBgColor }}
    >
      {/* Toast Error Banner */}
      {toastError && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-rose-700 text-white text-xs font-medium shadow-lg max-w-md text-center">
          {toastError}
        </div>
      )}

      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex flex-col items-center justify-between w-[72px] shrink-0 py-4 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-20">
        <div className="flex flex-col items-center gap-3 w-full">
          <button
            type="button"
            onClick={() => setNavSection('chats')}
            className="mb-2 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            aria-label="GUNJAN Home"
            title="GUNJAN"
          >
            <BrandLogo compact size="lg" accentColor={settings.accentColor} />
          </button>

          {[
            { id: 'chats' as const, label: 'Chats', icon: MessageSquare, badge: 0 },
            { id: 'friends' as const, label: 'People', icon: UserPlus, badge: pendingRequestCount },
            { id: 'calls' as const, label: 'Calls', icon: Phone, badge: 0 },
            { id: 'settings' as const, label: 'Settings', icon: Settings, badge: 0 },
          ].map((item) => {
            const Icon = item.icon;
            const active = navSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setNavSection(item.id)}
                title={item.label}
                aria-label={item.label}
                style={active ? { color: settings.accentColor } : undefined}
                className={`relative w-12 h-12 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'bg-slate-100 dark:bg-slate-800 font-semibold'
                    : 'text-slate-500 hover:bg-slate-100/70 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] leading-none">{item.label}</span>
                {item.badge > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center font-mono-tabular">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowProfileModal(true)}
          title="Edit Profile"
          className="p-1 rounded-full hover:ring-2 hover:ring-teal-500/40 transition-all"
        >
          <Avatar src={profile.photoURL} name={profile.displayName} size="md" online />
        </button>
      </aside>

      {/* Conversation List Pane (Visible on Chats tab: full-screen on mobile when no chat selected, fixed sidebar on desktop) */}
      {navSection === 'chats' && (
        <section
          className={`${
            showMobileChatOnly ? 'hidden md:flex' : 'flex'
          } flex-col w-full md:w-80 lg:w-96 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-full overflow-hidden`}
        >
          {/* Sidebar App Header */}
          <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setShowProfileModal(true)}
                className="md:hidden shrink-0"
                aria-label="My profile"
              >
                <Avatar src={profile.photoURL} name={profile.displayName} size="sm" online />
              </button>
              <BrandLogo size="sm" accentColor={settings.accentColor} />
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setNavSection('friends')}
                title="New Private Chat"
                aria-label="New Private Chat"
                className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <MessageSquarePlus className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setShowGroupModal(true)}
                title="New Group"
                aria-label="Create New Group"
                className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <Users className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="p-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={chatFilter}
                onChange={(e) => setChatFilter(e.target.value)}
                placeholder="Search conversations..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
            </div>
          </div>

          {/* Conversation Rows */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70 pb-16 md:pb-0">
            {filteredConversations.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {chatFilter ? 'No chats match your search' : 'No conversations yet'}
                </p>
                <p className="text-xs text-slate-500">
                  Find friends by @username or User ID to start messaging or create a group.
                </p>
                <button
                  type="button"
                  onClick={() => setNavSection('friends')}
                  style={{ backgroundColor: settings.accentColor }}
                  className="px-4 py-2 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Find Friends</span>
                </button>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = conv.id === activeConvId;
                const otherUid =
                  conv.type === 'dm'
                    ? conv.memberUids.find((u) => u !== profile.uid) || ''
                    : '';
                const other = otherUid ? usersCache[otherUid] : undefined;
                const title =
                  conv.type === 'group'
                    ? conv.name
                    : other?.displayName || other?.username || 'Direct Chat';
                const photo = conv.type === 'group' ? conv.photoURL : other?.photoURL;

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      setActiveConvId(conv.id);
                      setShowInfoDrawer(false);
                    }}
                    className={`w-full px-4 py-3 flex items-center gap-3 text-left transition-colors min-h-[68px] ${
                      isSelected
                        ? 'bg-slate-100 dark:bg-slate-800/90'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <Avatar
                      src={photo}
                      name={title}
                      size="md"
                      isGroup={conv.type === 'group'}
                      online={
                        conv.type === 'dm' && other?.showOnlineStatus ? other.online : undefined
                      }
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {title}
                        </p>
                        <span className="text-[11px] text-slate-400 font-mono-tabular shrink-0">
                          {formatConversationTime(conv.lastMessageAt)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {conv.lastMessageText || 'Start the conversation'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* Main Content Area */}
      <main
        className={`${
          navSection === 'chats' && !showMobileChatOnly ? 'hidden md:flex' : 'flex'
        } flex-1 h-full overflow-hidden flex-col relative pb-16 md:pb-0 ${
          showMobileChatOnly ? '!pb-0' : ''
        }`}
      >
        {navSection !== 'chats' && (
          <header className="h-16 px-4 sm:px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
            <BrandLogo size="sm" accentColor={settings.accentColor} />
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {navSection === 'friends'
                  ? 'People & Friends'
                  : navSection === 'calls'
                    ? 'Call History'
                    : 'Settings'}
              </span>
              <button
                type="button"
                onClick={() => setShowProfileModal(true)}
                className="md:hidden"
                aria-label="My profile"
              >
                <Avatar src={profile.photoURL} name={profile.displayName} size="sm" online />
              </button>
            </div>
          </header>
        )}
        {navSection === 'chats' && activeConversation && (
          <ChatWindow
            currentUser={profile}
            conversation={activeConversation}
            messages={messages}
            membersMap={membersMap}
            usersCache={usersCache}
            settings={settings}
            isBlocked={isActiveChatBlocked}
            onBackMobile={() => {
              setActiveConvId(null);
              setShowInfoDrawer(false);
            }}
            onStartCall={(target, type) => void handleStartCall(target, type)}
            onOpenInfo={() => setShowInfoDrawer(true)}
            onSendText={async (text, replyTo) => {
              await sendMessage(activeConversation.id, profile, {
                type: 'text',
                text,
                replyTo,
              });
            }}
            onSaveEdit={async (msgId, newText) => {
              await editMessage(activeConversation.id, msgId, newText);
            }}
            onDeleteMessage={async (msgId) => {
              await softDeleteMessage(activeConversation.id, msgId);
            }}
            onReactMessage={async (msg, emoji) => {
              await toggleMessageReaction(activeConversation.id, msg, emoji, profile.uid);
            }}
            onForwardMessage={(msg) => setForwardingMsg(msg)}
            onSendFile={async (file, kind, replyTo) => {
              try {
                setUploadProgress(0);
                const url = await uploadConversationMedia(
                  activeConversation.id,
                  file,
                  file.name,
                  file.type,
                  (pct) => setUploadProgress(pct)
                );
                await sendMessage(activeConversation.id, profile, {
                  type: kind,
                  text: '',
                  mediaURL: url,
                  mediaName: file.name,
                  mediaMime: file.type,
                  mediaSize: file.size,
                  replyTo,
                });
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'File upload failed.');
              } finally {
                setUploadProgress(null);
              }
            }}
            onSendVoice={async (blob, durationSec, replyTo) => {
              try {
                setUploadProgress(0);
                const fileName = `voice_${Date.now()}.webm`;
                const url = await uploadConversationMedia(
                  activeConversation.id,
                  blob,
                  fileName,
                  blob.type || 'audio/webm',
                  (pct) => setUploadProgress(pct)
                );
                await sendMessage(activeConversation.id, profile, {
                  type: 'audio',
                  text: '',
                  mediaURL: url,
                  mediaName: fileName,
                  mediaMime: blob.type || 'audio/webm',
                  mediaSize: blob.size,
                  audioDuration: durationSec,
                  replyTo,
                });
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Voice upload failed.');
              } finally {
                setUploadProgress(null);
              }
            }}
            onTyping={handleTyping}
            onClearConversation={async () => {
              await clearConversationForMe(activeConversation.id, profile.uid);
            }}
            onDeleteConversation={async () => {
              const idToDelete = activeConversation.id;
              setActiveConvId(null);
              setShowInfoDrawer(false);
              await deleteConversation(idToDelete);
            }}
            uploadProgress={uploadProgress}
          />
        )}

        {navSection === 'chats' && !activeConversation && (
          <div className="flex-1 flex items-center justify-center p-8 text-center">
            <div className="max-w-sm space-y-4">
              <div
                className="w-16 h-16 rounded-3xl mx-auto flex items-center justify-center text-white shadow-sm"
                style={{ backgroundColor: settings.accentColor }}
              >
                <MessageSquare className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white font-display">
                Select a conversation
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Choose a chat from the sidebar, search for friends by username or User ID, or start
                a new group conversation.
              </p>
              <div className="flex items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setNavSection('friends')}
                  style={{ backgroundColor: settings.accentColor }}
                  className="px-4 py-2.5 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Find People</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGroupModal(true)}
                  className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Users className="w-4 h-4" />
                  <span>New Group</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {navSection === 'friends' && (
          <FriendsPanel
            currentUser={profile}
            friendRequests={friendRequests}
            usersCache={usersCache}
            blockedUids={blockedUids}
            onSendRequest={async (targetUid) => {
              await sendFriendRequest(profile.uid, targetUid);
            }}
            onRespondRequest={async (reqId, status) => {
              await respondFriendRequest(reqId, status);
            }}
            onRemoveFriend={async (reqId) => {
              await removeFriendOrRequest(reqId);
            }}
            onStartChat={handleStartChatWithUser}
            onStartCall={(target, type) => void handleStartCall(target, type)}
          />
        )}

        {navSection === 'calls' && (
          <CallHistoryPanel
            currentUser={profile}
            calls={calls}
            usersCache={usersCache}
            onStartCall={(target, type) => void handleStartCall(target, type)}
          />
        )}

        {navSection === 'settings' && (
          <SettingsView
            profile={profile}
            settings={settings}
            blockedUids={blockedUids}
            usersCache={usersCache}
            onUpdateSettings={async (next) => {
              setSettings(next);
              await updateUserSettings(profile.uid, next);
            }}
            onUpdatePrivacy={async (updates) => {
              await updateUserProfileDetails(profile.uid, updates);
            }}
            onUnblockUser={async (targetUid) => {
              await updateBlockedUsers(
                profile.uid,
                blockedUids.filter((id) => id !== targetUid)
              );
            }}
            onOpenProfileEditor={() => setShowProfileModal(true)}
            onLogout={() => logoutUser(profile.uid)}
            onDeleteAccount={() => deleteAccountData(profile, privateAccount)}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (Hidden inside active chat so Android keyboard has full screen!) */}
      {!showMobileChatOnly && (
        <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 items-center">
          {[
            { id: 'chats' as const, label: 'Chats', icon: MessageSquare, badge: 0 },
            { id: 'friends' as const, label: 'People', icon: UserPlus, badge: pendingRequestCount },
            { id: 'calls' as const, label: 'Calls', icon: Phone, badge: 0 },
            { id: 'settings' as const, label: 'Settings', icon: Settings, badge: 0 },
          ].map((item) => {
            const Icon = item.icon;
            const active = navSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setNavSection(item.id)}
                style={active ? { color: settings.accentColor } : undefined}
                className={`relative flex flex-col items-center justify-center h-full ${
                  active ? 'font-semibold' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] mt-1 leading-none">{item.label}</span>
                {item.badge > 0 && (
                  <span className="absolute top-2 right-6 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center font-mono-tabular">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      )}

      {/* Modals & Overlays */}
      {showGroupModal && (
        <GroupModal
          currentUser={profile}
          friends={friendsList}
          onClose={() => setShowGroupModal(false)}
          onCreateGroup={async (params) => {
            const conv = await createGroupConversation({
              creator: profile,
              ...params,
            });
            setActiveConvId(conv.id);
            setNavSection('chats');
          }}
        />
      )}

      {showProfileModal && (
        <ProfileModal
          profile={profile}
          authHandle={privateAccount?.authHandle || ''}
          onClose={() => setShowProfileModal(false)}
          onSaveProfile={async (updates) => {
            if (updates.newUsername) {
              await changeUsername(
                profile.uid,
                profile.username,
                updates.newUsername,
                privateAccount?.authHandle || ''
              );
            }
            await updateUserProfileDetails(profile.uid, {
              displayName: updates.displayName,
              bio: updates.bio,
              photoURL: updates.photoURL,
              bannerURL: updates.bannerURL,
            });
          }}
        />
      )}

      {showInfoDrawer && activeConversation && (
        <ChatInfoDrawer
          currentUser={profile}
          conversation={activeConversation}
          usersCache={usersCache}
          isBlocked={isActiveChatBlocked}
          onClose={() => setShowInfoDrawer(false)}
          onStartCall={(target, type) => void handleStartCall(target, type)}
          onToggleBlock={async (targetUid) => {
            const next = blockedUids.includes(targetUid)
              ? blockedUids.filter((id) => id !== targetUid)
              : [...blockedUids, targetUid];
            await updateBlockedUsers(profile.uid, next);
          }}
          onUpdateGroup={async (updates) => {
            await updateGroupDetails(activeConversation.id, updates);
          }}
          onAddMember={async (target) => {
            await addGroupMember(activeConversation, target, profile);
          }}
          onRemoveMember={async (targetUid, targetUsername) => {
            await removeGroupMember(activeConversation, targetUid, targetUsername, profile);
          }}
          onToggleAdmin={async (targetUid, makeAdmin) => {
            await toggleGroupAdminRole(activeConversation, targetUid, makeAdmin);
          }}
          onLeaveGroup={async () => {
            const id = activeConversation.id;
            setActiveConvId(null);
            setShowInfoDrawer(false);
            await leaveGroup(activeConversation, profile);
            setConversations((prev) => prev.filter((c) => c.id !== id));
          }}
          onDeleteGroup={async () => {
            const id = activeConversation.id;
            setActiveConvId(null);
            setShowInfoDrawer(false);
            await deleteConversation(id);
          }}
        />
      )}

      {forwardingMsg && (
        <ForwardModal
          message={forwardingMsg}
          conversations={conversations}
          currentUser={profile}
          usersCache={usersCache}
          onForwardTo={async (targetConv) => {
            await sendMessage(targetConv.id, profile, {
              type: forwardingMsg.type === 'system' ? 'text' : forwardingMsg.type,
              text: forwardingMsg.text,
              mediaURL: forwardingMsg.mediaURL,
              mediaName: forwardingMsg.mediaName,
              mediaMime: forwardingMsg.mediaMime,
              mediaSize: forwardingMsg.mediaSize,
              audioDuration: forwardingMsg.audioDuration,
              forwardedFrom: forwardingMsg.senderName,
            });
          }}
          onClose={() => setForwardingMsg(null)}
        />
      )}

      {/* Active Call or Incoming Ringing Call Overlay */}
      {(activeCall || incomingCall) && (
        <CallOverlay
          currentUser={profile}
          call={(activeCall || incomingCall)!}
          media={callMedia}
          isIncomingRinging={Boolean(incomingCall && !activeCall)}
          onAccept={() => void handleAcceptIncomingCall()}
          onReject={() => void handleRejectIncomingCall()}
          onEnd={(dur) => void handleEndActiveCall(dur)}
          onToggleMic={() => callManagerRef.current?.toggleMic()}
          onToggleCamera={() => void callManagerRef.current?.toggleCamera()}
          onSwitchCamera={() => void callManagerRef.current?.switchCamera()}
          onToggleScreenShare={async () => {
            const mgr = callManagerRef.current;
            if (!mgr) return;
            if (callMedia?.isScreenSharing) {
              await mgr.stopScreenShare();
            } else {
              await mgr.startScreenShare(profile.uid);
            }
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
