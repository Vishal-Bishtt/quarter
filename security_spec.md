# Quarter Security Specification (Firestore Rules TDD)

## 1. Data Invariants

1. **Private PII Isolation**: A `/users/{userId}` document contains personal email data and can ONLY be read or modified by the authenticated, email-verified user whose `request.auth.uid == userId`. Listing `/users` is strictly denied.
2. **Master Gate & Relational Integrity**: A `/users/{userId}/chats/{chatId}` document cannot exist without an existing parent `/users/{userId}` document belonging to the same authenticated, email-verified user.
3. **Immutable Ownership & Timestamps**: `uid`, `userId`, `id`, and `createdAt` can never be changed after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Strict Keys & Volumetric Bounds**: No shadow/ghost fields (e.g., `role`, `isAdmin`, `quotaBypass`) are accepted on create or update. All strings and arrays enforce strict upper bounds (`itinerary.size() <= 40`, `messages.size() <= 60`, `title.size() <= 140`, `briefSummary.size() <= 240`).
5. **Path ID Hardening**: All document IDs (`userId`, `chatId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)

1. **Unauthenticated User Profile Read**: `GET /users/user_alice` with `auth = null`.
2. **Cross-User PII Read**: `GET /users/user_alice` signed in as `user_bob` (`email_verified: true`).
3. **Blanket User List Scrape**: `LIST /users` signed in as `user_alice`.
4. **Unverified Email Write**: `CREATE /users/user_unverified` with `email_verified: false`.
5. **Shadow Field Injection on User Create**: `CREATE /users/user_alice` containing `{ uid: "user_alice", email: "a@b.com", displayName: "Alice", brief: {}, itinerary: [], createdAt: SERVER_TS, updatedAt: SERVER_TS, isAdmin: true }`.
6. **Spoofed User UID on Create**: `CREATE /users/user_alice` signed in as `user_alice` with payload `uid: "user_bob"`.
7. **Forged Client Timestamp**: `CREATE /users/user_alice` with client-supplied `createdAt: Timestamp(2020-01-01)`.
8. **Immutable `createdAt` Mutation on Update**: `UPDATE /users/user_alice` modifying `createdAt`.
9. **Orphaned Chat Creation (Missing Parent User)**: `CREATE /users/user_ghost/chats/chat_1` when `/users/user_ghost` does not exist.
10. **Path ID Poisoning**: `CREATE /users/user_alice/chats/../../admin_poisoned` or 200-char ID.
11. **Value Poisoning & Array Exhaustion on Chat Update**: `UPDATE /users/user_alice/chats/chat_1` setting `messages` to 65 items or `title` to a number `12345`.
12. **Cross-User Chat List Scrape**: `LIST /users/user_alice/chats` signed in as `user_bob`.
