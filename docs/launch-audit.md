# Sanji Libas launch audit

## Local verification

| Area | Evidence |
| --- | --- |
| Admin navigation | Chromium signs in, opens all 24 database-backed modules, checks profile and search, and collapses the sidebar on a 390 px viewport. |
| Catalog | Chromium exercises product edit, draft, archive, restore, publishing, gallery add/remove and zoom, SEO suggestion, and the storefront video link. |
| Admin write controls | The audit exercises categories, brands, sizes, variant allocation and adjustments, suppliers, purchase receipts, manual COD and POS, manual shipments, partial and whole-order returns, review moderation, coupons, campaigns, customer groups, store settings, ledger and transfers, and staff-key issuance and revocation. |
| Forms and filters | The audit exercises dashboard dates, menu and record search, order/channel/status filters, pagination, invoice print action, and order/ledger CSV downloads. |
| Checkout and tracking | Chromium verifies desktop and mobile layouts, unavailable variants, Dhaka delivery pricing, percentage coupons, COD, recovery from an interrupted submit, order tracking and item refunds. |
| Data integrity | Node tests cover legacy records and checkout retries, role revocation, variant purchases and refunds, coupon races, and analytics consent. Wrangler rehearses fresh migrations and a restore from a populated local export. |
| Packaging | Next.js/OpenNext builds and Wrangler dry run use the checked-in production configuration. Owner settings come from Worker secrets and the checked-in code supplies no fallback owner identity. |

The suites exercise the controls and lifecycles above. Merchant-provided courier responses, real printing, live provider callbacks, merchant analytics destinations, and production traffic are outside local verification. Merchant approval and staging are required for those checks. Online payment controls remain unavailable.

## Go/no-go checklist

- [ ] Review and approve the exact draft PR head. Repeat the test suite when the head changes.
- [ ] Verify Cloudflare account access, the existing Worker, staging and production D1 binding IDs, and the production domain/TLS. Keep staging isolated from production.
- [ ] Confirm owner email and newly generated production owner key. Check that no preview secret or courier test secret exists in production. Confirm staff roles before issuing keys.
- [ ] Export production D1, record the Time Travel bookmark and Worker version, verify the checksum, and rehearse import and all pending migrations with a fresh, restricted staging copy.
- [ ] Compare row counts and money totals. Require an empty foreign-key check and zero violations from the release SQL. Verify variant totals, item refund ledger entries and representative old orders.
- [ ] Verify actual store policies, published catalog, delivery fees, customer support/WhatsApp, local currency/timezone and available stock. Assign existing pooled stock using a physical count.
- [ ] Run the staging web/admin smoke test on mobile and desktop, including archive/restore, sale stock checks, COD receipt, tracking and payment collection, and item refund/stock reconciliation.
- [ ] Keep bKash, other online payments and Steadfast booking disabled unless credentials and approved staging transactions are verified. Verify browser analytics consent and destination setup before enabling tags.
- [ ] Confirm a downtime/rollback owner, approved window, write pause, current backup, release and communication plan. Keep the last compatible Worker version.
- [ ] Apply the migrations and deploy only after approval. Confirm the custom domain, TLS, sitemap, robots rules, navigation, COD and the admin role boundaries on the production target.
- [ ] Review Worker errors, order and inventory changes, and ledger records during the first sales. If an issue occurs, follow the runbook before attempting a Worker rollback or database restore.

Use the [deployment and recovery runbook](release.md) for ordered commands and credential handling.
