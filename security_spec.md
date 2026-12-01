# Security Specification — BANA Designing Studio

## Collections & Ownership Matrix

| Collection Path | Sensitivity | Who Can Read / List | Who Can Create | Who Can Update | Who Can Delete | Immutable Fields |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `products/{productId}` | Public catalog (non-PII) | Anyone (`true`) | Admin only | Admin only | Admin only | `id` |
| `settings/{settingId}` | Public store metadata (non-PII) | Anyone (`true`) | Admin only | Admin only | Admin only | — |
| `orders/{orderId}` | Private PII (`phone`, `email`, `address`, `pincode`) | Admin OR Owner (`resource.data.userId == request.auth.uid`) | Signed-in owner (`incoming().userId == request.auth.uid`) OR Admin | Admin (full validated record) | Admin only | `id`, `userId`, `createdAt` |
| `bookings/{bookingId}` | Private PII (`phone`, `address`, `city`) | Admin OR Owner (`resource.data.userId == request.auth.uid`) | Signed-in owner (`incoming().userId == request.auth.uid`) OR Admin | Admin (full validated record) | Admin only | `id`, `userId`, `createdAt` |
| `users/{userId}` | Account root (Split Pattern) | Owner (`isOwner(userId)`) OR Admin | Owner (`isOwner(userId)`) with `role == 'customer'` | Owner (cannot escalate `role`) OR Admin | Admin only | `role` (non-admin) |
| `users/{userId}/private/{docId}` | Private customer address/contact PII | Owner (`isOwner(userId)`) OR Admin | Owner (`isOwner(userId)`) with `userId == request.auth.uid` | Owner (`isOwner(userId)`) preserving `userId` | Owner (`isOwner(userId)`) OR Admin | `userId` |
| `admins/{userId}` | Admin directory | Admin only | Admin only | Admin only | Admin only | — |
| `test/{docId}` | Connection health check (`connection` doc only) | `true` for health probe | `false` | `false` | `false` | — |

## Admin Identity & Privilege Rules
- **Bootstrapped Master Admin**: `request.auth.token.email == 'sudhirbana806@gmail.com' && request.auth.token.email_verified == true`.
- **Dynamic Admin Table**: `exists(/databases/$(database)/documents/admins/$(request.auth.uid))`.
- **Anti-Spoofing**: `email_verified == true` is strictly required on email checks. Never grant admin via `request.auth.token.email` alone without `email_verified == true`.

## PII & Anti-Pattern Safeguards
1. No blanket `isSignedIn()` reads or lists on `orders`, `bookings`, `users`, or `users/{userId}/private`.
2. Strict schema validation on every write (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` + complete record validation on update).
3. Bounded string and array sizes (`<= 250000` for compressed product `imageUrl`, bounded names/addresses/items arrays).
4. Path-segment wildcard checks (`isValidId`) applied strictly to single-document operations (`get`, `create`, `update`, `delete`), never blocking `list` queries on `orders` or `bookings` where owner/admin filters apply.
