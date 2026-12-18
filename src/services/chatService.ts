import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Conversation,
  DEFAULT_ASSETS,
  Message,
  MessageType,
  UserProfile,
  VALIDATION,
} from '../types';

export function getFriendRequestId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function getDmConversationId(uidA: string, uidB: string): string {
  const [a, b] = [uidA, uidB].sort();
  return `dm_${a}_${b}`;
}

export async function sendFriendRequest(fromUid: string, toUid: string): Promise<void> {
  if (fromUid === toUid) throw new Error('You cannot add yourself.');
  const reqId = getFriendRequestId(fromUid, toUid);
  const ref = doc(db, 'friendRequests', reqId);

  try {
    const existing = await getDoc(ref);
    const now = serverTimestamp();
    if (!existing.exists()) {
      await setDoc(ref, {
        fromUid,
        toUid,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
    } else {
      const data = existing.data();
      if (data.status === 'accepted') return;
      if (data.status === 'pending') {
        // If the other person already sent a request to us, auto-accept!
        if (data.toUid === fromUid) {
          await updateDoc(ref, { status: 'accepted', updatedAt: now });
        }
        return;
      }
      if (data.status === 'declined') {
        await updateDoc(ref, {
          fromUid,
          toUid,
          status: 'pending',
          updatedAt: now,
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `friendRequests/${reqId}`);
  }
}

export async function respondFriendRequest(
  reqId: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendRequests', reqId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `friendRequests/${reqId}`);
  }
}

export async function removeFriendOrRequest(reqId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friendRequests', reqId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friendRequests/${reqId}`);
  }
}

export async function getOrCreateDmConversation(
  currentUser: UserProfile,
  otherUser: UserProfile
): Promise<Conversation> {
  const convId = getDmConversationId(currentUser.uid, otherUser.uid);
  const convRef = doc(db, 'conversations', convId);

  try {
    const snap = await getDoc(convRef);
    if (snap.exists()) {
      return snap.data() as Conversation;
    }

    const now = serverTimestamp();
    const batch = writeBatch(db);
    const convData = {
      id: convId,
      type: 'dm' as const,
      name: '',
      description: '',
      photoURL: '',
      bannerURL: '',
      createdBy: currentUser.uid,
      memberUids: [currentUser.uid, otherUser.uid],
      adminUids: [currentUser.uid],
      lastMessageText: '',
      lastMessageType: 'none' as const,
      lastMessageSenderId: '',
      lastMessageSenderName: '',
      lastMessageAt: now,
      createdAt: now,
      updatedAt: now,
    };

    batch.set(convRef, convData);
    for (const uid of [currentUser.uid, otherUser.uid]) {
      batch.set(doc(db, 'conversations', convId, 'members', uid), {
        uid,
        role: uid === currentUser.uid ? 'admin' : 'member',
        muted: false,
        joinedAt: now,
        clearedAt: Timestamp.fromMillis(0),
        lastReadAt: now,
        typingAt: Timestamp.fromMillis(0),
      });
    }

    await batch.commit();
    const created = await getDoc(convRef);
    return created.data() as Conversation;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
  }
}

export async function createGroupConversation(params: {
  creator: UserProfile;
  name: string;
  description: string;
  memberUids: string[];
  photoURL?: string;
  bannerURL?: string;
}): Promise<Conversation> {
  const cleanName = params.name.trim().slice(0, VALIDATION.MAX_GROUP_NAME);
  if (!cleanName) throw new Error('Group name is required.');

  const uniqueMembers = Array.from(
    new Set([params.creator.uid, ...params.memberUids])
  ).slice(0, VALIDATION.MAX_MEMBERS);

  const convId = `grp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const convRef = doc(db, 'conversations', convId);
  const now = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(convRef, {
    id: convId,
    type: 'group',
    name: cleanName,
    description: params.description.trim().slice(0, VALIDATION.MAX_GROUP_DESC),
    photoURL: (params.photoURL || '').slice(0, VALIDATION.MAX_URL_LENGTH),
    bannerURL: (params.bannerURL || DEFAULT_ASSETS.PROFILE_BANNER).slice(0, VALIDATION.MAX_URL_LENGTH),
    createdBy: params.creator.uid,
    memberUids: uniqueMembers,
    adminUids: [params.creator.uid],
    lastMessageText: `${params.creator.displayName} created "${cleanName}"`,
    lastMessageType: 'system',
    lastMessageSenderId: params.creator.uid,
    lastMessageSenderName: params.creator.displayName.slice(0, 50),
    lastMessageAt: now,
    createdAt: now,
    updatedAt: now,
  });

  for (const uid of uniqueMembers) {
    batch.set(doc(db, 'conversations', convId, 'members', uid), {
      uid,
      role: uid === params.creator.uid ? 'admin' : 'member',
      muted: false,
      joinedAt: now,
      clearedAt: Timestamp.fromMillis(0),
      lastReadAt: now,
      typingAt: Timestamp.fromMillis(0),
    });
  }

  try {
    await batch.commit();
    const sysMsgId = `msg_${Date.now().toString(36)}_init`;
    await setDoc(doc(db, 'conversations', convId, 'messages', sysMsgId), {
      id: sysMsgId,
      senderId: params.creator.uid,
      senderName: params.creator.displayName.slice(0, 50),
      senderPhoto: params.creator.photoURL.slice(0, VALIDATION.MAX_URL_LENGTH),
      type: 'system',
      text: `${params.creator.displayName} created the group "${cleanName}"`,
      mediaURL: '',
      mediaName: '',
      mediaMime: '',
      mediaSize: 0,
      audioDuration: 0,
      replyToId: '',
      replyToSenderName: '',
      replyToText: '',
      forwardedFrom: '',
      edited: false,
      deleted: false,
      deliveredTo: [params.creator.uid],
      seenBy: [params.creator.uid],
      reactions: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(convRef);
    return snap.data() as Conversation;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
  }
}

export async function updateGroupDetails(
  convId: string,
  updates: Partial<Pick<Conversation, 'name' | 'description' | 'photoURL' | 'bannerURL'>>
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.name !== undefined) {
    const clean = updates.name.trim().slice(0, VALIDATION.MAX_GROUP_NAME);
    if (!clean) throw new Error('Group name cannot be empty.');
    payload.name = clean;
  }
  if (updates.description !== undefined) {
    payload.description = updates.description.trim().slice(0, VALIDATION.MAX_GROUP_DESC);
  }
  if (updates.photoURL !== undefined) {
    payload.photoURL = updates.photoURL.slice(0, VALIDATION.MAX_URL_LENGTH);
  }
  if (updates.bannerURL !== undefined) {
    payload.bannerURL = updates.bannerURL.slice(0, VALIDATION.MAX_URL_LENGTH);
  }

  try {
    await updateDoc(doc(db, 'conversations', convId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}`);
  }
}

export async function addGroupMember(
  conv: Conversation,
  targetUser: UserProfile,
  actor: UserProfile
): Promise<void> {
  if (conv.memberUids.includes(targetUser.uid)) return;
  if (conv.memberUids.length >= VALIDATION.MAX_MEMBERS) {
    throw new Error(`Groups support up to ${VALIDATION.MAX_MEMBERS} members.`);
  }
  const nextMembers = [...conv.memberUids, targetUser.uid];
  const now = serverTimestamp();
  const batch = writeBatch(db);
  batch.update(doc(db, 'conversations', conv.id), {
    memberUids: nextMembers,
    updatedAt: now,
  });
  batch.set(doc(db, 'conversations', conv.id, 'members', targetUser.uid), {
    uid: targetUser.uid,
    role: 'member',
    muted: false,
    joinedAt: now,
    clearedAt: Timestamp.fromMillis(0),
    lastReadAt: now,
    typingAt: Timestamp.fromMillis(0),
  });
  const sysId = `msg_${Date.now().toString(36)}_add`;
  batch.set(doc(db, 'conversations', conv.id, 'messages', sysId), {
    id: sysId,
    senderId: actor.uid,
    senderName: actor.displayName.slice(0, 50),
    senderPhoto: actor.photoURL.slice(0, VALIDATION.MAX_URL_LENGTH),
    type: 'system',
    text: `${actor.displayName} added @${targetUser.username}`,
    mediaURL: '',
    mediaName: '',
    mediaMime: '',
    mediaSize: 0,
    audioDuration: 0,
    replyToId: '',
    replyToSenderName: '',
    replyToText: '',
    forwardedFrom: '',
    edited: false,
    deleted: false,
    deliveredTo: [actor.uid],
    seenBy: [actor.uid],
    reactions: {},
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${conv.id}`);
  }
}

export async function removeGroupMember(
  conv: Conversation,
  targetUid: string,
  targetUsername: string,
  actor: UserProfile
): Promise<void> {
  const nextMembers = conv.memberUids.filter((u) => u !== targetUid);
  let nextAdmins = conv.adminUids.filter((u) => u !== targetUid);
  if (nextAdmins.length === 0 && nextMembers.length > 0) {
    nextAdmins = [nextMembers[0]];
  }
  const now = serverTimestamp();
  const batch = writeBatch(db);
  batch.update(doc(db, 'conversations', conv.id), {
    memberUids: nextMembers,
    adminUids: nextAdmins,
    updatedAt: now,
  });
  batch.delete(doc(db, 'conversations', conv.id, 'members', targetUid));

  const sysId = `msg_${Date.now().toString(36)}_rem`;
  batch.set(doc(db, 'conversations', conv.id, 'messages', sysId), {
    id: sysId,
    senderId: actor.uid,
    senderName: actor.displayName.slice(0, 50),
    senderPhoto: actor.photoURL.slice(0, VALIDATION.MAX_URL_LENGTH),
    type: 'system',
    text: `${actor.displayName} removed @${targetUsername}`,
    mediaURL: '',
    mediaName: '',
    mediaMime: '',
    mediaSize: 0,
    audioDuration: 0,
    replyToId: '',
    replyToSenderName: '',
    replyToText: '',
    forwardedFrom: '',
    edited: false,
    deleted: false,
    deliveredTo: [actor.uid],
    seenBy: [actor.uid],
    reactions: {},
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${conv.id}`);
  }
}

export async function toggleGroupAdminRole(
  conv: Conversation,
  targetUid: string,
  makeAdmin: boolean
): Promise<void> {
  let nextAdmins = makeAdmin
    ? Array.from(new Set([...conv.adminUids, targetUid])).slice(0, VALIDATION.MAX_ADMINS)
    : conv.adminUids.filter((u) => u !== targetUid);
  if (nextAdmins.length === 0) {
    throw new Error('A group must have at least one admin.');
  }
  const batch = writeBatch(db);
  batch.update(doc(db, 'conversations', conv.id), {
    adminUids: nextAdmins,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'conversations', conv.id, 'members', targetUid), {
    role: makeAdmin ? 'admin' : 'member',
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conv.id}`);
  }
}

export async function leaveGroup(conv: Conversation, user: UserProfile): Promise<void> {
  const nextMembers = conv.memberUids.filter((u) => u !== user.uid);
  if (nextMembers.length === 0) {
    await deleteConversation(conv.id);
    return;
  }
  let nextAdmins = conv.adminUids.filter((u) => u !== user.uid);
  if (nextAdmins.length === 0) {
    nextAdmins = [nextMembers[0]];
  }
  const batch = writeBatch(db);
  batch.update(doc(db, 'conversations', conv.id), {
    memberUids: nextMembers,
    adminUids: nextAdmins,
    updatedAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'conversations', conv.id, 'members', user.uid));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conv.id}`);
  }
}

