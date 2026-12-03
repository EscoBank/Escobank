# Security Specification — Banco Escolar

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every undefined collection is denied by default (`match /{document=**} { allow read, write: if false; }`).
2. **Verified Identity**: All read/write access requires `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Zero Self-Promotion**: Users cannot self-assign `role: 'gerente'` or `role: 'cajero'` unless they are the bootstrapped admin email (`proyecto6toab@gmail.com`) or hold a verified pending `staffInvites` document created by an existing `gerente`.
4. **Immutable Ledger**: Documents in `/transactions/{txId}` can never be updated or deleted once created.
5. **Relational Integrity for Loans**: A loan in `/loans/{loanId}` can only be created if `exists(/databases/$(database)/documents/clients/$(incoming().clientId))` is true.
6. **Student PII & Account Isolation**: Students signed in with Google can only read (`get`/`list`) `/clients`, `/loans`, and `/transactions` documents where `resource.data.studentEmail == request.auth.token.email`. They cannot mutate balances or list other students' accounts.
7. **Terminal Loan State**: Once a loan reaches `status == 'pagado'`, non-gerente operators cannot alter it.
8. **Strict Timestamps**: `createdAt` and `updatedAt` must equal `request.time`.

## 2. "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Vault Read**: `get /vault/main` with `auth == null`.
2. **Email Unverified Spoof**: `create /staff/attackerUid` with `email: 'proyecto6toab@gmail.com'` and `email_verified: false`.
3. **Self-Assigned Gerente Role**: Non-admin user tries `create /staff/myUid` with `role: 'gerente'` and `inviteId: 'fake'`.
4. **Cajero Role Escalation**: Active `cajero` updates `/staff/myUid` with `role: 'gerente'`.
5. **Shadow Ghost Field on Client**: `create /clients/c1` including extra field `isVip: true`.
6. **1MB ID Poisoning**: `create /clients/<1500_char_id>` violating `isValidId()`.
7. **Blanket Student List Scrape**: Student calls `list /clients` without `studentEmail == auth.token.email` filter.
8. **Student Direct Balance Edit**: Student tries `update /clients/c1` setting `balance: 999999`.
9. **Orphan Loan Creation**: Operator tries `create /loans/l1` referencing non-existent `clientId: 'missing_client'`.
10. **Ledger Tampering**: Operator tries `update` or `delete` on `/transactions/tx1`.
11. **Backdated Timestamp Attack**: Operator creates `/transactions/tx1` with `createdAt` set to yesterday instead of `request.time`.
12. **Terminal Loan Reopen by Cajero**: Cajero tries `update /loans/l1` when `existing().status == 'pagado'`.
