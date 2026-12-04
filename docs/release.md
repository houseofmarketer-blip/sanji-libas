# Cloudflare release and maintenance

## Environments and access

Use separate Workers and D1 databases for local, staging and production. The tracked Wrangler DB ID references the existing database and must be verified before any remote command. Keep fixtures in local D1. Use Node.js 22 LTS or newer. Install dependencies with `npm ci`.

| Setting | Required for |
| --- | --- |
| `ADMIN_ACCESS_KEY` | Production owner access. Set a long, randomly generated secret using `wrangler secret put`. |
| `OWNER_EMAIL`, `OWNER_NAME` | Optional overrides for the company owner's login and display name. |
| `STEADFAST_API_KEY`, `STEADFAST_SECRET_KEY` | Optional Steadfast merchant booking. Manual tracking works without them. |
| Cloudflare deployment identity | Worker deployment, migration access and control of the target custom domain. |
| `TEST_ADMIN_KEY`, `TEST_BASE_URL`, `TEST_OWNER_EMAIL` | Local test runner only. Use the local preview's values. |

Do not put keys in Store Setup or source files. Browser analytics IDs are public identifiers. Keep any future server tokens in Worker secrets.

## Backup and recovery

1. Confirm the D1 database ID in the Cloudflare dashboard and determine the current healthy Worker version. Record the D1 Time Travel bookmark or timestamp. Use the Cloudflare D1 export facility to create an encrypted, access-controlled backup outside the repository. Treat the dump as customer data.
2. Verify the backup by importing it into a newly provisioned staging database and checking product, order, order-line and payment counts and sample totals. Use `wrangler d1 execute <staging-database-name> --remote --file <backup.sql>` only against an empty, verified staging target. Keep the source untouched.
3. Apply the pending versioned migrations to staging. Verify existing orders, login, delivery fees, payment ledger and product images. Repeat the checkout and fulfillment smoke tests.
4. During an approved release, take another bookmark or backup, apply pending remote migrations to the verified production binding, and deploy the tested commit. Keep the last healthy Worker available for rollback.
5. For an application regression, first restore traffic to the last healthy Worker version if it is compatible with additive schema changes. A D1 Time Travel restore replaces database state and can discard orders after the restore point. Pause writes, export the affected state, reconcile any newer orders and obtain explicit approval before a production restore. Confirm stock and payments after recovery.

## Local and staging verification

```sh
npm ci
npx wrangler d1 migrations apply DB --local
npm run build
npm run preview
# In a second terminal, set TEST_ADMIN_KEY to match the local .dev.vars key.
npm test
npx playwright install chromium
npm run test:browser
```

Set `CHROMIUM_PATH` to use an existing Chromium executable. The integration and browser suites write to an isolated local D1 database and rejects non-loopback test URLs. Use a separate staging database to verify the live courier and Cloudflare bindings. Deploy and switch DNS only after the owner approves.

## Courier and payment

Set both Steadfast secrets and verify a merchant-authorized staging booking. Confirm the booking return fields and establish which courier statuses your operators will record. Use the internal order ID as the invoice reference to reconcile a timed-out booking before retrying. Manual courier tracking can be recorded in Shipments. Refresh the tracking status from the Shipments module when Steadfast credentials are configured. Staff must advance order statuses and record collection after settlement.

COD is enabled. bKash and other online methods are disabled. Before enabling a gateway, provision the merchant account and Worker secrets, add server-created payment intents tied to immutable order totals, verify signed callbacks and deduplicate provider events, and test successful, failed and refunded payments. Never mark an order paid based on a browser redirect alone.

Use the committed order ID as the deduplication reference for future outbox integrations for email, SMS and Meta Conversions API. Send only authorized data. Build retries and signing verification before enabling any provider. Guest checkout confirmation and tracking already work without messaging providers. Add email verification and self-service password recovery through an approved provider before advertising customer accounts as fully managed.

## Release checklist

- [ ] Owner has approved the draft PR and production maintenance window.
- [ ] Verify production D1 and backup/restore rehearsal with representative legacy records.
- [ ] Confirm delivery rates, store policies, consent copy, branding, current catalog and support contacts.
- [ ] Run build, migration, local integration and browser tests against the release commit.
- [ ] Verify owner access, staff permissions, key rotation, and production login-rate behavior.
- [ ] Verify checkout receipt, tracking, invoice, stock deduction, return, and recorded cash totals.
- [ ] Verify private admin access, known customer account limitations and support workflow.
- [ ] Verify shipment setup and any provider credentials in staging.
- [ ] Attach and validate TLS on `www.sanjilibas.com` via the Cloudflare dashboard.
- [ ] Verify product metadata, sitemap, robots rules and merchant feeds on the verified domain.
- [ ] Schedule exports and recovery rehearsals. Monitor Worker errors, failed checkouts, courier bookings and D1 quota.
