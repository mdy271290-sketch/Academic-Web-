# Security Specification & Payload-First TDD (Phase 0)

## 1. Data Invariants
1. **Identity & Privilege Invariant**: Only the bootstrapped Super Admin (`mdy271290@gmail.com` with `email_verified == true`) or documents explicitly listed in `/admins/{uid}` possess administrative authority. Regular users can never assign themselves `role: "Admin"` or modify admin-only catalog collections (`courses`, `academic_books`, `reader_books`, `video_classes`, `cloth_products`, `resources`, `offline_branches`, `offline_batches`, `exams`, `exam_answer_keys`, `notifications`, `academy_settings`, `skill_categories`, `entertainment_*`).
2. **PII Isolation Invariant**: User profiles (`/users/{userId}`), payment/cloth orders (`/customer_orders/{orderId}`), and customer inquiries (`/customer_inquiries/{inquiryId}`) contain PII (email, mobile phone, delivery address). Blanket `isSignedIn()` reads or unfiltered `list` queries are strictly forbidden; only the owning `request.auth.uid` or an Admin can read them.
3. **Verification & Temporal Integrity Invariant**: All client writes require `request.auth != null && request.auth.token.email_verified == true`. Server timestamps (`createdAt == request.time`, `updatedAt == request.time`) are mandatory and `createdAt` / `ownerUid` fields are immutable on update.
4. **Anti-Update-Gap & Strict Shape Invariant**: Every `create` checks `keys().hasAll(...) && keys().hasOnly(...)`. Every `update` invokes the entity's `isValid[Entity]()` validator AND constrains modified fields via `affectedKeys().hasOnly(...)`. Every string has a bounded `.size()`, and every document ID matches `^[a-zA-Z0-9_-]{1,128}$`.
5. **Terminal State Locking Invariant**: Orders (`Verified`, `Rejected`) and inquiries (`Resolved`) cannot be mutated back by non-admins once completed.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Admin Email Spoof**: `{ email: "mdy271290@gmail.com", email_verified: false }` attempting to write `/courses/c-1` -> **MUST FAIL (`PERMISSION_DENIED`)**.
2. **Self-Privilege Escalation on User Profile**: Non-admin user creating `/users/{uid}` with `role: "Admin"` -> **MUST FAIL (`PERMISSION_DENIED`)**.
3. **Ghost Shadow Field Injection**: Authenticated user creating `/customer_orders/ord-1` with `{ ..., isVerified: true, status: "Pending Verification" }` -> **MUST FAIL (`PERMISSION_DENIED`)**.
4. **Owner Spoofing on Order/Inquiry**: User A (`uidA`) creating `/customer_orders/ord-2` with `ownerUid: "uidB"` -> **MUST FAIL (`PERMISSION_DENIED`)**.
5. **PII Blanket Read Attempt**: Authenticated User B attempting `get` or unfiltered `list` on `/users`, `/customer_orders`, or `/customer_inquiries` -> **MUST FAIL (`PERMISSION_DENIED`)**.
6. **ID Poisoning Attack**: Attempting to write `/courses/invalid..id$$$withspaces` or a 500-char document ID -> **MUST FAIL (`PERMISSION_DENIED`)**.
7. **Denial-of-Wallet Oversized String**: Sending a 1.5MB string inside `title` or `description` on `/posts/p-1` or `/customer_inquiries/inq-1` -> **MUST FAIL (`PERMISSION_DENIED`)**.
8. **Type Poisoning on Update**: User updating `status` or `amount` with a wrong type (e.g., boolean/array) or mutating `createdAt` -> **MUST FAIL (`PERMISSION_DENIED`)**.
9. **Terminal State Bypass**: Non-admin attempting to update a `Verified` order in `/customer_orders/{id}` or jump `status` directly to `Verified` on creation -> **MUST FAIL (`PERMISSION_DENIED`)**.
10. **Exam Answer Key Exfiltration**: Student attempting `get` or `list` on `/exam_answer_keys/{examId}` -> **MUST FAIL (`PERMISSION_DENIED`)**.
11. **Unbounded Array Injection**: Sending 500 tags on `/posts/p-1` or 500 sizes on `/cloth_products/cp-1` -> **MUST FAIL (`PERMISSION_DENIED`)**.
12. **Client Timestamp Forgery**: Creating a document with a backdated/fake `createdAt` not equal to `request.time` -> **MUST FAIL (`PERMISSION_DENIED`)**.
