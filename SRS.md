# ChronoLux — Software Requirements Specification
Version 1.0 | Companion to PRD.md | Implementation contract

## 1. Architecture and stack
React + TypeScript + Vite, React Router, Tailwind CSS, Redux Toolkit/RTK Query; Node.js LTS + Express + TypeScript, MongoDB replica set + Mongoose; REST JSON /api/v1. Cloudinary for product media, transactional email adapter, COD and optional hosted payment adapter. Use npm workspaces and lockfile; choose compatible stable versions and document them. Frontend never connects directly to database. Production deploy frontend to Vercel, API to Render and DB to Atlas or equivalent. Local development via Docker Compose replica set; transactions require replica set.

## 2. Repository structure
```
chronolux/
  PRD.md
  SRS.md
  AGENTS.md
  package.json
  apps/web/src/{app,components,features,pages,services,styles}
  apps/api/src/{config,models,routes,controllers,services,middleware,jobs,utils}
  packages/shared/src/{schemas,types}
  tests/e2e/
  docker-compose.yml
  .env.example
  README.md
```
Keep controllers thin, business rules in services, shared validation schemas in packages/shared. Use Zod for request validation. Never expose internal database documents directly.

## 3. Routes and UI
Public: /, /shop, /collections/:slug, /products/:slug, /cart, /checkout, /order-confirmation, /track, /login, /register, /forgot-password, /reset-password, /about, /contact, /faq, /policies/:slug. Customer: /account, /account/orders, /account/orders/:id, /account/addresses, /wishlist, /compare. Admin: /admin, /admin/products, /admin/categories, /admin/brands, /admin/inventory, /admin/orders, /admin/customers, /admin/coupons, /admin/reviews, /admin/reports, /admin/settings, /admin/audit. Include 404, unauthorized and error boundary. Protect admin routes on server as well as UI. Catalog filters encoded in URL; debounce search; responsive image srcsets and lazy loading below fold.

## 4. Data model
All entities use ObjectId, createdAt/updatedAt where applicable. Money is integer minor units (PKR paisa); currency ISO 4217; timestamps UTC. Use explicit schema validation and indexes.
| Collection | Fields and constraints |
|---|---|
| users | email normalized unique, passwordHash, name, phone, role CUSTOMER/STAFF/ADMIN, permissions, status, emailVerifiedAt |
| sessions | userId, refreshTokenHash, expiresAt TTL, revokedAt, tokenFamily |
| addresses | userId indexed, recipient, phone, line1/line2, city, region, postalCode, country, isDefault |
| brands/categories | name, slug unique, description, active, optional parentId for categories |
| products | title, slug unique, brandId, categoryIds, description, specs (movement, case size/material, dial, strap, water resistance, gender), warranty, images with alt text, status DRAFT/ACTIVE/ARCHIVED, SEO fields |
| variants | productId indexed, sku unique, attributes, price, compareAtPrice optional, currency, onHand, reserved, lowStockThreshold, active; nonnegative integers; reserved <= onHand |
| carts | userId or hashed guest token, items variantId/quantity, expiresAt TTL for guest; one active cart per owner |
| orders | orderNumber unique, userId optional, guestContact, address snapshot, item snapshots (SKU/title/variant/quantity/unit price), subtotal, discount, shipping, tax, total, currency, fulfillmentStatus, paymentStatus, couponId, tracking, statusHistory, idempotencyKey scoped to owner |
| payments | orderId, method, providerReference unique when present, amount, currency, status, refundAmount |
| coupons | code normalized unique, type, value, minSubtotal, maxDiscount, start/end, maxUses, perCustomerLimit, eligibility, active |
| couponRedemptions | couponId, orderId unique, customer identity, state RESERVED/CONSUMED/RELEASED |
| inventoryMovements | variantId, orderId optional, deltaOnHand, deltaReserved, reason, actorId, timestamp |
| reviews | userId/productId compound unique, rating 1–5, body, moderationStatus |
| wishlists | userId unique, productIds |
| returns | orderId, items and quantities, reason, status, resolution, refund reference |
| settings/content | key or slug unique, validated configuration, version |
| auditLogs/outbox | actor, action, entity, redacted metadata, timestamp; outbox event key unique, retry count, nextAttemptAt, state |
| webhookEvents | provider/eventId compound unique, processing state |

Indexes: catalog status/category/brand and searchable text fields; orders userId/createdAt and status/createdAt; inventory variantId/timestamp; audit timestamp. Validate indexes at startup/migration; do not silently drop production indexes.

