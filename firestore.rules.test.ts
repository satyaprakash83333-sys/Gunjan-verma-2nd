/**
 * Security Rules Specification Verification Suite (Payload-First TDD Reference)
 * Maps the 12 adversarial "Dirty Dozen" payloads against Firestore rule assertions.
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actorUid: string | null;
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
  enforcedByPillar: string;
}

export const DIRTY_DOZEN_PAYLOADS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Shadow Field Injection on UserProfile',
    collection: 'users/attacker_uid',
    operation: 'create',
    actorUid: 'attacker_uid',
    payload: { uid: 'attacker_uid', username: 'attacker', isAdmin: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 2: hasOnly key allowlist',
  },
  {
    id: 'DD-02',
    name: 'Message Sender Identity Spoofing',
    collection: 'conversations/dm_a_b/messages/msg1',
    operation: 'create',
    actorUid: 'attacker_uid',
    payload: { id: 'msg1', senderId: 'victim_uid', text: 'spoofed' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 2: Identity Integrity (senderId == request.auth.uid)',
  },
  {
    id: 'DD-03',
    name: 'Oversized Document ID Poisoning',
    collection: `conversations/${'a'.repeat(140)}`,
    operation: 'create',
    actorUid: 'attacker_uid',
    payload: { id: 'a'.repeat(140), type: 'group' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 3: isValidId(convId) <= 128',
  },
  {
    id: 'DD-04',
    name: 'PII Scrape on Private Account',
    collection: 'users/victim_uid/private/account',
    operation: 'get',
    actorUid: 'attacker_uid',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 6: PII Isolation (isOwner)',
  },
  {
    id: 'DD-05',
    name: 'Username Reservation Hijack',
    collection: 'usernames/alice',
    operation: 'create',
    actorUid: 'attacker_uid',
    payload: { uid: 'attacker_uid', username: 'alice', authHandle: '' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 2 & !exists lock check',
  },
  {
    id: 'DD-06',
    name: 'Backdated Client Timestamp Injection',
    collection: 'conversations/dm_a_b/messages/msg2',
    operation: 'create',
    actorUid: 'attacker_uid',
    payload: { id: 'msg2', senderId: 'attacker_uid', createdAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Temporal Integrity (createdAt == request.time)',
  },
  {
    id: 'DD-07',
    name: 'Non-Admin Group Privilege Escalation',
    collection: 'conversations/grp_123',
    operation: 'update',
    actorUid: 'member_uid',
    payload: { adminUids: ['owner_uid', 'member_uid'] },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 4: Tiered Identity Logic (adminUids check)',
  },
  {
    id: 'DD-08',
    name: 'Non-Member Message History Snooping',
    collection: 'conversations/dm_a_b/messages',
    operation: 'list',
    actorUid: 'outsider_uid',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 1: Master Gate parent membership check',
  },
  {
    id: 'DD-09',
    name: 'Terminal Call State Mutation',
    collection: 'calls/call_ended_1',
    operation: 'update',
    actorUid: 'caller_uid',
    payload: { status: 'active' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Terminal State Locking',
  },
  {
    id: 'DD-10',
    name: 'Deleted Message Resurrection',
    collection: 'conversations/dm_a_b/messages/msg_del',
    operation: 'update',
    actorUid: 'attacker_uid',
    payload: { deleted: false, text: 'restored' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 4: existing().deleted == false guard',
  },
  {
    id: 'DD-11',
    name: 'Unbounded Member List Exhaustion',
    collection: 'conversations/grp_spam',
    operation: 'create',
    actorUid: 'attacker_uid',
    payload: { memberUids: Array.from({ length: 60 }, (_, i) => `u_${i}`) },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 5: Total Array Guarding (size <= 50)',
  },
  {
    id: 'DD-12',
    name: 'Private Non-Discoverable User List Scrape',
    collection: 'users',
    operation: 'list',
    actorUid: 'attacker_uid',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 8: Secure List Queries (resource.data.discoverable == true)',
  },
];
