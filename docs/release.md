# Cloudflare release and maintenance

Start with the [maintenance and disaster recovery guide](../MAINTENANCE.md) for private GitHub operations, encrypted backup automation, health checks and the handover checklist.

## Environments and access

Use separate Workers and D1 databases for local, staging and production. The tracked Wrangler DB ID references the existing database and must be verified before any remote command. Keep fixtures in local D1. Use Node.js 22 LTS or newer. Install dependencies with `npm ci`.

| Setting | Required for |
| --- | --- |
| `ADMIN_ACCESS_KEY` | Required Worker secret. Use a unique generated value of at least 24 characters. |
| `OWNER_EMAIL` | Required production Worker secret identifying the owner sign-in. |
| `OWNER_NAME` | Optional display name. |
| `STEADFAST_API_KEY`, `STEADFAST_SECRET_KEY` | Optional Steadfast merchant booking. Manual tracking works without them. |
| Cloudflare deployment identity | Worker deployment, migration access and control of the target custom domain. |
| `TEST_ADMIN_KEY`, `TEST_BASE_URL`, `TEST_OWNER_EMAIL` | Local test runner only. Use the local preview's values. |

Do not put keys in Store Setup or source files. Browser analytics IDs are public identifiers. Keep any future server tokens in Worker secrets.

## Backup and recovery

1. Confirm the D1 database ID in the Cloudflare dashboard and determine the current healthy Worker version. Record the D1 Time Travel bookmark or timestamp. Use the Cloudflare D1 export facility to create an encrypted, access-controlled backup outside the repository. Treat the dump as customer data.
2. Verify the backup by preparing an ordered import with the script below and restoring it into a newly provisioned staging database. Compare product, order, order-line, return and payment counts and sample totals. Keep the source untouched.
3. Apply the pending versioned migrations to staging. Verify existing orders, login, delivery fees, payment ledger and product images. Repeat the checkout and fulfillment smoke tests.
4. During an approved release, take another bookmark or backup, apply pending remote migrations to the verified production binding, and deploy the tested commit. Keep the last healthy Worker available for rollback.
5. For an application regression, first restore traffic to the last healthy Worker version if it is compatible with additive schema changes. A D1 Time Travel restore replaces database state and can discard orders after the restore point. Pause writes, export the affected state, reconcile any newer orders and obtain explicit approval before a production restore. Confirm stock and payments after recovery.

## Local and staging verification

```sh
npm ci
npx wrangler d1 migrations apply DB --local
npm run build
npm run preview
# In another terminal, set TEST_ADMIN_KEY and TEST_OWNER_EMAIL to match the local Worker.
npm test
npx playwright install chromium
npm run test:browser
npm run test:admin
```

Set `CHROMIUM_PATH` to use an existing Chromium executable. The integration and browser suites write to an isolated local D1 database and reject non-loopback test URLs. Use a separate staging database to verify the live courier and Cloudflare bindings. Deploy and switch DNS only after the owner approves.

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

## D1 backup, migration and rollback runbook

Set `PROD_CONFIG` and `STAGING_CONFIG` to reviewed Wrangler configs with different binding IDs. Verify both IDs and Worker names against the dashboard. Set `PROD_WORKER` to the verified production Worker name. Keep the existing `www.sanjilibas.com` route and TLS configuration in the reviewed release target. When Wrangler manages the custom domain, check the `routes` entry has `pattern: "www.sanjilibas.com"` and `custom_domain: true`. Run these stages separately. Keep SQL dumps on encrypted private storage outside the checkout.

### Before the maintenance window

```sh
umask 077
# Set BACKUP_DIR to an encrypted directory you control, outside the repository.
test -n "${PROD_CONFIG:?Set the verified production Wrangler config}"
test -n "${PROD_WORKER:?Set the verified production Worker name}"
test -d "${BACKUP_DIR:?Set an existing private backup directory}" || exit 1
npx wrangler deployments list --config "$PROD_CONFIG" --name "$PROD_WORKER" > "$BACKUP_DIR/worker-versions.txt"
npx wrangler d1 time-travel info DB --config "$PROD_CONFIG" --json > "$BACKUP_DIR/d1-bookmark.json"
npx wrangler d1 export DB --config "$PROD_CONFIG" --remote --output "$BACKUP_DIR/d1-pre-release.sql"
sha256sum "$BACKUP_DIR/d1-pre-release.sql" > "$BACKUP_DIR/d1-pre-release.sha256"
```

Prepare the export with Python 3 before importing it into a verified empty staging DB. The helper creates tables and indexes before inserting data in foreign-key order and creates triggers after data import. Restrict access to the copy because it contains customer records.

