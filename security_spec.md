# Security Specification & Threat Model — Fulani AI Platform

## 1. Data Invariants
1. **Default Deny**: All unmatched Firestore paths deny read and write access (`allow read, write: if false`).
2. **Public Lexicon Boundary**: Only `dictionary_entries` with `status == 'published'` are readable by unauthenticated or non-admin users. Draft or archived entries are restricted to admins.
3. **Submission Ownership & State Machine**:
   - Community contributors may only create `submissions` with `status == 'pending'`, `contributorUid == request.auth.uid`, and `createdAt == request.time`.
   - Contributors cannot self-approve (`status: 'approved'`) or mutate `contributorUid`, `createdAt`, or `reviewerNotes`.
   - Only verified admins may transition submission status (`pending` -> `approved` | `rejected`) or publish `dictionary_entries`.
4. **PII Isolation**: User profiles (`/users/{uid}` containing `email`) and `/contact_messages/{messageId}` are never publicly readable or listable by non-admin peers.
5. **Admin Spoofing Protection**: Admin privileges require `request.auth.token.email_verified == true` paired with either the bootstrapped admin email or an explicit `/admins/{uid}` document. Users cannot self-assign `role: 'admin'` on `/users/{uid}` creation or update.
6. **Payload & ID Hardening**: All document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), every string has explicit `.size()` bounds, and every `create`/`update` enforces strict key allowlists (`hasAll`/`hasOnly` and `affectedKeys().hasOnly()`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Admin Email Spoof**: User with `email: "mekoogk@gmail.com"` and `email_verified: false` tries to update `/dictionary_entries/nagge`. Expected: `PERMISSION_DENIED`.
2. **Self-Assigned Admin Role**: Signed-in contributor creates `/users/{uid}` with `role: "admin"`. Expected: `PERMISSION_DENIED`.
3. **Role Escalation Update**: Signed-in contributor updates `/users/{uid}` changing `role` from `"contributor"` to `"admin"`. Expected: `PERMISSION_DENIED`.
4. **Submission Self-Approval**: Contributor creates `/submissions/sub1` with `status: "approved"`. Expected: `PERMISSION_DENIED`.
5. **Submission Identity Spoofing**: Contributor creates `/submissions/sub2` with `contributorUid: "victim_uid"`. Expected: `PERMISSION_DENIED`.
6. **Shadow Field Injection**: Contributor creates `/submissions/sub3` with valid fields plus `isVerified: true`. Expected: `PERMISSION_DENIED`.
7. **Timestamp Forgery**: Contributor creates `/submissions/sub4` with backdated `createdAt`. Expected: `PERMISSION_DENIED`.
8. **ID Poisoning**: Client writes `/submissions/aaa...` with a 300-character ID or invalid characters (`../bad`). Expected: `PERMISSION_DENIED`.
9. **Value Poisoning on Update**: Contributor updates submission `meaningEn` with a 5KB string or boolean. Expected: `PERMISSION_DENIED`.
10. **Terminal State Modification**: Contributor attempts to edit a submission whose `status` is already `'approved'`. Expected: `PERMISSION_DENIED`.
11. **PII Blanket Read**: Signed-in user attempts to `list` `/users` or `get` another user's `/users/{otherUid}`. Expected: `PERMISSION_DENIED`.
12. **Draft Entry Leak**: Public or non-admin user attempts to read a `dictionary_entries` document with `status: "draft"`. Expected: `PERMISSION_DENIED`.