## 5. REST API contract
Base /api/v1. JSON success {data, meta?}; error {error:{code,message,fieldErrors?,requestId}}. List endpoints use page (default 1), limit (default 20, max 100), sort allowlist. HTTP 400 malformed, 401 unauthenticated, 403 forbidden, 404 missing, 409 conflict, 422 invalid business rule, 429 throttled, 500 generic error. Generate OpenAPI documentation and examples.
| Method and path | Access / behavior |
|---|---|
| POST /auth/register, /login, /refresh, /logout, /forgot-password, /reset-password | Public or session as appropriate; rotate refresh tokens |
| GET/PATCH /me; GET/POST /me/addresses; PATCH/DELETE /me/addresses/:id | Customer, ownership enforced |
| GET /products; GET /products/:slug; GET /categories; GET /brands | Public, active products only; filters q, brand, category, minPrice, maxPrice, movement, strap, gender, inStock, sort |
| GET /cart; POST /cart/items; PATCH/DELETE /cart/items/:variantId | Guest token or customer; validate quantities |
| POST /checkout/quote; POST /orders | Guest/customer; server calculates totals; Idempotency-Key required for order creation |
| GET /orders; GET /orders/:id; POST /orders/:id/cancel; POST /orders/:id/returns | Owner or authorized guest link; list customer only |
| POST /payments/:orderId/session; POST /webhooks/:provider | Optional provider; ownership/signature verification respectively |
| GET /products/:slug/reviews; POST /products/:slug/reviews | Public read, verified buyer write |
| GET /wishlist; POST/DELETE /wishlist/:productId | Customer |
| GET /content/:slug; POST /contact | Public; rate limit contact |
| GET/POST /admin/products; PATCH/DELETE /admin/products/:id; POST /admin/products/:id/variants; PATCH /admin/variants/:id | Catalog permission; DELETE archives |
| GET/POST /admin/brands, /admin/categories; PATCH /admin/brands/:id, /admin/categories/:id | Catalog permission |
| POST /admin/media/sign; DELETE /admin/media/:id | Catalog permission; restrict media types and ownership |
| GET /admin/inventory; POST /admin/inventory/:variantId/adjustments | Inventory permission; reason required |
| GET /admin/orders; GET /admin/orders/:id; PATCH /admin/orders/:id/status; PATCH /admin/returns/:id | Fulfillment permission; state machine |
| GET/POST /admin/coupons; PATCH /admin/coupons/:id | Promotions permission |
| GET /admin/customers; PATCH /admin/customers/:id/status; GET /admin/reviews; PATCH /admin/reviews/:id | Explicit permissions |
| GET /admin/reports/sales; GET /admin/reports/inventory; GET /admin/reports/export | Reporting permission; date range bounded |
| GET/PATCH /admin/settings; PATCH /admin/content/:slug; GET /admin/audit; PATCH /admin/staff/:id | Admin or explicitly scoped permissions; audit |
| GET /health/live; GET /health/ready | No secrets; readiness checks DB |

Example POST /orders: {items:[{variantId:"...",quantity:1}],address:{recipient:"...",phone:"...",line1:"...",city:"...",country:"PK"},email:"...",shippingOptionId:"standard",couponCode:"WELCOME",paymentMethod:"COD",quoteId:"..."}. Response 201 data includes orderNumber, totals, fulfillmentStatus and paymentStatus. Never accept client-supplied prices. If quote changed return 409 with fresh quote for confirmation.

## 6. Business logic and consistency
Available = onHand - reserved. Cart does not reserve stock. Order creation transaction validates active variants, quantity, coupon, shipping and totals; conditionally increments reserved only when available >= quantity; creates order, coupon reservation and outbox record atomically. Roll back on any failure. Unique owner+idempotency key; same key/same payload returns original result; different payload returns 409. Retry transient transaction errors safely. COD starts CONFIRMED/UNPAID; online starts PENDING_PAYMENT/UNPAID. Online reservations expire after configurable 15 minutes; worker atomically cancels expired unpaid orders and releases stock/coupon. Payment arriving after expiry goes to reconciliation/refund, never silently reopens order. At shipment decrement onHand and reserved together; cancellation before shipment releases reserved; returned stock increases onHand only after inspection. Audit every movement. Coupon usage limits enforced transactionally; release on eligible cancellation, consume on confirmation (COD) or verified payment. Guest per-customer coupon limit uses normalized contact identity, with abuse limitations documented.