```sh
test -n "${STAGING_CONFIG:?Set the verified staging Wrangler config}"
sha256sum -c "$BACKUP_DIR/d1-pre-release.sha256" || exit 1
python3 scripts/order-d1-export.py "$BACKUP_DIR/d1-pre-release.sql" "$BACKUP_DIR/d1-staging-import.sql"
npx wrangler d1 execute DB --config "$STAGING_CONFIG" --remote --file "$BACKUP_DIR/d1-staging-import.sql"
npx wrangler d1 migrations list DB --config "$STAGING_CONFIG" --remote
npx wrangler d1 migrations apply DB --config "$STAGING_CONFIG" --remote
npx wrangler d1 execute DB --config "$STAGING_CONFIG" --remote --file scripts/check-d1-release.sql
```

Compare counts, recent order totals and product stock before and after migrations. On staging, rehearse allocating pooled stock, placing and canceling a COD order, receiving partial returns, and reconciling the ledger. After activation, check the aggregate invariant.

```sh
npx wrangler d1 execute DB --config "$STAGING_CONFIG" --remote --command "SELECT p.id,p.stock,COALESCE(SUM(v.stock),0) AS variant_stock FROM products p LEFT JOIN product_variants v ON v.product_id=p.id WHERE p.variant_tracked=1 GROUP BY p.id HAVING p.stock<>variant_stock"
```

### Approved release only

Run the production build from a clean checkout with no `.dev.vars*` or `.env*` containing preview values. Keep `PROD_SECRETS_FILE` as an operator-protected JSON file outside the repository, with `OWNER_EMAIL` and `ADMIN_ACCESS_KEY` set to production values. Unset any development `OWNER_EMAIL`, `OWNER_NAME` or `ADMIN_ACCESS_KEY` exported into the deploying process. Wrangler keeps existing secrets omitted from this file. Review configured secret names with `npx wrangler secret list --config "$PROD_CONFIG"` and resolve any stale test or courier credentials in the approved window.

Pause commerce writes for the cutover, take a fresh export and bookmark, and repeat the staging checks. Apply the migration using the verified production config, then deploy the tested bundle. Keep payment and courier settings disabled unless already configured and verified. Restore traffic and run a merchant-authorized COD smoke test. Allocate individual products only after the new Worker is serving all commerce routes. Migration 0009 adds optional campaign images. In Store Setup and Marketing, verify the merchant-owned desktop banner, mobile crop and published offers on the live catalog. Preview artwork and test products belong only in the isolated preview database.

```sh
test -f "${PROD_CONFIG:?Set the verified production Wrangler config}" || exit 1
test -f "${PROD_SECRETS_FILE:?Set the production secrets file}" || exit 1
unset ADMIN_ACCESS_KEY OWNER_EMAIL OWNER_NAME
npx wrangler d1 migrations list DB --config "$PROD_CONFIG" --remote
npx wrangler d1 migrations apply DB --config "$PROD_CONFIG" --remote
npx wrangler d1 execute DB --config "$PROD_CONFIG" --remote --file scripts/check-d1-release.sql
npx opennextjs-cloudflare build --config "$PROD_CONFIG"
npx wrangler deploy --dry-run --config "$PROD_CONFIG"
npx wrangler deploy --config "$PROD_CONFIG" --secrets-file "$PROD_SECRETS_FILE"
```

### Incident rollback

The pre-variant Worker cannot sell tracked variants because its checkout does not attach a variant ID. If any variant has been activated or any item return exists, keep the additive schema and roll forward to a compatible Worker. The rollback-line migration assigns stable IDs to new pooled order lines created by a compatible older Worker. If the previous Worker is compatible with the current data, record and confirm its version UUID and roll back only the Worker.

```sh
npx wrangler deployments list --config "$PROD_CONFIG" --name "$PROD_WORKER"
npx wrangler rollback "$VERIFIED_COMPATIBLE_WORKER_VERSION" --config "$PROD_CONFIG" --name "$PROD_WORKER"
```

A D1 point-in-time restore replaces current data. Use it only with explicit incident approval after pausing all commerce writes, exporting the current state, and preparing to reconcile every newer order, refund, purchase and stock movement from the export. Run the restore in staging first. Re-verify the target ID immediately before the production restore.

```sh
npx wrangler d1 time-travel restore DB --config "$PROD_CONFIG" --bookmark "$APPROVED_D1_BOOKMARK"
```

## Marketing tracking launch checks

- [ ] Apply migration 0010 before deploying the Worker. It adds a nullable order analytics snapshot and preserves historical orders.
- [ ] Rehearse the [tracking setup](marketing-tracking.md) with the owner, including Tag Assistant, consent, the admin exclusion, and purchase deduplication.
- [ ] Keep Meta CAPI disabled until the merchant provides Worker secrets and verifies browser/server deduplication.
