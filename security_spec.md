# StockPilot Security Specification

## 1. Data Invariants
1. **Identity & RBAC**: Only the verified bootstrap administrator email (`rambmrns2007@gmail.com` with `email_verified == true`) or users explicitly promoted to `role == 'admin'` in `/users/{uid}` may hold admin privileges.
2. **No Self-Privilege Escalation**: Newly created user profiles must set `role: 'staff'`, `canRecordTransactions: false`, `isActive: true` unless created by an admin or the verified bootstrap admin.
3. **PII Isolation**: `/users/{uid}` documents may only be read by the owner or an admin (`get`), and listed only by admins.
4. **SKU Uniqueness**: Product creation and SKU renames coordinate with `/productCodes/{codeSlug}` inside a Firestore transaction.
5. **Non-Negative Stock**: `products.currentStock >= 0` is enforced in Firestore security rules on every create and update.
6. **Immutable Audit Ledger**: `/stockMovements` entries cannot be updated by anyone, and may only be deleted by admins when purging sample data.
7. **Admin-Only Standardization Decisions**: Only admins may approve or reject `standardizationSuggestions` or mutate `businessSettings`.
8. **Strict Timestamps**: All `createdAt` and `updatedAt` fields must equal `request.time` on creation/update.
9. **Bounded Arrays & Strings**: Every string field enforces `.size()` limits matching `firebase-blueprint.json`, and embedded `items` arrays in `purchases`/`sales` are bounded to `1 <= size <= 50`.
10. **Strict Key Allowlists**: Every `create` verifies `hasAll` and `hasOnly`; every `update` uses `affectedKeys().hasOnly(...)`.

## 2. Adversarial Scenarios ("Dirty Dozen") Blocked by Rules
1. Unauthenticated read of `/products` -> `PERMISSION_DENIED`.
2. Unauthenticated write to `/purchases` -> `PERMISSION_DENIED`.
3. Spoofed admin email with `email_verified == false` attempting admin write -> `PERMISSION_DENIED`.
4. Staff user creating own profile with `role: 'admin'` -> `PERMISSION_DENIED`.
5. Staff user updating own `canRecordTransactions: true` -> `PERMISSION_DENIED`.
6. Staff user attempting to read another user's `/users/{otherUid}` profile -> `PERMISSION_DENIED`.
7. Setting `products.currentStock = -5` via direct client SDK update -> `PERMISSION_DENIED`.
8. Adding a shadow field `isVerified: true` to `/products` -> `PERMISSION_DENIED`.
9. Client-forged timestamp (`createdAt: new Date('2020-01-01')`) -> `PERMISSION_DENIED`.
10. Non-admin approving a `standardizationSuggestions` document -> `PERMISSION_DENIED`.
11. Attempting to update an immutable `/stockMovements` document -> `PERMISSION_DENIED`.
12. Overlong document ID (>128 chars or special characters) -> `PERMISSION_DENIED`.
