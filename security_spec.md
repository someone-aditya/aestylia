# AESTYLIA Security Specification (Phase 0 — Firestore Rules TDD)

## 1. Data Invariants
1. **Strict Owner Isolation (PII Boundary)**: `users/{userId}` and all subcollections (`wishlist`, `bag`, `addresses`, `orders`) contain customer PII (`email`, `phone`, `address_line_1`, personal shopping activity). No authenticated user may ever read, list, create, update, or delete another user's documents.
2. **Email Verification Gate**: Standard writes and PII reads require `request.auth.token.email_verified == true`. Unverified email/password signups must verify via Firebase Auth email action before accessing cloud profile, address book, bag sync, or wishlist sync.
3. **No Client Order Status Forgery**: `users/{userId}/orders/{orderId}` permits verified owner `create` strictly with `status == 'pending'`, `payment_method in ['whatsapp_inquiry', 'email_inquiry', 'razorpay_pending']`, exact total arithmetic (`total == subtotal - discount_amount`), and `created_at == request.time`. `update` and `delete` remain strictly forbidden (`if false`) so clients can never promote orders to `confirmed`/`delivered` or erase order history.
4. **No Self-Assigned Privileges**: `users/{userId}.role` is strictly constrained to `'customer'` on create and immutable on update.
5. **Relational Parent Integrity**: Every subcollection document (`wishlist`, `bag`, `addresses`) requires `get(/databases/$(database)/documents/users/$(userId)).data.uid == userId` (Master Gate), and matches `incoming().user_id == userId` / `request.auth.uid`.
6. **Strict Schema & Bounds**: Every string validates `.size()` bounds; IDs validate `^[a-zA-Z0-9_\-]+$`; `hasAll` + `hasOnly` prevents shadow/ghost fields on create; `affectedKeys().hasOnly(...)` restricts update actions; `created_at` and `uid`/`user_id` are immutable; timestamps must equal `request.time`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Cross-User Profile Read (`get /users/victimUid` as `attackerUid`)** -> `PERMISSION_DENIED`
2. **Profile Collection Enumeration (`list /users` as signed-in user)** -> `PERMISSION_DENIED`
3. **Unverified User PII Write (`create /users/uid` with `email_verified: false`)** -> `PERMISSION_DENIED`
4. **Privilege Escalation (`create /users/uid` with `role: "admin"`)** -> `PERMISSION_DENIED`
5. **Ghost Field Injection (`create /users/uid` adding `isVerified: true` or `credit: 9999`)** -> `PERMISSION_DENIED`
6. **UID Spoofing (`create /users/victimUid` with `uid: "attackerUid"`)** -> `PERMISSION_DENIED`
7. **Timestamp Forgery (`create /users/uid` with client `created_at` != `request.time`)** -> `PERMISSION_DENIED`
8. **Immutable Field Mutation (`update /users/uid` altering `created_at` or `role`)** -> `PERMISSION_DENIED`
9. **ID Poisoning (`create /users/uid/addresses/<2KB junk>` or invalid chars `../hack`)** -> `PERMISSION_DENIED`
10. **Catalog/Quantity Manipulation (`create /users/uid/bag/core_M` with `quantity: 999` or `product_id: "free_item"`)** -> `PERMISSION_DENIED`
11. **Wishlist Cross-User Query (`list /users/victimUid/wishlist` where `resource.data.user_id != auth.uid`)** -> `PERMISSION_DENIED`
12. **Client Order Forgery (`create /users/uid/orders/ord_1` with `status: "delivered"`)** -> `PERMISSION_DENIED`
13. **Review Self-Publishing / Badge Spoofing (`create /product_reviews/rev_1` with `status: "published"` or `verified_purchase: true`)** -> `PERMISSION_DENIED`
14. **Pending Review Scraping (`list /product_reviews` without `status == 'published'` or `user_id == auth.uid`)** -> `PERMISSION_DENIED`

