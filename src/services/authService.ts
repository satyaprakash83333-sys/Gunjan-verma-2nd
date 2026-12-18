import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  deleteUser,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_ASSETS,
  DEFAULT_SETTINGS,
  UserPrivateAccount,
  UserProfile,
  UserSettings,
  VALIDATION,
} from '../types';

function generatePublicId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `KV-${suffix}`;
}

async function allocateUniquePublicId(): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = generatePublicId();
    const snap = await getDoc(doc(db, 'publicIds', candidate));
    if (!snap.exists()) {
      return candidate;
    }
  }
  return `KV-${Date.now().toString(36).toUpperCase().slice(-6).padStart(6, 'X')}`;
}

export function validateUsernameInput(username: string): string | null {
  const trimmed = username.trim();
  if (!VALIDATION.USERNAME_REGEX.test(trimmed)) {
    return 'Username must be 3-24 characters using letters, numbers, or underscores.';
  }
  return null;
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const lower = username.trim().toLowerCase();
  if (!VALIDATION.USERNAME_REGEX.test(lower)) return false;
  try {
    const snap = await getDoc(doc(db, 'usernames', lower));
    return !snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `usernames/${lower}`);
  }
}

async function createInitialUserRecords(params: {
  user: User;
  username: string;
  displayName: string;
  authHandle: string;
  email: string;
  photoURL?: string;
}): Promise<UserProfile> {
  const cleanUsername = params.username.trim();
  const lower = cleanUsername.toLowerCase();
  const cleanDisplayName = params.displayName.trim().slice(0, VALIDATION.MAX_DISPLAY_NAME) || cleanUsername;
  const publicId = await allocateUniquePublicId();

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'usernames', lower), {
    uid: params.user.uid,
    username: cleanUsername,
    authHandle: params.authHandle.slice(0, 160),
    createdAt: now,
  });

  batch.set(doc(db, 'publicIds', publicId), {
    uid: params.user.uid,
    publicId,
    createdAt: now,
  });

  const profilePayload = {
    uid: params.user.uid,
    publicId,
    username: cleanUsername,
    usernameLower: lower,
    displayName: cleanDisplayName,
    bio: '',
    photoURL: (params.photoURL || '').slice(0, VALIDATION.MAX_URL_LENGTH),
    bannerURL: DEFAULT_ASSETS.PROFILE_BANNER,
    discoverable: true,
    showOnlineStatus: true,
    showLastSeen: true,
    readReceipts: true,
    online: true,
    lastSeen: now,
    createdAt: now,
    updatedAt: now,
  };

  batch.set(doc(db, 'users', params.user.uid), profilePayload);

  batch.set(doc(db, 'users', params.user.uid, 'private', 'account'), {
    uid: params.user.uid,
    email: params.email.slice(0, 160),
    authHandle: params.authHandle.slice(0, 160),
    blockedUids: [],
    settings: DEFAULT_SETTINGS,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.user.uid}`);
  }

  const createdSnap = await getDoc(doc(db, 'users', params.user.uid));
  return createdSnap.data() as UserProfile;
}

export async function registerWithUsername(
  username: string,
  password: string,
  displayName: string
): Promise<UserProfile> {
  const usernameErr = validateUsernameInput(username);
  if (usernameErr) throw new Error(usernameErr);
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  const lower = username.trim().toLowerCase();
  const available = await isUsernameAvailable(lower);
  if (!available) {
    throw new Error('That username is already taken.');
  }

  const authHandle = `${lower}.${Date.now().toString(36)}@users.kova.internal`;
  const cred = await createUserWithEmailAndPassword(auth, authHandle, password);
  await updateProfile(cred.user, {
    displayName: displayName.trim().slice(0, VALIDATION.MAX_DISPLAY_NAME) || username.trim(),
  });

  return createInitialUserRecords({
    user: cred.user,
    username,
    displayName,
    authHandle,
    email: '',
    photoURL: '',
  });
}

export async function loginWithUsername(username: string, password: string): Promise<void> {
  const lower = username.trim().toLowerCase();
  if (!VALIDATION.USERNAME_REGEX.test(lower)) {
    throw new Error('Enter a valid username (3-24 letters, numbers, or underscores).');
  }
  let lockSnap;
  try {
    lockSnap = await getDoc(doc(db, 'usernames', lower));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `usernames/${lower}`);
  }

  if (!lockSnap.exists()) {
    throw new Error('No account found with that username.');
  }
  const data = lockSnap.data() as { authHandle?: string };
  if (!data.authHandle) {
    throw new Error('This account uses Google Sign-In. Please click "Continue with Google".');
  }

  await signInWithEmailAndPassword(auth, data.authHandle, password);
}

export async function loginWithGoogle(): Promise<{ user: User; needsOnboarding: boolean }> {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  const profileSnap = await getDoc(doc(db, 'users', result.user.uid));
  return {
    user: result.user,
    needsOnboarding: !profileSnap.exists(),
  };
}

export async function completeGoogleOnboarding(
  user: User,
  username: string,
  displayName: string
): Promise<UserProfile> {
  const usernameErr = validateUsernameInput(username);
  if (usernameErr) throw new Error(usernameErr);
  const available = await isUsernameAvailable(username);
  if (!available) {
    throw new Error('That username is already taken.');
  }
  return createInitialUserRecords({
    user,
    username,
    displayName: displayName || user.displayName || username,
    authHandle: '',
    email: user.email || '',
    photoURL: user.photoURL || '',
  });
}

export async function updatePresence(uid: string, online: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      online,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-fatal during signout/unload
    console.warn('Presence update skipped:', err);
  }
}

export async function logoutUser(uid?: string): Promise<void> {
  if (uid) {
    await updatePresence(uid, false);
  }
  await signOut(auth);
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function searchUsers(queryStr: string, currentUid: string): Promise<UserProfile[]> {
  const raw = queryStr.trim();
  if (!raw) return [];

  const resultsMap = new Map<string, UserProfile>();
  const normalized = raw.replace(/^@/, '');

  // 1. Check exact Public User ID (e.g. KV-7A2B9C)
  const upper = normalized.toUpperCase();
  if (VALIDATION.PUBLIC_ID_REGEX.test(upper)) {
    try {
      const idSnap = await getDoc(doc(db, 'publicIds', upper));
      if (idSnap.exists()) {
        const targetUid = idSnap.data().uid as string;
        const userSnap = await getDoc(doc(db, 'users', targetUid));
        if (userSnap.exists()) {
          const u = userSnap.data() as UserProfile;
          if (u.uid !== currentUid && u.discoverable) {
            resultsMap.set(u.uid, u);
          }
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `publicIds/${upper}`);
    }
  }

  // 2. Check exact username
  const lower = normalized.toLowerCase();
  if (VALIDATION.USERNAME_REGEX.test(lower)) {
    try {
      const uLock = await getDoc(doc(db, 'usernames', lower));
      if (uLock.exists()) {
        const targetUid = uLock.data().uid as string;
        const userSnap = await getDoc(doc(db, 'users', targetUid));
        if (userSnap.exists()) {
          const u = userSnap.data() as UserProfile;
          if (u.uid !== currentUid && u.discoverable) {
            resultsMap.set(u.uid, u);
          }
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `usernames/${lower}`);
    }
  }

  // 3. Prefix / displayName search on discoverable users (single-field query, no composite index needed)
  if (lower.length >= 1) {
    try {
      const q = query(
        collection(db, 'users'),
        where('discoverable', '==', true),
        limit(50)
      );
      const snap = await getDocs(q);
      snap.forEach((d) => {
        const u = d.data() as UserProfile;
        if (
          u.uid !== currentUid &&
          (u.usernameLower.includes(lower) ||
            u.displayName.toLowerCase().includes(lower) ||
            u.publicId.toLowerCase() === lower)
        ) {
          resultsMap.set(u.uid, u);
        }
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'users');
    }
  }

  return Array.from(resultsMap.values());
}

export async function updateUserProfileDetails(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'bio'
      | 'photoURL'
      | 'bannerURL'
      | 'discoverable'
      | 'showOnlineStatus'
      | 'showLastSeen'
      | 'readReceipts'
    >
  >
): Promise<void> {
  const sanitized: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.displayName !== undefined) {
    const clean = updates.displayName.trim().slice(0, VALIDATION.MAX_DISPLAY_NAME);
    if (!clean) throw new Error('Display name cannot be empty.');
    sanitized.displayName = clean;
  }
  if (updates.bio !== undefined) {
    sanitized.bio = updates.bio.trim().slice(0, VALIDATION.MAX_BIO);
  }
  if (updates.photoURL !== undefined) {
    sanitized.photoURL = updates.photoURL.slice(0, VALIDATION.MAX_URL_LENGTH);
  }
  if (updates.bannerURL !== undefined) {
    sanitized.bannerURL = updates.bannerURL.slice(0, VALIDATION.MAX_URL_LENGTH);
  }
  if (updates.discoverable !== undefined) sanitized.discoverable = updates.discoverable;
  if (updates.showOnlineStatus !== undefined) sanitized.showOnlineStatus = updates.showOnlineStatus;
  if (updates.showLastSeen !== undefined) sanitized.showLastSeen = updates.showLastSeen;
  if (updates.readReceipts !== undefined) sanitized.readReceipts = updates.readReceipts;

  try {
    await updateDoc(doc(db, 'users', uid), sanitized);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function changeUsername(
  uid: string,
  oldUsername: string,
  newUsername: string,
  authHandle: string
): Promise<void> {
  const err = validateUsernameInput(newUsername);
  if (err) throw new Error(err);

  const cleanNew = newUsername.trim();
  const newLower = cleanNew.toLowerCase();
  const oldLower = oldUsername.trim().toLowerCase();
  if (newLower === oldLower) return;

  const available = await isUsernameAvailable(newLower);
  if (!available) {
    throw new Error('That username is already taken.');
  }

  const batch = writeBatch(db);
  batch.delete(doc(db, 'usernames', oldLower));
  batch.set(doc(db, 'usernames', newLower), {
    uid,
    username: cleanNew,
    authHandle: authHandle.slice(0, 160),
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', uid), {
    username: cleanNew,
    usernameLower: newLower,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserSettings(uid: string, settings: UserSettings): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
      settings,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/private/account`);
  }
}

export async function updateBlockedUsers(uid: string, blockedUids: string[]): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
      blockedUids: blockedUids.slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/private/account`);
  }
}

export async function deleteAccountData(
  profile: UserProfile,
  _privateAccount: UserPrivateAccount | null
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'usernames', profile.usernameLower));
  batch.delete(doc(db, 'publicIds', profile.publicId));
  batch.delete(doc(db, 'users', profile.uid, 'private', 'account'));
  batch.delete(doc(db, 'users', profile.uid));
  try {
    await batch.commit();
    if (auth.currentUser) {
      await deleteUser(auth.currentUser);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${profile.uid}`);
  }
}