export async function deleteConversation(convId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'conversations', convId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `conversations/${convId}`);
  }
}

export async function clearConversationForMe(convId: string, uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'members', uid), {
      clearedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/members/${uid}`);
  }
}

export async function sendMessage(
  convId: string,
  sender: UserProfile,
  payload: {
    type: MessageType;
    text: string;
    mediaURL?: string;
    mediaName?: string;
    mediaMime?: string;
    mediaSize?: number;
    audioDuration?: number;
    replyTo?: Message | null;
    forwardedFrom?: string;
  }
): Promise<void> {
  const msgId = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const cleanText = payload.text.trim().slice(0, VALIDATION.MAX_MESSAGE_TEXT);
  if (payload.type === 'text' && !cleanText) return;

  const previewText =
    cleanText ||
    (payload.type === 'image'
      ? 'Photo'
      : payload.type === 'video'
        ? 'Video'
        : payload.type === 'audio'
          ? 'Voice message'
          : payload.mediaName || 'Attachment');

  const now = serverTimestamp();
  const batch = writeBatch(db);

  batch.set(doc(db, 'conversations', convId, 'messages', msgId), {
    id: msgId,
    senderId: sender.uid,
    senderName: sender.displayName.slice(0, 50) || sender.username,
    senderPhoto: sender.photoURL.slice(0, VALIDATION.MAX_URL_LENGTH),
    type: payload.type,
    text: cleanText,
    mediaURL: (payload.mediaURL || '').slice(0, VALIDATION.MAX_MEDIA_URL_LENGTH),
    mediaName: (payload.mediaName || '').slice(0, 200),
    mediaMime: (payload.mediaMime || '').slice(0, 120),
    mediaSize: Math.max(0, Math.min(104857600, payload.mediaSize || 0)),
    audioDuration: Math.max(0, Math.min(3600, payload.audioDuration || 0)),
    replyToId: payload.replyTo?.id || '',
    replyToSenderName: payload.replyTo?.senderName?.slice(0, 50) || '',
    replyToText:
      (payload.replyTo?.text || (payload.replyTo ? `[${payload.replyTo.type}]` : '')).slice(0, 300),
    forwardedFrom: (payload.forwardedFrom || '').slice(0, 80),
    edited: false,
    deleted: false,
    deliveredTo: [sender.uid],
    seenBy: [sender.uid],
    reactions: {},
    createdAt: now,
    updatedAt: now,
  });

  batch.update(doc(db, 'conversations', convId), {
    lastMessageText: previewText.slice(0, 300),
    lastMessageType: payload.type,
    lastMessageSenderId: sender.uid,
    lastMessageSenderName: (sender.displayName || sender.username).slice(0, 50),
    lastMessageAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}/messages/${msgId}`);
  }
}

