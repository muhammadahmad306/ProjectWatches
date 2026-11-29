# ChronoLux

A local demonstration watch store implemented from `PRD.md`, `SRS.md` and `AGENTS.md`. **Not production-ready.** No deployment, production access, real merchant credentials or invented policies are included.

The owner's explicit folder instruction overrides SRS's example paths: React lives in **`frontend/`**, Express in **`backend/`**. Requirements files and existing `.vscode/` files are preserved.

## Layout

```text
frontend/                 React, TypeScript, Vite, Router, Tailwind, Redux/RTK Query
  src/{app,components,pages,services,styles}
  public/watch-*.svg       Original, clearly labeled placeholder watch illustrations
backend/
  src/{config,models,routes,services,middleware,jobs,utils}
packages/shared/src/      Shared Zod input schemas, types, totals and state machine
scripts/                  Environment, replica-set and API-documentation helpers
tests/                    Vitest + Supertest against a real isolated replica set
  e2e/                    Playwright/axe browser flows
docs/IMPLEMENTATION.md    Milestones, P01–P18 traceability and release gates
docs/openapi.json         REST API contract, examples and security schemes
```

## Ubuntu setup

Prerequisites: Ubuntu with Docker access, Node.js **24 LTS or newer**, npm and OpenSSL. The implementation was verified on Node 26.13.1/npm 11.20.0. `package-lock.json` pins resolved dependency versions; package manifests list supported ranges. Use Node >=22.12 only if all installed tooling supports it; Node 24+ is the documented baseline.

If Node is missing, install a maintained version using your organization's approved Node distribution. For a fresh Ubuntu machine using NodeSource:

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl openssl docker.io
curl -fsSL https://deb.nodesource.com/setup_24.x -o /tmp/chronolux-node-setup.sh
sudo -E bash /tmp/chronolux-node-setup.sh
sudo apt-get install -y nodejs
sudo systemctl enable --now docker
# Grant your user Docker access only if appropriate for your machine:
sudo usermod -aG docker "$USER"
# Log out and back in for Docker group membership to take effect.
```

Then run exactly from the repository root:

```bash
cd /home/miansb/Documents/MyProject
npm ci
npm run setup:env
npm run db:start
npm run seed
npm run dev
```

Open **http://localhost:5173**. API listens at **http://localhost:4000/api/v1**. Keep `WEB_ORIGIN=http://localhost:5173` and use `localhost` consistently for browser cookies. The frontend uses Vite's `/api` reverse proxy; it never accesses MongoDB.

`setup:env` creates `.env` with three independent 256-bit secrets and mode 0600, preserving an existing file. `.env` is ignored; `.env.example` describes integrations. Never paste secrets into source, tickets or logs.

`db:start` prefers `docker compose up -d --wait`. If the Compose plugin is unavailable, the helper starts the named **chronolux-mongo** container, initializes `rs0`, and keeps a named data volume. Ports bind to loopback. It does not delete containers, volumes, user data or existing indexes. The test database also requires this real replica set.

The demo seed is idempotent, preserves existing records, labels products/prices as illustrative, and creates six products/twelve variants with audited starting stock. It seeds no users, default passwords or promotions. Seeding is blocked in production.

### Administrator bootstrap

There is no public admin registration and no default admin account. Bootstrap a new, unique email explicitly:

```bash
read -r -s -p 'New admin password (12–72 characters, at most 72 UTF-8 bytes): ' ADMIN_PASSWORD
export ADMIN_PASSWORD
printf '\n'
npm run admin:bootstrap
unset ADMIN_PASSWORD
```

Enter name/email at the prompts. This command refuses to overwrite or promote an existing account. Sign in at `/login`, then visit `/admin`. Staff accounts can be assigned to existing registered users by an administrator from Customers. Staff permissions are denied by default and checked on every API route.

### Email and media

For real transactional delivery, configure `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD` and `EMAIL_FROM` in `.env`, using an approved sender/provider. Run the worker in a second terminal:

```bash
npm run worker
```

