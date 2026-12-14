/**
 * Firestore Security Rules Specification Tests ("Dirty Dozen" Payloads)
 * Intended for verification against the Firebase Rules Emulator.
 * Every adversarial case below asserts PERMISSION_DENIED under firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated user profile read',
    operation: 'get',
    path: '/users/user_alice',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user PII read',
    operation: 'get',
    path: '/users/user_alice',
    auth: { uid: 'user_bob', email: 'bob@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Blanket users collection list scrape',
    operation: 'list',
    path: '/users',
    auth: { uid: 'user_alice', email: 'alice@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified email user write',
    operation: 'create',
    path: '/users/user_unverified',
    auth: { uid: 'user_unverified', email: 'u@example.com', email_verified: false },
    payload: {
      uid: 'user_unverified',
      email: 'u@example.com',
      displayName: 'Unverified',
      brief: {},
      itinerary: [],
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow field (isAdmin) injection on user create',
    operation: 'create',
    path: '/users/user_alice',
    auth: { uid: 'user_alice', email: 'alice@example.com', email_verified: true },
    payload: {
      uid: 'user_alice',
      email: 'alice@example.com',
      displayName: 'Alice',
      brief: {},
      itinerary: [],
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Identity spoofing via mismatched uid field',
    operation: 'create',
    path: '/users/user_alice',
    auth: { uid: 'user_alice', email: 'alice@example.com', email_verified: true },
    payload: {
      uid: 'user_bob',
      email: 'alice@example.com',
      displayName: 'Alice',
      brief: {},
      itinerary: [],
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Forged client timestamp on create',
    operation: 'create',
    path: '/users/user_alice',
    auth: { uid: 'user_alice', email: 'alice@example.com', email_verified: true },
    payload: {
      uid: 'user_alice',
      email: 'alice@example.com',
      displayName: 'Alice',
      brief: {},
      itinerary: [],
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable createdAt mutation on user update',
    operation: 'update',
    path: '/users/user_alice',
    auth: { uid: 'user_alice', email: 'alice@example.com', email_verified: true },
    payload: {
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Orphaned chat creation without parent user document',
    operation: 'create',
    path: '/users/user_ghost/chats/chat_1',
    auth: { uid: 'user_ghost', email: 'ghost@example.com', email_verified: true },
    payload: {
      id: 'chat_1',
      userId: 'user_ghost',
      title: 'Weekend coffee',
      briefSummary: 'Indiranagar',
      messages: [],
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Path ID poisoning with oversized chatId',
    operation: 'create',
    path: `/users/user_alice/chats/${'a'.repeat(160)}`,
    auth: { uid: 'user_alice', email: 'alice@example.com', email_verified: true },
    payload: {
      id: 'a'.repeat(160),
      userId: 'user_alice',
      title: 'Oversized ID',
      briefSummary: '',
      messages: [],
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value poisoning and unbounded messages array on chat update',
    operation: 'update',
    path: '/users/user_alice/chats/chat_1',
    auth: { uid: 'user_alice', email: 'alice@example.com', email_verified: true },
    payload: {
      title: 12345,
      messages: Array.from({ length: 65 }, (_, i) => ({ id: `m_${i}` })),
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-user chat list scrape',
    operation: 'list',
    path: '/users/user_alice/chats',
    auth: { uid: 'user_bob', email: 'bob@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
