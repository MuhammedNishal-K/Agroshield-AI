# AgroShield AI — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Zero Self-Assigned Privileged Roles**: A user registering at `/users/{uid}` may only set `role` to `'farmer'`, `'researcher'`, or `'doctor_pending'` (with `verificationStatus` strictly `'none'` or `'pending'`). Only a verified Administrator can promote a user to `'doctor'` (`verificationStatus: 'verified'`) or `'admin'`.
2. **PII Isolation**: User profiles (`/users/{userId}`), patient clinical records (`/patients/{patientId}`), and risk assessments (`/assessments/{assessmentId}`) are never publicly readable or blanket-readable by arbitrary authenticated users. Read/list access is strictly scoped to `ownerId == request.auth.uid`, verified healthcare professionals (`isVerifiedDoctor()`), or administrators (`isAdmin()`).
3. **Immutable Audit Trail**: `/auditLogs/{logId}` documents are append-only (`allow update, delete: if false`) and readable only by administrators.
4. **Temporal & Identity Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time` on creation/update; `ownerId`, `uid`, and `createdAt` are immutable after creation.
5. **Terminal State Protection**: Assessments with `status == 'archived'` cannot be modified by non-admin users.
6. **Path & Volumetric Guards**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (max 128 chars). Every string and array field has strict size limits to prevent resource exhaustion.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Class | Target Collection | Malicious Payload Summary | Expected Result |
|---|--------------|-------------------|---------------------------|-----------------|
| 1 | Self-Admin Escalation | `/users/attacker` | `{ uid: "attacker", role: "admin", verificationStatus: "verified", ... }` | `PERMISSION_DENIED` |
| 2 | Self-Doctor Verification | `/users/attacker` | `{ uid: "attacker", role: "doctor", verificationStatus: "verified", ... }` | `PERMISSION_DENIED` |
| 3 | Shadow Field Injection | `/users/u1` | Update with `{ displayName: "Ok", isSuperAdmin: true }` | `PERMISSION_DENIED` |
| 4 | PII Cross-User Read | `/users/victim` | `get()` by authenticated non-admin `attacker` | `PERMISSION_DENIED` |
| 5 | Patient Identity Spoofing | `/patients/p1` | Create with `{ ownerId: "victimUid", name: "Fake", ... }` | `PERMISSION_DENIED` |
| 6 | Unverified Email Write | `/patients/p2` | Create by user with `email_verified: false` | `PERMISSION_DENIED` |
| 7 | Blanket Patient Scraping | `/patients` | Unfiltered `list()` by regular `farmer` user | `PERMISSION_DENIED` |
| 8 | Client Timestamp Spoofing | `/assessments/a1` | Create with backdated `createdAt: Timestamp(2020-01-01)` | `PERMISSION_DENIED` |
| 9 | Archived Assessment Tampering | `/assessments/a_arch` | Non-admin update on `status == "archived"` doc | `PERMISSION_DENIED` |
| 10 | Array Bomb / Resource Poisoning | `/assessments/a2` | `symptoms` array with 45 elements (> max 25) | `PERMISSION_DENIED` |
| 11 | Audit Log Tampering | `/auditLogs/log1` | `update()` or `delete()` even by creator or admin | `PERMISSION_DENIED` |
| 12 | Document ID Poisoning | `/patients/<200-char-junk>` | Create with invalid characters / >128 char doc ID | `PERMISSION_DENIED` |
