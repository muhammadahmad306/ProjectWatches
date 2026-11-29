# Milestone plan and traceability

The owner requests root `frontend/` and `backend/` directories. This overrides only SRS section 2's `apps/web` and `apps/api` paths. No business-policy conflicts identified. Original requirements remain unchanged.

1. Foundation: npm workspaces, React/TypeScript/Vite, Express, shared Zod, Mongo replica set, design system; lint/typecheck/build.
2. Catalog: P01–P03, P17, URL filters, product variants and placeholder art; API and browser checks.
3. Identity: P07, customer ownership, refresh rotation/reset, addresses; integration checks.
4. Commerce: P04–P05, P08, P11, P13, real transactional reservations/idempotency/coupons and stock release; concurrency tests.
5. Operations: P10, P12, catalog/inventory/order administration, audit, returns.
6. Content/reporting: P14, P16, P18, configurable demonstration settings, collected revenue, outbox retries.
7. Verification: security, browser/axe, deployment documentation and release gaps. No deployment authorized.

Should requirements P06/P09/P15 follow core-flow verification. Online payment must remain disabled. Release requires all Must criteria and owner-approved policies; development defaults are not policy decisions.

The final status and evidence table will be updated after execution.

## Requirements traceability

“Implemented locally” describes code and local evidence; it does **not** mark launch approval, external integrations, staging or the SRS definition of done complete.

| Requirement | Implementation | Evidence / remaining acceptance |
| --- | --- | --- |
| P01 Must | `Catalog.tsx` home, editable store settings, collections/arrivals/best sellers/trust/footer, newsletter interest capture | Homepage browser/axe check; real products/photos/brand and newsletter campaign decisions pending |
| P02 Must | Catalog service/Shop: indexed product/variant queries, URL search/filter/sort/pagination | Supertest catalog checks; 320px browser URL persistence, stock/spec filters |
| P03 Must | Product gallery/zoom, variants, current price/availability/specs and policy links | Browser variant-to-cart flow; API public projections; original SVG placeholder illustrations |
| P04 Must | Persisted server guest/customer cart, quantity/removal, sign-in merge, full server quote totals | Guest/customer checkout browser flows; server price changes and reservations tested |
| P05 Must | Contact/address/shipping/coupon/COD/review/confirmation; owner-scoped payload-bound idempotency | Guest browser purchase; concurrent same-key replay; changed quote reconfirmation; no client prices trusted |
| P06 Should | Disabled provider/session/webhook endpoints; no card UI or payment credentials | Explicit disabled-endpoint tests; hosted provider, signatures, webhook replay, pending-payment expiry/reconciliation deferred |
| P07 Must | Auth/profile/address/order history, refresh reuse revocation, single-use reset; approved retention anonymization workflow | Auth/reset/ownership/RBAC/retention integration checks; registered browser history, reload and second-tab restoration |
| P08 Must | Order snapshots/history, secure emailed guest token, tracking, valid transitions/cancellation | Order ownership, stock release/shipment tests; customer and admin browser journeys |
| P09 Should | Wishlist/comparison deferred | No fake working controls; post-MVP |
| P10 Must | Product/category/brand/variant editors, image URLs/validated Cloudinary upload, SEO/archive | Admin browser creation, variant and stock; unique DB indexes; media content/size guards tested locally; live Cloudinary not exercised |
| P11 Must | Actual replica-set conditional reservations, onHand/reserved, audited movements, threshold/low-stock report | Eight concurrent last-unit purchases give exactly one success; stock adjustment/release/shipment and inspected returns tested |
| P12 Must | Search/status orders, packing/shipping/delivery, cancellation, return requests/inspection, bounded refund records | Admin browser fulfillment/COD collection; transition, refund/capture bounds and simultaneous return-quantity tests; transaction audit records |
| P13 Must | Fixed/percentage coupon windows, subtotal/eligible products/max discount, total and identity usage limits | Percentage validation; real concurrent final-coupon-use transaction and cancellation release. Guest identity is hashed contact email; abuse limitations in README |
| P14 Must | Cash-event revenue ledger, pending COD separately labeled, order count/gross/AOV/top products/low stock, bounded date ranges/CSV | Integration collection/refund checks; local dashboard; timezone Asia/Karachi. No staging analytics/performance claims |
| P15 Should | Verified reviews/moderation/aggregates deferred | No fake reviews; post-MVP |
| P16 Must | About/contact/FAQ/privacy/terms/shipping/warranty/returns editable/versioned plain text | Seed and content APIs; all eight approved pages plus approved store configuration required for production checkout. Text remains explicitly draft |
| P17 Must | Responsive layout, mobile navigation, visible focus, labels, skip link, reduced-motion support | 320px catalog overflow check, homepage axe WCAG 2.x rules and keyboard skip-link check; full screen-reader/current-browser/manual WCAG audit remains pending |
| P18 Must | Transactional unique-key outbox, atomic leases, backoff/retry, admin job visibility | Actual local SMTP delivery/failure/retry test and concurrent worker claim; order count unchanged after failure. Approved live SMTP/domain/deliverability pending |

