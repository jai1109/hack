/**
 * Phase 0: Security Rules Verification Suite ("Dirty Dozen" Payloads)
 * Intended for @firebase/rules-unit-testing against the Firestore emulator.
 */

export const DIRTY_DOZEN_CASES = [
  {
    name: '1. Unauthenticated write to tasks',
    auth: null,
    path: '/users/partnerA/tasks/task_1',
    op: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified email write',
    auth: { uid: 'partnerA', email_verified: false },
    path: '/users/partnerA/tasks/task_1',
    op: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-user list query',
    auth: { uid: 'partnerB', email_verified: true },
    path: '/users/partnerA/tasks',
    op: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Identity spoofing on create',
    auth: { uid: 'partnerA', email_verified: true },
    path: '/users/partnerA/tasks/task_spoof',
    op: 'create',
    payload: { ownerId: 'partnerB', taskId: 'DEL-1', distance: 5, status: 'completed', earnings: 10 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Shadow field injection (isAdminBonus)',
    auth: { uid: 'partnerA', email_verified: true },
    path: '/users/partnerA/tasks/task_shadow',
    op: 'create',
    payload: { ownerId: 'partnerA', taskId: 'DEL-2', distance: 5, status: 'completed', earnings: 10, isAdminBonus: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Non-zero earnings on cancelled task',
    auth: { uid: 'partnerA', email_verified: true },
    path: '/users/partnerA/tasks/task_cancel_earn',
    op: 'create',
    payload: { ownerId: 'partnerA', taskId: 'DEL-3', distance: 4, status: 'cancelled', earnings: 9.5 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Non-zero earnings on pending task',
    auth: { uid: 'partnerA', email_verified: true },
    path: '/users/partnerA/tasks/task_pend_earn',
    op: 'create',
    payload: { ownerId: 'partnerA', taskId: 'DEL-4', distance: 4, status: 'pending', earnings: 9.5 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Negative or extreme distance',
    auth: { uid: 'partnerA', email_verified: true },
    path: '/users/partnerA/tasks/task_neg_dist',
    op: 'create',
    payload: { ownerId: 'partnerA', taskId: 'DEL-5', distance: -3, status: 'completed', earnings: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Path ID poisoning',
    auth: { uid: 'partnerA', email_verified: true },
    path: `/users/partnerA/tasks/${'a'.repeat(150)}`,
    op: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Terminal state tampering on completed task',
    auth: { uid: 'partnerA', email_verified: true },
    path: '/users/partnerA/tasks/completed_task',
    op: 'update',
    payload: { distance: 99, earnings: 200 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Client-forged timestamp',
    auth: { uid: 'partnerA', email_verified: true },
    path: '/users/partnerA/tasks/task_forged_time',
    op: 'create',
    payload: { ownerId: 'partnerA', taskId: 'DEL-6', distance: 5, status: 'completed', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Immutable field overwrite on pending task',
    auth: { uid: 'partnerA', email_verified: true },
    path: '/users/partnerA/tasks/pending_task',
    op: 'update',
    payload: { ownerId: 'partnerB', status: 'completed', earnings: 12 },
    expected: 'PERMISSION_DENIED',
  },
] as const;
