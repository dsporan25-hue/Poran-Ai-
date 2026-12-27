# PORAN AI — Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}/...` belongs exclusively to `{userId}` (`request.auth.uid == userId`).
2. Write access requires an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
3. No user can read, list, create, update, or delete another user's settings, contacts, blacklist entries, or history records (PII isolation).
4. `ownerId` and `createdAt` are immutable after document creation.
5. `createdAt` on create and `updatedAt` on create/update MUST equal `request.time` (no forged client timestamps).
6. Document IDs MUST match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
7. Every string field is strictly bounded by `.size()` matching `firebase-blueprint.json`.
8. Shadow / unknown fields are forbidden on `create` via `hasAll` + `hasOnly` and on `update` via action-based `diff(existing()).affectedKeys().hasOnly(...)`.
9. Every `allow list` explicitly evaluates `resource.data.ownerId == request.auth.uid` so queries cannot bypass tenant isolation.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/u1/blacklist/b1`.
2. Unverified email user (`email_verified: false`) writing `/users/u1/settings/control`.
3. Cross-user read: User `u2` reading `/users/u1/contacts/c1`.
4. Identity spoofing on create: User `u1` creating `/users/u1/blacklist/b1` with `ownerId: "u2"`.
5. Shadow field injection on create: Adding `"isAdmin": true` to `/users/u1/settings/control`.
6. Ghost field on update: Updating `/users/u1/blacklist/b1` with `"verified": true`.
7. Immutable field tamper: Changing `ownerId` or `createdAt` during an update of `/users/u1/contacts/c1`.
8. Client-forged timestamp: Creating `/users/u1/history/h1` with a hardcoded past timestamp instead of `request.time`.
9. ID poisoning: Creating `/users/u1/blacklist/invalid$$id` or a 200-character document ID.
10. Value poisoning (type/size): Setting `reason` to a 2000-char string or `reportCount` to `999999` or `"5"`.
11. Unbounded/invalid enum: Setting `category: "hacker"` or `riskLevel: "CRITICAL"` or `language: "fr"`.
12. Cross-tenant list scrape: User `u2` listing `/users/u1/history` without matching `ownerId`.
