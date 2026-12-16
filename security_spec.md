# HM Marketplace Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Identity & Privilege Isolation**: A customer creating `users/{uid}` cannot set `role` to `"admin"` or `"seller"` or `status` to `"suspended"`. Only verified admins (`hetmaniya165@gmail.com` or `admins/{uid}`) may mutate roles or account suspension states.
2. **PII Split Isolation**: Email, phone, and notification preferences reside exclusively in `users/{uid}/private/info`; seller GSTIN, PAN, and bank details reside exclusively in `sellers/{sellerId}/private/kyc`. Non-owners and non-admins receive `PERMISSION_DENIED`.
3. **Seller & Product Approval Gate**: A seller registration in `sellers/{sellerId}` must start with `status: "pending"` and `availableBalance: 0`. Only an approved seller may submit products, and seller-created products must enter with `approvalStatus: "pending"` unless created by an admin.
4. **Order Ownership & Status Integrity**: Customers can only create orders for their own `uid` with initial status `"Order Placed"` or `"Payment Confirmed"` (when server-verified) and cannot set `paymentStatus: "refunded"` or alter `totalAmount` post-creation.
5. **Temporal & ID Integrity**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and all `createdAt` / `updatedAt` timestamps on write must equal `request.time`.
6. **Strict Key Allowlists**: Every `create` uses `hasAll` + `hasOnly`, and every `update` uses `affectedKeys().hasOnly(...)` with full entity validation to block shadow/ghost fields.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Role Escalation**: `POST /users/{uid}` with `{ role: "admin", ... }` -> **DENIED**.
2. **Unverified Email Spoof**: Write attempt with `email: "hetmaniya165@gmail.com"` and `email_verified: false` -> **DENIED**.
3. **PII Scrape**: Non-owner `GET /users/{otherUid}/private/info` -> **DENIED**.
4. **Seller KYC Leak**: Customer `GET /sellers/{sellerId}/private/kyc` -> **DENIED**.
5. **Self-Approved Seller**: `POST /sellers/{id}` with `{ status: "approved", availableBalance: 99999 }` -> **DENIED**.
6. **Shadow Field Injection**: `PATCH /products/{id}` adding `{ isVerified: true }` -> **DENIED**.
7. **ID Poisoning**: `PUT /addresses/<1500-char string>` -> **DENIED**.
8. **Cross-Tenant Order Read**: Customer A querying `orders` without `uid == auth.uid` -> **DENIED**.
9. **Seller Balance Tampering**: Seller updating `availableBalance` directly on `sellers/{id}` -> **DENIED**.
10. **Terminal Order Mutation**: Customer cancelling an order whose status is `"Delivered"` -> **DENIED**.
11. **Backdated Timestamp Injection**: Creating a review with `createdAt: "2020-01-01T00:00:00Z"` instead of server `request.time` -> **DENIED**.
12. **Oversized Payload DoS**: Creating a product with `description` > 2500 chars or `images` > 10 items -> **DENIED**.
