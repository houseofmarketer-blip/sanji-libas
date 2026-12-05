# Developer source map

Sanji Libas is a Next.js App Router application in JavaScript. OpenNext bundles it for Cloudflare Workers. Wrangler configures static assets, D1 and rate-limit bindings. D1 is the system of record. Storefront and admin have separate document layouts. The repository lockfile and numbered SQL migrations are required to reproduce releases.

## Routes and entry points

| Area | Source | Responsibility |
| --- | --- | --- |
| Storefront | `app/(store)/page.js`, `app/storefront.js` | Server-rendered catalog and metadata, client filters, search, campaigns and navigation |
| Storefront UI | `app/site-header.js`, `app/store-hero.js`, `app/store-footer.js`, `app/product-card.js`, `app/fashion.css` | Shared brand UI, navigation and imagery |
| Product detail | `app/(store)/products/[id]/page.js`, gallery/purchase/review and related-carousel components | Image and media views, variant choice, details, stock checks and bag entry |
| Cart | `app/shopping-drawer.js`, `lib/cart-request.js` | Local bag, stock-aware edits and retry reference from checkout state |
| Checkout | `app/(store)/checkout/checkout.js`, `/api/orders/quote`, `/api/orders` | Guest checkout, delivery, coupon validation, COD and receipt |
| Customer account, policies and tracking | `app/(store)/account`, `info`, `track` and corresponding routes | Account history, policy pages and phone-verified public order tracking |
| Admin | `app/admin/page.js`, `operations.js`, `dashboard.js`, `item-returns.js`, `variant-inventory.js` | Role-specific UI for catalog, sales, stock, fulfillment, refunds, finance, marketing and store setup |
| Public API | `app/api/products`, `store`, `media/[id]`, `reviews`, `account`, `orders/track` | Published data, safe media and customer operations |
| Staff API | `app/api/admin/session`, `products`, `orders`, `dashboard`, `search`, `tracking`, `operations/[module]` | Staff auth, authorization and D1 writes, owner-only configuration and access management |
| SEO and exports | `app/robots.js`, `app/sitemap.js`, `app/feeds/`, `lib/csv.js` | Search indexing, merchant feeds and admin export helpers |
| Consent and marketing | `app/(store)/layout.js`, `app/measurement-consent.js`, `app/tracking-runtime.js`, `app/tracking-events.js`, `app/admin/tracking-settings.js` | Consent-controlled GTM loader, storefront-only SPA and commerce events, owner settings |
| Health | `app/api/health/route.js`, `scripts/check-health.sh` | Status-only D1 check and external storefront probe |

## Server modules

| Files under `lib/` | Responsibility |
| --- | --- |
| `admin.js`, `customer.js` | Staff and customer credentials/sessions, role gates and common API problems |
| `checkout.js`, `delivery.js` | Order/quote validation and calculation, D1 checkout transaction and idempotent web receipt |
| `inventory.js`, `returns.js` | Pooled and allocated inventory, tracked sales and stock restoration, partial returns and refund ledger reconciliation |
| `products.js`, `catalog.js`, `collections.js`, `product-images.js` | D1 catalog queries, paths and catalog normalization, variant options, image header validation |
| `store-settings.js`, `tracking-settings.js` | D1 store settings, delivery configuration, campaigns and validated GTM ID/state |
| `conversions.js`, `meta-conversions.js` | Commerce event structure, durable purchase IDs, money allocation and optional consented Meta CAPI |
| `cart-request.js`, `csv.js`, `dates.js` | Checkout retry-key handling, downloads and Bangladesh date helpers |

## Data and request flow

- Migrations `0001` through `0010` are the schema history. `db/schema.sql` is a historical baseline, and normal installs use `wrangler d1 migrations apply`. Migration `0008` preserves stable order-line keys, `0009` adds campaign images and `0010` stores the immutable purchase analytics item snapshot.
- Catalog settings and campaigns are in `store_settings` and `campaigns`. Products and extended details, media and allocations live in catalog tables. `products.stock` represents count on hand; for tracked products it must equal the sum of variant rows. Track sellable return quantities separately from refunds.
- The cart is a client convenience. Checkout reprices and validates in D1, applies coupons and stock changes atomically, and only confirms after the successful write or a matching idempotent replay. Order tracking requires an order reference and matching phone. COD collection and refunds are separate operations recorded through the admin and ledger.
- Staff roles are owner, operations, catalog and finance. UI visibility improves navigation; API authorization is the security boundary. New server mutations should validate inputs and scope access explicitly. Use fixed SQL statements and bound parameters, preserve existing order-line keys, and run local and staged migration tests.
- Production Worker secrets come from Cloudflare. Local `.dev.vars` is ignored. GTM loads only on storefront documents with customer consent. Purchase analytics use stable D1 transaction IDs and avoid customer contact fields. Optional Meta server events are configured separately, disabled by default and run after commit.

## Build, test and operations

- `npm ci` uses the locked dependencies. `npm run dev` starts Next in development, and `npm run preview` builds and runs OpenNext locally. `wrangler.jsonc` is the base compatibility and bindings configuration. `scripts/production-config.mjs` produces an ignored verified production-target config.
- `npm test` runs unit, migration and local D1 integration checks. `scripts/browser-flow.cjs` covers core customer and admin workflows, and `scripts/admin-audit.cjs` covers staff/browser operations. Only loopback test targets are allowed. `scripts/d1-recovery-drill.sh` rehearses encrypted export and restore with a fresh synthetic source and target.
- `scripts/order-d1-export.py` orders a trusted Wrangler SQL export for an empty D1 import. `d1-backup.sh` and `d1-restore.sh` handle encryption and recovery. `d1-check.sh` runs `check-d1-release.sql` and reports pass/fail without printing customer rows.
- GitHub builds and rehearses recovery on pull requests and `main`. Production workflows require an approved private operations repository. `MAINTENANCE.md` contains the owner setup, credentials, exact release/recovery commands and monitoring procedures.

For feature work, reproduce locally, trace UI → route → library → migration, add a regression for behavior where needed, and review safe retries/concurrency before changing order or stock writes. Compare against the [launch audit](launch-audit.md) and [operations guide](operations.md).
