# CAMPUSVERSE AI — Security Specification

## 1. Data Invariants
1. **PII Isolation**: Student email addresses exist exclusively in `/userProfiles/{userId}` and are readable only by the profile owner or a verified admin. `/leaderboard/{userId}` contains zero PII.
2. **Owner-Scoped Records**: All `/quizAttempts`, `/topicMastery`, `/codingSubmissions`, and `/activityEvents` documents must have `userId == request.auth.uid` on both creation and reads/lists.
3. **No Self-Assigned Admin Role**: On `/userProfiles/{userId}` creation, `role` must be `'student'` unless the caller is already verified as an admin (`request.auth.token.email == 'awazid317@gmail.com' && request.auth.token.email_verified == true` or exists in `/admins/{uid}`). Users cannot mutate their own `role`.
4. **Verified Campus Knowledge Base**: Only verified admins may create, update, or delete `/campusDocs/{docId}`. Signed-in students may only read/list verified documents (`verified == true`).
5. **Bounded Payloads & Strict IDs**: All document IDs match `^[a-zA-Z0-9_\\-]+$` (max 128 chars). Every string field and array enforces explicit size caps.
6. **Temporal Integrity**: `createdAt` equals `request.time` on creation and is immutable; `updatedAt` equals `request.time` on update.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return `PERMISSION_DENIED`)
1. Non-owner reads `/userProfiles/victim_uid` (PII blanket leak).
2. Student creates `/userProfiles/{ownUid}` with `role: "admin"` (privilege escalation).
3. Student updates own `/userProfiles/{ownUid}` modifying `role` to `"admin"`.
4. Student writes shadow field `isVerified: true` to `/userProfiles/{ownUid}`.
5. Student spoofs admin email with `email_verified: false` to create `/campusDocs/fake1`.
6. Student creates `/quizAttempts/q1` with `userId: "someone_else"` (identity spoofing).
7. Student queries `/quizAttempts` without `where('userId', '==', uid)` (unbounded list scrape).
8. Attacker injects 2KB invalid characters into document ID `/quizAttempts/bad!id...` (ID poisoning).
9. Student creates `/leaderboard/other_uid` or includes `email` field in leaderboard document.
10. Student sets `createdAt` in the past/future on `/activityEvents/a1`.
11. Student creates `/codingSubmissions/c1` with 50,000-character `code` payload (DoW attack).
12. Student modifies `/quizAttempts/q1` after creation (immutable attempt history).