## Executed verification — 29 November 2026

- `npm run lint`: passed.
- `npm run typecheck`: passed for frontend, backend, shared package and test/config sources.
- `npm run test`: **44 passed** in Vitest/Supertest against a real MongoDB 8 replica set, including stock and coupon concurrency, idempotency, returns, refunds, privacy retention and SMTP worker claims/retry. No mocks replace core persistence.
- `npm run test:e2e`: **5 passed** in Chromium: mobile catalog, guest COD, registered order history/session restoration, admin product/variant/stock/fulfillment/COD collection, unauthorized redirect plus homepage axe and keyboard check.
- `npm run build`: passed (frontend production bundle, compiled backend and shared package). Vite reports third-party Zod comment-annotation warnings; generated code builds successfully. Admin code is a separate lazy-loaded chunk.
- `npm audit`: **0 reported vulnerabilities** at execution time.
- Demo seeding and index creation executed successfully. Docker Compose was unavailable; the tested Docker CLI fallback initialized the actual `rs0` replica set.
- Compiled backend started successfully and `/api/v1/health/ready` returned `{data:{status:"ready"}}`. Temporary application test/preview processes were stopped; the local MongoDB container/data remain available.
- `docs/preview-desktop.png` captures the actual rendered local storefront with original placeholder art.

Initial browser runs exposed a logo accessible-name mismatch and a fulfillment dropdown whose old selection could become cancellation when options changed. The logo naming was corrected, and each status transition now requires explicit selection. Final executed suite results above include the fixes. The first Chromium download timed out; retry succeeded and browser tests were executed.

## Release checklist

- [x] Owner-requested separate frontend/backend workspaces; original requirement files preserved.
- [x] Real MongoDB transactions and tested stock/coupon/return concurrency.
- [x] Server RBAC, ownership, refresh/CSRF/reset protections, unique indexes and audited order/inventory changes.
- [x] COD local purchase and fulfillment path with collected-revenue accounting.
- [x] README, `.env.example`, lockfile, OpenAPI, seed/index/bootstrap commands and CI configuration.
- [x] Local lint/typecheck/unit/integration/browser/build/security-dependency checks executed.
- [ ] Owner approval: brand/logo/photos/prices/specifications, delivery regions/rates, tax basis, courier, warranty/returns and privacy/terms.
- [ ] Owner approval: retention period/anonymization workflow and transactional email sender/domain.
- [ ] Staging deployment/smoke/security and proxy/cookie/rate-limit verification (no deployment authorized or performed).
- [ ] Staging 50-user p95, mobile LCP p75 and documented hosting capacity/availability validation.
- [ ] Full WCAG 2.2 AA manual/screen-reader and supported browser coverage.
- [ ] Managed backups, successful restore rehearsal, monitoring/alerts and measured RPO/RTO.
- [ ] Live SMTP/Cloudinary integration verification with approved non-production credentials.
- [ ] P06/P09/P15 post-MVP Should work, separately scoped after core validation; online payment stays disabled.

No credentials were printed, no production resources were accessed, no deployment occurred, and no database drops or volume-deletion commands were run. Local test databases are uniquely named and intentionally retained for inspection.
