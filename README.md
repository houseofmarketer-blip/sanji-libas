# Sanji Libas

Bangladesh fashion storefront and store administration built with Next.js, OpenNext on Cloudflare Workers, and D1. The canonical storefront is [www.sanjilibas.com](https://www.sanjilibas.com).

## Local development

Use Node.js 22 LTS or later.

```sh
npm ci
npx wrangler d1 migrations apply DB --local
npm run dev
```

For local admin access, put `OWNER_EMAIL` and a development-only `ADMIN_ACCESS_KEY` of at least 24 characters in the ignored `.dev.vars` file. Optionally define `OWNER_NAME`. Sign in at `/admin`. The owner can issue and revoke access keys for catalog, operations and finance staff in Organization. Reissuing a key expires the old key. Keys are displayed once.

For the production-shaped local check, run `npm run preview`. With the local preview running, set `TEST_ADMIN_KEY` and `TEST_OWNER_EMAIL` to the local Worker credentials and run `npm test`. Set `TEST_BASE_URL` when using a different loopback URL. The integration test writes test orders and stock to the local database. Use an isolated local database.

## Store operations

- Products retain uploaded images, descriptions, variants and metadata. Published products appear in the server-rendered collection and product pages. Use comma-separated size options. Products in Custom Made also accept measurements in inches.
- Orders reserve stock at checkout. Cancel orders before shipment to release stock. Item and whole-order returns are supported. Record the received sellable quantity to restore stock once, then record any refund after returning the money.
- Set the delivery fee in Store Setup. The checkout total includes the fee and any coupon. COD collection is recorded after delivery. POS records cash sales immediately. Returning stock and recording a refund are separate actions. Refunds are recorded after funds have been returned to the customer outside the app. Legacy orders have no payment record. Enter historical cash movements in Finance if they need to appear in the ledger.
- Reports show order activity and delivered merchandise value. Finance is a cash ledger for recorded payments, refunds, purchases and manual movements. Purchase receipt increases stock and records the purchase cost.
- Shipments support courier and tracking references for manual dispatch. Steadfast booking is enabled when `STEADFAST_API_KEY` and `STEADFAST_SECRET_KEY` are present. After an ambiguous booking response, look up the order number as the invoice on the courier portal and record the verified tracking reference. Update shipment and order statuses in the admin as delivery progresses.
- Online payments can use the existing order payment method/status records. Checkout currently accepts only COD and the POS accepts cash. A provider, merchant account and verified webhook implementation are required before accepting online payments.

## Cloudflare release

1. Verify that `DB` in `wrangler.jsonc` is the currently deployed database. Export a backup using Cloudflare's D1 export workflow, or record a D1 Time Travel point. Test migrations on a staging copy containing legacy data.
2. Apply `npx wrangler d1 migrations apply DB --remote` to the selected production database before deploying this Worker. The baseline uses idempotent table creation. The operations migration adds tables, indexes and triggers without rewriting existing rows. Preserve the old worker and backup until checkout and fulfillment have been verified.
3. Prepare the production `OWNER_EMAIL` and high-entropy `ADMIN_ACCESS_KEY` as Worker secrets. Optionally configure `OWNER_NAME`. Use the release runbook for provisioning and deployment after approval.
4. Use the reviewed commands in the release runbook with a Cloudflare identity that has Workers and D1 permissions. In the Worker custom domains settings, attach `www.sanjilibas.com` in the domain's Cloudflare zone. Confirm TLS, the storefront, `/admin`, robots.txt and sitemap.xml on that URL. Configure an apex redirect if the zone already uses the apex for this shop.

## Handover

- [Maintenance, disaster recovery and developer handover](MAINTENANCE.md)
- [Developer source map](docs/architecture.md)

- [Admin operations guide](docs/operations.md)
- [Release, credentials, backups and maintenance](docs/release.md)

See the [launch audit and checklist](docs/launch-audit.md) for verification scope and explicit release gates.