Without SMTP, outbox events remain pending; the UI never claims an email was delivered. Reset links and guest access links are delivered only by the email adapter. Contact/newsletter/privacy submissions are recorded for review in `/admin/messages`; newsletter campaigns are not implemented.

The worker uses atomic expiring job claims, stable message IDs, unique event keys and exponential retry backoff (up to ten attempts). Transport failure cannot create another order. SMTP delivery is at-least-once: a process crash after SMTP acceptance but before acknowledging the job can resend a message; exactly-once delivery needs provider idempotency support. Failed jobs are visible in `/admin/notifications`; external alert routing remains a release task.

Cloudinary upload/deletion is disabled unless `CLOUDINARY_*` credentials are supplied. Product editing accepts placeholder paths or HTTPS image URLs with alt text. The upload endpoint checks actual size and file signatures before sending bytes to Cloudinary for image decoding/resizing. Direct client signing is deliberately disabled.

## Implemented behavior

- Editorial ivory/charcoal/gold storefront, collection cards, new arrivals, best sellers, editable homepage settings, footer, newsletter-interest form and eight editable information pages.
- Public catalog search by title/brand/model slug, category/brand/specification/availability/price filters, stable pagination/sorts and URL-preserved filters; product gallery/zoom, Cloudinary responsive srcsets, variants, specifications and unavailable-stock protection.
- Persisted guest/customer cart, cart merge on sign-in, server-validated COD quote/review/confirmation, 10-minute quote expiry and stale-price reconfirmation.
- MongoDB transactions reserve stock with conditional updates, consume coupons, create payment/order snapshots, audit and enqueue email atomically. Stock is not reserved by a cart. Concurrent last-unit purchases cannot oversell. Idempotency keys are owner-scoped and payload-bound.
- Customer registration/login/logout, memory-only 10-minute access JWT, hashed rotated refresh tokens in HttpOnly cookies, CSRF protection, token-family reuse revocation, hashed single-use password resets, editable profiles/addresses and owned order history.
- Guest order access uses a random 256-bit token, stored hashed and expiring in 30 days, sent via confirmation email; predictable order numbers are insufficient.
- Fulfillment state machine, tracking reference required to ship, pre-shipment cancellations, audited physical/reserved stock movements, return quantities bounded by delivered units, inspection before restocking, and manual refund records bounded by collected payments.
- Catalog/taxonomy/variant administration, stock adjustments, customer disabling, staff scopes, promotions, content approval, settings, audit log and date-filtered reporting/CSV export.
- Reports distinguish gross order value, pending COD and collected revenue. Immutable signed collection/refund events determine collected revenue. Dates use Asia/Karachi and bounded inclusive date ranges.
- COD is marked paid only after staff explicitly confirms collection on a delivered order. No online session or webhook can process payments while `PAYMENT_PROVIDER=disabled`.

## Totals and policies

Money is integer **PKR paisa**. Subtotal is the sum of unit-price snapshots times quantities. Coupon discounts apply only to eligible merchandise, are capped by eligible subtotal and max discount, and percentage discounts round down to a paisa. Tax rounds to the nearest paisa on **discounted merchandise, excluding shipping**. Total = subtotal − discount + shipping + tax. Development fixtures use PKR 350 shipping and zero tax; they are not approved business policy.

Coupon limits use normalized hashed contact email for guests; changing emails can bypass per-contact limits. Owner-approved abuse controls are needed for public promotions. Cancellation before shipment releases coupon usage. Returned-order refunds do not automatically reinstate a coupon.

Online payments are deliberately disabled and environment validation rejects an enabled provider. No card fields, card data, provider claims or credentials exist. Online reservation expiry/webhook reconciliation are deferred with P06 because COD creates confirmed orders immediately.

Production checkout refuses unapproved store settings or draft content. Owner approval must cover brand/photos/specifications/prices, warranty/return windows, tax basis, delivery regions/rates, courier, privacy/terms, data retention and sender domain. The fixed MVP country is Pakistan and the currency is PKR; other markets need explicit scope changes.