Fulfillment transitions: PENDING_PAYMENT → CONFIRMED or CANCELLED; CONFIRMED → PACKING or CANCELLED; PACKING → SHIPPED or CANCELLED; SHIPPED → DELIVERED or RETURN_TO_SENDER; DELIVERED remains immutable while return requests are separate. Return states REQUESTED → APPROVED/REJECTED → RECEIVED → RESOLVED. Payment states UNPAID → PAID/FAILED; PAID → PARTIALLY_REFUNDED/REFUNDED. COD paid only when collection confirmed. No direct arbitrary status edits. Returns cannot exceed delivered quantity minus previously accepted returns. Refund cannot exceed captured amount. Use verified provider events, idempotent processing and amount/currency checks. Never store card numbers or CVV.

Totals: subtotal = sum(unit price × quantity); discount capped at eligible subtotal; shipping and tax calculated from approved settings; total = subtotal - discount + shipping + tax. Define rounding at minor-unit level and document tax basis; development tax defaults to zero only as fixture. Revenue report uses collected payments minus refunds, excludes unpaid COD; order volume and gross order value separately labeled. Report dates interpreted in configured store timezone.

## 7. Security and privacy
Use bcrypt with configurable cost (start 12, benchmark), short-lived JWT access token in memory, rotated refresh token in Secure HttpOnly SameSite cookie; revoke token family on reuse. CSRF protection for cookie-authenticated mutations, explicit CORS origin allowlist, HTTPS, Helmet, CSP, request size limits, rate limits for auth/contact/checkout, generic login/reset responses, hashed single-use reset tokens with expiry. Validate inputs and allowlist query/update fields to prevent NoSQL injection and mass assignment. RBAC deny by default; ownership checks on all customer resources. No public admin registration; bootstrap admin via explicit secure command, no default password. Staff permissions scoped; admin role changes audited. Guest tracking uses random expiring token stored hashed. Avoid PII in logs; redact secrets, payment data and addresses. Restrict uploads by MIME/content/size and signed parameters. Secrets only in environment/secret manager. Provide account deletion/anonymization workflow consistent with approved retention and legal obligations. Backup and restore test before launch.

## 8. Nonfunctional requirements
Target WCAG 2.2 AA; keyboard and screen-reader testing, contrast, focus management and reduced motion. Support current major desktop/mobile browsers. Target API p95 <500ms for ordinary catalog requests under 50 concurrent users on documented staging infrastructure, excluding third-party latency; mobile LCP <=2.5s p75 target. Use pagination, indexed queries, optimized images and caching for public catalog only. No caching of private responses. Structured logs with request IDs, health checks, error monitoring and alerting for failed jobs/stock conflicts. Proposed availability target 99.5% monthly, backup daily, RPO 24h/RTO 4h subject to hosting plan verification.

## 9. Testing and traceability
Vitest unit tests: totals, coupon eligibility, state transitions, permission rules. Supertest integration against isolated replica-set DB: auth/reset, ownership, CRUD, invalid payloads, concurrent last-unit checkout (exactly one success), duplicate idempotency, cancellation stock release, webhook replay, expiration and refund bounds. Playwright E2E: mobile catalog/filter, guest COD checkout, registered order history, admin product creation and fulfillment, unauthorized access. Accessibility axe checks plus manual keyboard testing. Map P01–P03 to catalog tests; P04–P06 to checkout/payment tests; P07–P09 to account/order tests; P10–P15 to admin/inventory/report/review tests; P16–P18 to content/accessibility/outbox tests. CI runs lint, typecheck, tests and production build. Do not claim passing tests unless executed; report skipped tests and reasons.

## 10. Configuration and deployment
.env.example documents PORT, NODE_ENV, MONGODB_URI, WEB_ORIGIN, API_BASE_URL, JWT_ACCESS_SECRET, REFRESH_TOKEN_SECRET, CSRF_SECRET, CLOUDINARY_* credentials, EMAIL_* settings, STORE_CURRENCY, STORE_TIMEZONE, PAYMENT_PROVIDER and provider secrets. Validate required variables on boot; optional integrations disabled when absent. Provide seed command for sample brands, products, variants and stock; never seed real customer data or production admin credentials. Provide npm scripts dev, build, lint, typecheck, test, test:e2e, seed. README includes Ubuntu prerequisites, Docker replica-set setup, environment configuration, migrations/index setup, admin bootstrap, run/test/deploy/rollback instructions. Production uses HTTPS, restricted DB access, managed backups and separate staging credentials. Configure same-site frontend/API custom domains or a reverse proxy for secure refresh cookies. Run outbox/expiry worker with atomic job claims and retry/backoff; no duplicate email event keys.

## 11. Definition of done
All Must PRD requirements implemented and traceable, no dead navigation or fake functional buttons, no hardcoded secrets, no overselling, verified permissions, reproducible local setup, automated tests executed, production build successful, staging smoke tests completed, business policies approved and optional payment clearly disabled until configured. Record remaining limitations in README.
