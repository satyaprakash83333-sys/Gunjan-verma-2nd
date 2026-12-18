# Security Specification — GUNJAN Real-Time Messaging & Calling

## 1. Data Invariants
1. **Identity Integrity**: No user may create or mutate a profile, message, friend request, or call session claiming another user's `uid` as `senderId`, `fromUid`, `callerId`, or `createdBy`.
2. **PII Isolation**: Private user data (`email`, `blockedUids`, `settings`) lives strictly in `/users/{uid}/private/account` and is readable/writable exclusively by `request.auth.uid == uid`.
3. **Username & Public ID Uniqueness**: `/usernames/{usernameLower}` and `/publicIds/{publicId}` cannot be overwritten by another user (`!exists(...)` on create) and cannot be listed (`allow list: if false`).
4. **Master Gate Membership**: Subcollections under `/conversations/{convId}` (`members`, `messages`) verify parent membership via `get()`/`getAfter()` on `/conversations/{convId}`.
5. **Terminal Call State Locking**: Once a call reaches `ended`, `rejected`, or `missed`, no further updates are permitted.
6. **Temporal Integrity**: `createdAt`, `updatedAt`, `joinedAt`, `lastMessageAt`, and `lastSeen` are strictly bound to `request.time`.
7. **Discoverability Enforcement**: `allow list` on `/users` enforces `resource.data.discoverable == true`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Shadow Field Injection on User Profile**: `{ ..., "isAdmin": true }` -> Rejected by `hasOnly(...)`.
2. **Identity Spoofing on Message**: `{ "senderId": "victim_uid", ... }` -> Rejected by `incoming().senderId == request.auth.uid`.
3. **Oversized ID Poisoning**: Document ID > 128 chars or containing `/` / `$` -> Rejected by `isValidId()`.
4. **PII Scrape on Private Account**: Non-owner `get` on `/users/victim/private/account` -> Rejected by `isOwner(uid)`.
5. **Username Hijack**: Creating `/usernames/alice` when it already exists -> Rejected by `!exists(...)`.
6. **Fake Server Timestamp**: Creating message with backdated `createdAt` -> Rejected by `incoming().createdAt == request.time`.
7. **Group Escalation**: Non-admin member updating `adminUids` on `/conversations/{convId}` -> Rejected by `request.auth.uid in existing().adminUids`.
8. **Non-Member Message Read**: `list` on `/conversations/{convId}/messages` by non-member -> Rejected by `isConversationMember(convId)`.
9. **Terminal Call Tampering**: Updating a call whose status is already `ended` -> Rejected by `!(existing().status in ['ended', 'rejected', 'missed'])`.
10. **Deleted Message Resurrection**: Author setting `deleted: false` on a deleted message -> Rejected by `existing().deleted == false`.
11. **Unbounded Array Exhaustion**: Sending `memberUids` with > 50 entries -> Rejected by `memberUids.size() <= 50`.
12. **Hidden User Scraping**: Querying `/users` for a user with `discoverable: false` -> Rejected by `resource.data.discoverable == true`.
