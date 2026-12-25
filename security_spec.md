# Security Specification — RoktoSeba Blood Bank (`রক্তসেবা`)

## 1. Data Invariants
1. **Strict PII Isolation**: No public collection (`inventory`, `donors`, `requests`, `broadcasts`) stores `email`, `phone`, or private street addresses. Private phone numbers live exclusively in `donorContacts/{donorId}` and `requestContacts/{requestId}`, readable only by the document owner or a verified admin.
2. **Role Integrity (RBAC)**: Only verified admins (`request.auth.token.email_verified == true` and either bootstrapped email `mahirayon912@gmail.com` or an existing `/admins/{uid}` document) can modify `inventory`, `admins`, `donations`, or approve/fulfill requests. Users can never self-assign `role: 'admin'`.
3. **Identity & Ownership**: `users/{uid}`, `donors/{uid}`, and `donorContacts/{uid}` require document ID == `request.auth.uid`. `requests`, `requestContacts`, `smsAlerts`, and `broadcasts` require owner UID == `request.auth.uid`.
4. **Validation & Temporal Integrity**: Every `create` and `update` calls an `isValid[Entity]()` blueprint checking required keys, allowed keys (`hasOnly`), string sizes, regexes, numeric ranges, and `request.time` server timestamps.
5. **Terminal State Locking**: Once a `BloodRequest` reaches `'fulfilled'` or `'cancelled'`, non-admin users cannot alter it.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Privilege Escalation on Profile Create**: `{ "uid": "u1", "role": "admin", ... }` to `/users/u1`.
2. **Role Tampering on Profile Update**: `{ "role": "admin" }` diff to `/users/u1`.
3. **Shadow Ghost Field Injection**: `{ ..., "isVerified": true }` to `/donors/u1`.
4. **Unverified Admin Email Spoof**: Token with `email: "mahirayon912@gmail.com"`, `email_verified: false` writing `/inventory/O_pos`.
5. **Inventory Tampering by Regular User**: Non-admin updating `/inventory/A_pos` with `bagsAvailable: 999`.
6. **Negative Bags Request**: `BloodRequest` with `bagsNeeded: 0` or `bagsNeeded: 50`.
7. **Invalid Bangladesh Phone Number**: `DonorContact` with `phone: "12345"`.
8. **Cross-Owner Contact Read/Write**: User `u2` reading `/donorContacts/u1` or `/requestContacts/req1` owned by `u1`.
9. **Request Ownership Spoofing**: User `u2` creating `/requests/r2` with `requesterId: "u1"`.
10. **Client Timestamp Forgery**: Creating `/requests/r3` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
11. **ID Poisoning Attack**: Writing document at `/requests/<200-char-junk-id>`.
12. **Terminal State Bypass**: Owner updating `/requests/r1` after status is `'fulfilled'` to `'pending'`.
