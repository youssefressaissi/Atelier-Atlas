# Security Specification — Atelier Atlas

## 1. Data Invariants

1. Every `studios/{studioId}` document contains public profile fields only (zero email/phone PII) and has `ownerId == request.auth.uid` on creation and immutable thereafter.
2. Private PII (`email`) lives strictly inside `users/{userId}/private/account` and is readable/writable only by `request.auth.uid == userId`.
3. Every `projects/{projectId}` document belongs to an existing `studios/{studioId}` owned by the same `request.auth.uid`, validates lat/lng ranges (`[-90, 90]`, `[-180, 180]`), bounds string lengths and array sizes (`materials.size() <= 8`, `galleryUrls.size() <= 6`), and enforces server timestamps (`request.time`).
4. Public discovery (`list`/`get` on `projects`) only exposes `published == true` documents to non-owners; owners can read/list their own drafts.
5. `bookmarks/{bookmarkId}` is strictly owner-scoped for `get`, `list`, `create`, and `delete`, and requires the target `projectId` to exist.
6. Self-assigned roles or elevated privilege fields (`isAdmin`, `verified`, shadow fields) are rejected on both create and update via `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## 2. Adversarial Test Payloads ("Dirty Dozen")

1. **Identity Spoofing (Project Create)**: Authenticated user A creates `/projects/p1` with `ownerId: "userB"`. Expected: `PERMISSION_DENIED`.
2. **Orphan Studio Reference**: User creates `/projects/p1` with `studioId: "nonexistent-studio"`. Expected: `PERMISSION_DENIED`.
3. **Cross-Studio Hijack**: User A creates `/projects/p1` pointing to User B's `studioId`. Expected: `PERMISSION_DENIED`.
4. **Shadow Field Injection**: User creates `/studios/s1` with extra key `"isVerified": true`. Expected: `PERMISSION_DENIED`.
5. **Role Escalation**: User writes `/users/u1/private/account` with `"role": "admin"`. Expected: `PERMISSION_DENIED`.
6. **PII Leak Read**: User B attempts `get` on `/users/userA/private/account`. Expected: `PERMISSION_DENIED`.
7. **Unverified Email Write**: Token with `email_verified: false` creates `/projects/p1`. Expected: `PERMISSION_DENIED`.
8. **Coordinate Poisoning**: Project created with `lat: 999` or `lng: -400`. Expected: `PERMISSION_DENIED`.
9. **Array Exhaustion**: Project created with 25 items in `materials` array. Expected: `PERMISSION_DENIED`.
10. **ID Poisoning**: Document ID longer than 128 chars or containing special chars (`../bad`). Expected: `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Project created with client-spoofed `createdAt` instead of `request.time`. Expected: `PERMISSION_DENIED`.
12. **Draft Scraping**: Unauthenticated visitor lists `/projects` where `published == false`. Expected: `PERMISSION_DENIED`.