export async function editMessage(convId: string, msgId: string, newText: string): Promise<void> {
  const clean = newText.trim().slice(0, VALIDATION.MAX_MESSAGE_TEXT);
  if (!clean) return;
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', msgId), {
      text: clean,
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${msgId}`);
  }
}

export async function softDeleteMessage(convId: string, msgId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', msgId), {
      text: 'This message was deleted',
      mediaURL: '',
      mediaName: '',
      deleted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${msgId}`);
  }
}

export async function toggleMessageReaction(
  convId: string,
  msg: Message,
  emoji: string,
  uid: string
): Promise<void> {
  const current = { ...(msg.reactions || {}) };
  const list = Array.isArray(current[emoji]) ? [...current[emoji]] : [];
  if (list.includes(uid)) {
    const filtered = list.filter((u) => u !== uid);
    if (filtered.length === 0) {
      delete current[emoji];
    } else {
      current[emoji] = filtered;
    }
  } else {
    current[emoji] = [...list, uid].slice(0, 50);
  }

  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', msg.id), {
      reactions: current,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${msg.id}`);
  }
}

export async function markMessagesDeliveredAndSeen(
  convId: string,
  uid: string,
  messages: Message[],
  markSeen: boolean
): Promise<void> {
  const pending = messages.filter((m) => {
    if (m.senderId === uid) return false;
    const needsDelivered = !m.deliveredTo?.includes(uid);
    const needsSeen = markSeen && !m.seenBy?.includes(uid);
    return needsDelivered || needsSeen;
  });

  if (pending.length === 0) return;

  const batch = writeBatch(db);
  for (const m of pending.slice(-25)) {
    const updates: Record<string, unknown> = {
      deliveredTo: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    };
    if (markSeen) {
      updates.seenBy = arrayUnion(uid);
    }
    batch.update(doc(db, 'conversations', convId, 'messages', m.id), updates);
  }
  if (markSeen) {
    batch.update(doc(db, 'conversations', convId, 'members', uid), {
      lastReadAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    console.warn('Receipt sync warning:', err);
  }
}

export async function updateTypingTimestamp(convId: string, uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'members', uid), {
      typingAt: serverTimestamp(),
    });
  } catch {
    // Silent non-blocking typing update
  }
}
