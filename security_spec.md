# Security Specification — Delivery Partner Earnings Tracker

## 1. Data Invariants
1. **Strict Ownership Isolation**: A partner (`request.auth.uid`) can only read, create, update, or delete their own `/users/{userId}`, `/users/{userId}/settings/payRate`, and `/users/{userId}/tasks/{taskDocId}` documents.
2. **Parent Existence (Master Gate)**: No task or pay-rate settings document can be created unless the parent `/users/{userId}` document exists.
3. **Verified Identity**: All read/write access requires `request.auth != null` and `request.auth.token.email_verified == true`.
4. **Earnings Integrity**: A task with `status` `'pending'` or `'cancelled'` MUST have `earnings == 0`. A `'completed'` task MUST have `earnings >= 0` and `earnings <= 60000`.
5. **Terminal State Locking**: Once a `DeliveryTask` reaches `'completed'` or `'cancelled'`, it cannot be mutated via `update` (only deleted or viewed). Only `'pending'` tasks can transition to `'completed'` or `'cancelled'` or have their distance/notes adjusted.
6. **Temporal & Identity Immutability**: `ownerId` and `createdAt` cannot change after creation, and `createdAt`/`updatedAt` must equal `request.time`.
7. **Strict Schema & Bounds**: All IDs match `^[a-zA-Z0-9_-]+$`, `taskId` is 2–32 chars, `distance` is `(0, 500]`, `notes` is `<= 120` chars, and unknown shadow keys are rejected.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Create a task without `request.auth` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Create a task with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-User Read/List**: User B attempts to `list` `/users/userA/tasks` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: User A writes `/users/userA/tasks/t1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: Create a task with extra field `isAdminBonus: true` -> `PERMISSION_DENIED`.
6. **Non-Zero Earnings on Cancelled Task**: Create a task with `status: "cancelled"` and `earnings: 25.00` -> `PERMISSION_DENIED`.
7. **Non-Zero Earnings on Pending Task**: Create a task with `status: "pending"` and `earnings: 12.50` -> `PERMISSION_DENIED`.
8. **Negative or Extreme Distance**: Create a task with `distance: -5` or `distance: 99999` -> `PERMISSION_DENIED`.
9. **Path ID Poisoning**: Write to `/users/userA/tasks/${'x'.repeat(200)}` or invalid chars `$bad!` -> `PERMISSION_DENIED`.
10. **Terminal State Tampering**: Update an already `'completed'` task to change `distance` or `earnings` -> `PERMISSION_DENIED`.
11. **Client-Forged Timestamp**: Create a task with `createdAt` set to a past client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
12. **Immutable Field Overwrite**: Update a `'pending'` task attempting to alter `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