## Verification

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
npm audit
```

Vitest/Supertest create a unique `chronolux_test_*` database per run and use the actual replica set. Playwright seeds a distinct `chronolux_e2e_*` database and creates a random-password isolated test admin, never a production account. Stop your development server before E2E because it owns ports 4000/5173. Tests intentionally retain their isolated databases for inspection; this project performs no destructive drop/volume cleanup. Choose and approve your own cleanup procedure.

See `docs/IMPLEMENTATION.md` for the executed results and the exact coverage/limitations. Do not infer staging, multi-browser, screen-reader, load, backup/restore or live-provider verification from a local build.

## API and indexes

OpenAPI: `docs/openapi.json` and `GET /api/v1/openapi.json`. Regenerate with `npm run docs:api`. JSON success is `{data, meta?}`; errors are `{error:{code,message,fieldErrors?,requestId}}`. Quotes return `quoteId`; `POST /orders` requires `Idempotency-Key`. Guest order requests use `X-Order-Token`, never a URL query token.

```bash
npm run db:indexes
```

Index migration creates missing required indexes and never drops existing indexes. Startup inspects index differences and refuses readiness if migration/review is required. Do not blindly delete extra production indexes. The local Mongo instance is for development, not a secured public deployment.

## Deployment and rollback instructions (not executed)

Deployment requires owner approval. Build with `npm ci && npm run build`. Deploy `frontend/dist` to Vercel with SPA rewrites and `/api` proxy to the API. Run `npm run start -w backend` on Render and `npm run worker:production -w backend` as a separate worker using the same approved configuration and isolated staging secrets. Use a managed MongoDB replica set with restricted network access, TLS and managed backups. Run reviewed index creation before starting a new version.

Use one browser origin through a reverse proxy (recommended) or same-site custom frontend/API domains configured for the refresh cookie; arbitrary cross-site hosting will not work with strict cookies. HTTPS is mandatory; production cookies are Secure. Configure the public proxy, CORS origin and request-ID forwarding deliberately. Do not enable trust proxy indiscriminately; proxy/rate-limit integration must be verified on staging. Set proper proxy-level frontend CSP/security headers as well as the API's Helmet headers.

For rollback, redeploy the previous reviewed immutable frontend/API/worker artifacts together. This version performs additive index creation, no destructive schema migrations. Verify compatibility with any newly added data before rollback; never restore a stale database to undo a code-only change. A database restore requires a separately approved incident procedure, successful restore rehearsal and reconciliation of orders/inventory/cash events.

Release blockers: all owner business decisions; staging smoke/load tests (50 concurrent users, ordinary catalog p95 <500ms); mobile LCP p75 target; full WCAG 2.2 AA manual/screen-reader and current-browser testing; independent security review; backup/restore rehearsal and measured RPO/RTO; actual email/provider deliverability; monitoring/alert integration; and approval of the implemented privacy/retention workflow. No production-readiness claim is made.

## Known limitations

- P06 hosted payments, P09 wishlist/comparison and P15 verified reviews are deferred Should features. They are not presented as working storefront controls.
- Cloudinary accepts server-validated raw JPEG/PNG/WebP uploads (maximum 5 MB) and decodes/re-encodes images through its image API. No credentials were used, so live upload/deletion verification remains pending.
- Account deletion requests are recorded and auditable. An administrator can configure an explicitly approved retention period in Privacy & retention, review a request in Messages & requests, and run anonymization. Active orders, unpaid delivered collections, open returns and account/order age holds block execution. No retention period is assumed. Financial and stock totals remain; customer contact data, sessions, addresses, reset tokens and associated email/contact payloads are redacted. This workflow still needs owner/legal approval before use.
- Settings currently support one Pakistan standard shipping option. Delivery regions beyond the country and courier integrations require owner decisions. Product illustrations are original placeholders, not actual product photographs.
- Contact review is in-app; newsletters are interest capture only. There is no email-verification flow; `emailVerifiedAt` is reserved for future verification.
- Price/policy content uses plain text, preventing HTML injection. No rich-text CMS or external analytics service is included.
- Local test results cannot establish hosting availability, production security, legal compliance or the performance targets in SRS.
