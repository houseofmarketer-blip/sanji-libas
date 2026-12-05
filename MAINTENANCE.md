# Sanji Libas maintenance and disaster recovery

Use this guide with Git, VS Code, Node.js, Wrangler and the GitHub and Cloudflare dashboards. Day-to-day maintenance and recovery work without a ChatGPT or Codex subscription.

## 1. Record ownership

Keep a private handover record in the business password manager. Include the GitHub source and private operations repositories, Cloudflare account ID, live and staging Worker names and D1 UUIDs, last healthy Worker version, registrar and renewal date, GTM and courier owners, backup key locations and incident contacts. Give two designated people independent recovery access. Enable MFA, keep separate named accounts, and store recovery codes separately. Keep external copies of the source, DNS export, original product/banner assets and GTM container export. The D1 export includes D1-backed media and settings. External image files, Worker secrets, domain ownership and the GTM container itself need separate copies.

## 2. Develop locally with VS Code

Install Git, VS Code, Node.js 22 LTS, Python 3, Bash and age. The commands below are for Linux or WSL. On Windows, install Ubuntu in WSL and the VS Code WSL extension. Run `sudo apt-get update && sudo apt-get install -y age python3 curl openssl` on Ubuntu.

```bash
git clone https://github.com/houseofmarketer-blip/sanji-libas.git
cd sanji-libas
git switch main
npm ci
code .
```

In VS Code open **Terminal → New Terminal**. Use only synthetic data and a local-only admin key.

```bash
umask 077
test -e .dev.vars || (set -o noclobber; printf 'OWNER_EMAIL=owner@example.test\nADMIN_ACCESS_KEY=%s\n' "$(openssl rand -hex 32)" > .dev.vars)
npx wrangler d1 migrations apply DB --local
npm run dev
```

Open `http://localhost:3000/` and `http://localhost:3000/admin`. Read the local credentials from `.dev.vars` in your private editor. The app ignores local secrets and `.wrangler/` state in Git. For debugging use **Run and Debug → JavaScript Debug Terminal** and run the dev server there, or open browser DevTools. Start a new Git branch for code changes. See the [developer source map](docs/architecture.md) to find the code that owns a feature.

For a release-shaped test, stop the dev server with **Ctrl+C** and run `npm run preview`. In another terminal:

```bash
export TEST_BASE_URL=http://localhost:8787
export TEST_OWNER_EMAIL="$(sed -n 's/^OWNER_EMAIL=//p' .dev.vars)"
export TEST_ADMIN_KEY="$(sed -n 's/^ADMIN_ACCESS_KEY=//p' .dev.vars)"
scripts/check-health.sh "$TEST_BASE_URL"
npm test
npx playwright install --with-deps chromium
npm run test:browser
sleep 60
npm run test:admin
unset TEST_OWNER_EMAIL TEST_ADMIN_KEY TEST_BASE_URL
```

Use the port printed by Wrangler if different. Browser tests write only to a loopback Worker. The pause lets the local one-minute checkout limit reset between suites. Use a separate staging Worker and D1 for production-like tests.

## 3. Admin changes without deploying

Sign in at `/admin`. Check changes on a fresh storefront tab in desktop and mobile widths.

| Change | Admin steps |
| --- | --- |
| Homepage banners | **Website Customization → Store Setup**. Select the desktop banner image URL, mobile image URL, title or copy, set the value and save each setting. Use HTTPS. |
| Products and photos | **Products → All Products**. Create a draft, set price and SKU, upload cover/gallery photos at least 500 × 500 pixels, preview, then publish. Use **Inventory** for size/color allocation and stock changes. |
| Offers and discounts | **Marketing & SEO → Marketing**. Set a unique slug, collection, optional HTTPS photo and **Published**, then save. Configure actual checkout discounts and expiration under **Offers & Coupons → Coupons**. |
| Delivery charges | **Website Customization → Store Setup**. Save the Inside Dhaka and Outside Dhaka fees in BDT. Set the fallback for manual or legacy flows. Requote both zones. |
| GTM | **Marketing & SEO → Marketing & Tracking**, as owner. Enter the container ID, enable it, and save. Verify the published container with consent and Tag Assistant. Manage vendor tags inside GTM. |
| Staff access | **Settings → Organization**, as owner. Issue separate keys, share through the business password manager and revoke when staff leave. |

See the [operations guide](docs/operations.md) for orders, fulfillment, returns, finance and inventory. See the [tracking setup](docs/marketing-tracking.md) for GTM and optional Meta CAPI.

## 4. Set up private GitHub operations once

The [source repository](https://github.com/houseofmarketer-blip/sanji-libas) is public. The backup and deployment workflows require a private repository. Keep the public source for code review and CI, then mirror approved commits to a standalone private operations repository. This uses GitHub Free features. Alternatively, the owner can elect to use a private source repository.

1. In GitHub choose **+ → New repository**. Create a **Private** business-owned repository, such as `sanji-libas-ops`, without a README. Grant write access only to approved release operators. Where plan features allow, configure **Settings → Branches / Rules → Rulesets**. Require approval for the exact release SHA and record it in the private operations record. The workflow confirmation prompt is an operator check.
2. After review and merge, push the verified commit to that private repository. Replace `YOUR_BUSINESS` once. Verify the remote before using it again.

```bash
git remote add ops https://github.com/YOUR_BUSINESS/sanji-libas-ops.git
git remote get-url ops
git fetch origin main
git log -1 --oneline origin/main
# Confirm the SHA is the approved release.
git push ops origin/main:refs/heads/main
```

3. In Cloudflare open **Workers & Pages → production Worker → Settings → Bindings** and **Domains & Routes**. Dashboard labels may vary by account layout. Confirm the Worker name and existing custom domain. Under **Storage & databases → D1 → production database**, confirm the `DB` binding UUID and Cloudflare account.
4. Under **My Profile → API Tokens → Create Token → Create Custom Token**, create separate scoped tokens. Give the export token **D1 Edit** for initiating exports. Give the deployment token **Workers Scripts Edit** and **D1 Edit**, and the Worker route/custom domain permissions required for the Sanji Libas zone. Avoid broad billing or DNS rights. Record expiration and verify the target on every release.
5. In the private repository open **Settings → Secrets and variables → Actions** and add the following.

| Kind | Name | Value |
| --- | --- | --- |
| Variable | `CLOUDFLARE_ACCOUNT_ID` | Verified account ID |
| Variable | `CF_WORKER_NAME` | Existing production Worker |
| Variable | `CF_D1_DATABASE_ID` | Verified live D1 UUID |
| Variable | `D1_BACKUP_RECIPIENT` | Public `age1…` recipient from section 5 |
| Variable | `D1_BACKUP_RETENTION_DAYS` | Optional artifact retention days. Use a whole number from 7 to 30 that fits your GitHub limits. |
| Variable | `D1_BACKUPS_ENABLED` | `true` after the initial rehearsal |
| Variable | `PRODUCTION_MONITORING_ENABLED` | `true` after the health check succeeds on production |
| Secret | `CF_BACKUP_TOKEN` | Scoped D1 backup token |
| Secret | `CF_DEPLOY_TOKEN` | Scoped deployment token |

Repository secrets work with GitHub Free. Where the plan supports required reviewers for private environments, move the deployment token to a protected **production** environment and add that environment to the deployment job. Keep the private age key offline.

## 5. Back up and retain D1 securely

The workflow exports daily at **03:17 Dhaka time**, compresses and encrypts with age before upload and retains encrypted artifacts and SHA-256 checksums for **30 days** by default. The backup interval aims for roughly one day of data coverage between snapshots. Reconcile any later orders and stock movements before reopening. The hosted runner has only the public recipient. Its temporary plaintext export stays in a private scratch directory and is removed by the script. An export can temporarily occupy the database. Keep scheduled exports in an off-peak window.

### Create the backup key

On a trusted machine, choose an existing encrypted folder outside the repository.

```bash
umask 077
read -rp 'Existing private encrypted operations directory: ' SECURE_DIR
test -d "$SECURE_DIR" || exit 1
age-keygen -o "$SECURE_DIR/sanji-backup.agekey"
age-keygen -y "$SECURE_DIR/sanji-backup.agekey"
```

Put only the printed public recipient in GitHub. Verify there are two independently protected copies of the private key. Keep old keys until their backups expire, and test a new recipient/key pair before rotation.

### Start scheduled backups

1. In the **private** repo select **Actions → Encrypted D1 backup → Run workflow** on the default branch. Download the successful run's `d1-encrypted-…` artifact from **Artifacts** to encrypted storage. Extract it and run `sha256sum -c SHA256SUMS` there. Rehearse a restore using section 6.
2. Set `D1_BACKUPS_ENABLED=true`. Subscribe under **GitHub profile → Settings → Notifications → Actions** and verify failure notifications. If the newest successful backup is older than **36 hours**, contact the owner and run a manual export. GitHub schedules are best-effort and can be delayed.
3. Copy one encrypted backup monthly to independent business-controlled storage. Keep up to **12 monthly copies**, subject to the owner's privacy retention policy. Delete expired copies and record the archive, verification date and operator. Treat any decrypted exports and staging copies as customer data.
4. Export independent configuration backups periodically. In **GTM → Admin → Export Container**, save the published container to encrypted storage. Export DNS and save Worker secret values in the business password manager, with separately owned backups and recovery access.

### Make a manual encrypted backup

From the repository root, with `SECURE_DIR` from above, compare the generated configuration against the live dashboard on every use.

```bash
npx wrangler login
npx wrangler whoami
read -rp 'Production Worker name: ' CF_WORKER_NAME
read -rp 'Production D1 UUID: ' CF_D1_DATABASE_ID
export CF_WORKER_NAME CF_D1_DATABASE_ID
node scripts/production-config.mjs
export PROD_CONFIG=.wrangler-production.json
npx wrangler d1 info DB --config "$PROD_CONFIG"
D1_BACKUP_RECIPIENT="$(age-keygen -y "$SECURE_DIR/sanji-backup.agekey")"
export D1_BACKUP_RECIPIENT
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
archive="$SECURE_DIR/sanji-$stamp.sql.gz.age"
scripts/d1-backup.sh --remote "$PROD_CONFIG" DB "$archive"
(cd "$SECURE_DIR" && sha256sum "sanji-$stamp.sql.gz.age" > "sanji-$stamp.sha256")
npx wrangler d1 time-travel info DB --config "$PROD_CONFIG" --json > "$SECURE_DIR/sanji-$stamp.bookmark.json"
```

The generator refuses to overwrite an existing file. Inspect an existing generated config and move it aside before generating a changed target. For a manual synthetic backup, use `scripts/d1-backup.sh --local wrangler.jsonc DB "$archive"`. Avoid shell tracing and use a private encrypted temporary directory via `TMPDIR` on workstations handling customer data.

## 6. Restore and verify

### Synthetic drill

Run `scripts/d1-recovery-drill.sh` from the repo root. It creates two temporary local D1 instances, applies all migrations, seeds synthetic product, order and settings rows, then backs up, decrypts and restores. It reconciles migration history, totals, stock and settings, and rejects the wrong key, a truncated archive and a populated target. Run it after backup or schema changes and quarterly.

### Restore an archive to a new staging database

1. Obtain owner approval to handle production data. Under **Storage & databases → D1 → Create database**, create an empty database such as `sanji-libas-restore-YYYYMMDD`. Keep it unbound to public services. Note its UUID. Do not reuse the production DB.
2. In the private backup directory run `sha256sum -c SHA256SUMS` or use the matching manual checksum file. From the repo root, create the ignored recovery config and verify the two UUIDs.

```bash
read -rp 'Verified live D1 UUID: ' CF_D1_DATABASE_ID
read -rp 'New empty staging D1 UUID: ' RESTORE_TARGET_D1_ID
export CF_D1_DATABASE_ID RESTORE_TARGET_D1_ID
node --input-type=module <<'JS'
import { writeFileSync } from 'node:fs';
writeFileSync('.wrangler-restore.json', JSON.stringify({
  name: 'sanji-libas-restore',
  d1_databases: [{ binding: 'DB', database_id: process.env.RESTORE_TARGET_D1_ID, migrations_dir: 'migrations' }],
}, null, 2), { flag: 'wx', mode: 0o600 });
JS
export STAGING_CONFIG=.wrangler-restore.json
npx wrangler d1 info DB --config "$STAGING_CONFIG"
read -rp 'Absolute path to the verified .sql.gz.age backup: ' archive
ALLOW_EMPTY_REMOTE_RESTORE=yes scripts/d1-restore.sh --remote "$STAGING_CONFIG" "$archive" "$SECURE_DIR/sanji-backup.agekey"
npx wrangler d1 migrations list DB --config "$STAGING_CONFIG" --remote
npx wrangler d1 migrations apply DB --config "$STAGING_CONFIG" --remote
scripts/d1-check.sh --remote "$STAGING_CONFIG"
```

3. Compare order, product, media, refund and payment counts and totals against the backup baseline. Run the following counts against staging. Record the duration and differences.

```bash
npx wrangler d1 execute DB --config "$STAGING_CONFIG" --remote --command 'SELECT (SELECT COUNT(*) FROM products) AS products,(SELECT COUNT(*) FROM orders) AS orders,(SELECT COUNT(*) FROM order_items) AS lines,(SELECT COALESCE(SUM(total),0) FROM orders) AS total,(SELECT COUNT(*) FROM item_returns) AS returns;'
```

4. If testing the restored storefront, use a separate access-restricted Worker and disable production GTM, Meta CAPI and courier credentials before making requests. Use a sanitized copy for order or refund tests. Check a catalog read, images, checkout quotes, tracking and admin. Delete temporary test copies when approved.
5. To replace a damaged live DB, freeze writes, preserve the old DB and reconcile all transactions newer than the backup. Only then deploy the approved Worker binding to the verified replacement ID and update the private workflow variable. Keep the old DB until the owner signs off.

## 7. Deploy, freeze writes and roll back

1. Obtain the owner's approval for the exact SHA and maintenance window. Verify CI, staging migrations and checkout. Keep migrations additive where possible and never edit an applied migration. In **Cloudflare → Workers & Pages → Worker → Deployments**, record the healthy version UUID.
2. Confirm the actual D1 binding and routes. The generated config manages the existing `www.sanjilibas.com` custom domain and disables public `workers.dev` and preview URLs. If the Worker already serves other routes, review how to retain them before adopting the workflow. For a new store, provision the Worker, D1 and secrets explicitly. The workflow assumes an existing Worker with deployment history. If Workers Builds is already connected to GitHub, review **Worker → Settings → Builds → Branch control**. Before adopting this manual deployment path, disable automatic production deployments there or disconnect the production Git integration with the owner's approval. Keep preview builds only if their bindings and credentials are isolated. This prevents a later push to the source branch from releasing around the approval workflow.
3. Pause staff, POS, courier and other jobs that write to D1 when a freeze is required. On the Cloudflare zone check **Security → WAF / Security rules → Custom rules** and add a temporary **Block** rule. Include any additional public host that can accept writes and disable preview endpoints that bypass the rule. Check the block and record its name.

```text
(http.host eq "www.sanjilibas.com" and not http.request.method in {"GET" "HEAD" "OPTIONS"})
```

4. In the private GitHub repo select **Actions → Approved production deployment → Run workflow**. Choose the default branch at the approved SHA and enter `www.sanjilibas.com` and the full approved SHA. The job builds and dry-runs, saves an encrypted pre-release export, records the existing Worker deployment history and D1 bookmark, applies migrations, checks D1 integrity, deploys and verifies health. Deploy is manual and serialized with scheduled backups. Coordinate CLI changes separately.
5. Check storefront, catalog images, shipping quotes and admin access. For checks requiring POST, run them in staging until the freeze is lifted. Remove only the temporary rule and run an owner-approved COD smoke test. Record the commit, Worker UUID, backup and changes in the private operations record. If a step fails after migrations, assess compatibility and keep writes paused as appropriate.

### Roll back application code first

Rolling back the Worker preserves the current database. Pick a release compatible with live D1. Versions before variant checkout cannot safely operate once tracked variants or item returns exist. Keep the additive schema and roll forward to a compatible fix if needed.

```bash
npx wrangler deployments list --config "$PROD_CONFIG" --name "$CF_WORKER_NAME"
read -rp 'Approved compatible Worker version UUID: ' VERSION_ID
npx wrangler rollback "$VERSION_ID" --config "$PROD_CONFIG" --name "$CF_WORKER_NAME"
scripts/check-health.sh https://www.sanjilibas.com
```

The dashboard equivalent is **Workers & Pages → Worker → Deployments / Versions → select version → Rollback / Deploy**. If the old Worker predates `/api/health`, check home and verify D1 through a catalog read. Check checkout quotes, order data and logs before reopening. To rehearse, use a staging Worker and synthetic DB, deploy two compatible versions, record the first UUID, run a synthetic checkout on the second, roll back to the first and confirm the order survives and the previous UI is served.

### Rewind D1 only for an approved data incident

Time Travel replaces current data and can discard orders, payments and stock changes after the restore point. Check **Storage & databases → D1 → database → Time Travel** for its available interval. Obtain incident approval and rehearse on staging. Record a staging bookmark, add a synthetic order, save a fresh staging backup, then rewind to the staging bookmark. Verify the order disappears and remains recoverable from the newer archive. A bookmark belongs to its original database. Freeze writes. Export the current state with section 5 and save its bookmark and the incident timestamp. Gather post-bookmark orders, refunds, courier collections, purchases and stock movements for reconciliation. Prefer a new staging DB restored from an encrypted export when the current state must be preserved.

```bash
npx wrangler d1 time-travel info DB --config "$PROD_CONFIG"
read -rp 'Owner-approved D1 bookmark: ' APPROVED_D1_BOOKMARK
npx wrangler d1 time-travel restore DB --config "$PROD_CONFIG" --bookmark "$APPROVED_D1_BOOKMARK"
scripts/d1-check.sh --remote "$PROD_CONFIG"
```

Reapply verified missing migrations if the restored point predates them, then reconcile all later transactions using existing order and courier references. Confirm stock, refunds, tracking and the live binding before reopening. Never import a full SQL export over a populated database.

## 8. Monitor health, errors and free-tier usage

- **Website and database.** Run `scripts/check-health.sh https://www.sanjilibas.com` from a separate connection. The public `/api/health` response is an uncached status from a small database read and contains no customer information. In GitHub use **Actions → Storefront health → Run workflow** before setting `PRODUCTION_MONITORING_ENABLED=true`. It runs hourly at minute 43. Subscribe to Actions failure notifications and review missed runs. This does not provide guaranteed alert delivery during GitHub outages.
- **Cloudflare errors.** Open **Workers & Pages → Worker → Metrics / Analytics** for error rate, latency, CPU and requests. Use **Observability → Logs / Live logs** for short incident investigations, or `npx wrangler tail --config "$PROD_CONFIG" --status error`. If persistent logging is enabled, start with sampling and review plan limits. Keep request bodies, cookies, secrets and customer details out of logs.
- **D1 quota.** Open **Storage & databases → D1 → database → Metrics / Analytics**. Review rows read/written, query failures and database storage. Under the account's **Notifications → Add**, enable relevant alerts offered on the plan. Use a manual weekly review when quota alerts are unavailable. Investigate at 70% of a daily or storage limit and make a mitigation plan by 85%.
- **GitHub quota.** Open account or organization **Settings → Billing and licensing → Usage**. If approaching included private minutes or artifact storage, reduce monitoring frequency, shorten artifact retention if necessary and prune expired artifacts. Check the size of the first backup multiplied by retention days against the included storage. Keep daily backups and an independent monthly copy.

Workers Free currently lists **100,000 requests/day** and **10 ms CPU per HTTP request**. D1 Free lists **5 million rows read/day**, **100,000 rows written/day**, **5 GB per account** and **7 days of Time Travel**. Per-database and import limits apply. Review the [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) before a large sale or data import.

Keep static files on Cloudflare Assets. Resize photos and use compressed WebP/AVIF where practical. Use bounded, indexed queries and measure with `EXPLAIN QUERY PLAN` on synthetic staging data before adding indexes. Inspect catalog and image traffic before increasing backup or monitoring cadence. Cache eligible public content only when freshness and consent behavior permit. Exclude orders, accounts, admin, checkout, consent-dependent HTML and status endpoints from shared cache rules.

## 9. Manage secrets, domain renewal and updates

### Secrets

- Put only local credentials in ignored `.dev.vars`. Check with `git check-ignore .dev.vars`. Use **Workers & Pages → Worker → Settings → Variables and Secrets → Add → Secret** for production `OWNER_EMAIL` and `ADMIN_ACCESS_KEY`. Optional names include `OWNER_NAME`, `STEADFAST_API_KEY`, `STEADFAST_SECRET_KEY` and the Meta CAPI secrets in the tracking guide.
- List names with `npx wrangler secret list --config "$PROD_CONFIG"`. Update a value with `npx wrangler secret put ADMIN_ACCESS_KEY --config "$PROD_CONFIG"` and enter it at the prompt. Plan the associated Worker version change, use a high-entropy key and verify a new login.
- Use separate production/staging credentials. Rotate a leaked value at its provider first, revoke access or sessions, then inspect access logs, Git history and artifacts. Deleting a committed value does not revoke it. Rotate Actions tokens before expiry and verify another manual backup after rotation. Never paste keys or raw exports into tickets, logs or chats.

### Domain renewal

1. In the registrar account, find `sanjilibas.com` and record the renewal date. Add calendar reminders **60, 30 and 7 days** before expiration. Enable auto-renew, verify the payment method and recovery email, and keep transfer lock enabled.
2. If registered with Cloudflare, use **Domain Registration → Manage Domains → sanjilibas.com → Auto Renew / Renew**. If hosted in Cloudflare DNS but registered elsewhere, renew with that registrar. Cloudflare DNS alone does not renew a domain.
3. Confirm the new expiration at the registrar, verify **sanjilibas.com → DNS → Records** and **SSL/TLS → Overview / Edge Certificates**, then run the health check. Use **DNS → Records → Import and Export → Export** to keep a private recovery copy. Preserve the nameservers and mail records before changing a registration or DNS provider.

### Maintenance schedule

| When | Checks |
| --- | --- |
| Weekly | Latest backup, health runs, error rate, D1/Worker usage, failed checkouts and access exceptions |
| Monthly | Archive an encrypted backup off-platform, review Dependabot and run `npm outdated`, `npm audit --omit=dev` and `npm audit`. Review token expiry, quota and renewal reminders. |
| Quarterly | Recovery drill, staging archive restore and Worker rollback exercise. Verify both private key copies and second operator access. |
| Before releases | CI, integration and browser workflows, staging migration, owner approval and healthy version record |
| After a security alert | Assess advisory, rotate affected credentials, apply the narrow compatible update, test and ship through the approved workflow |

Review lockfile, action pin, compatibility date and migration changes before merging. Avoid blanket `npm audit fix --force`. Keep Node LTS, Wrangler and OpenNext upgrades in reviewable branches. Review **GitHub → Security → Dependabot alerts** for relevant advisories.

## 10. Troubleshoot and hand over

| Symptom | Checks |
| --- | --- |
| Local admin 401 / setup incomplete | Confirm local `.dev.vars`, owner email, key length of at least 24, local migrations and restarted Worker. |
| Admin 403 | Verify staff role and same-origin request. Use `localhost` consistently for browser QA. |
| Checkout 409 | Requote price, coupon and stock. Check actual size/color availability, shipping tier and coupon eligibility. Use the existing pending-order retry. |
| 429 in local QA | Let the one-minute checkout window reset and rerun. In production inspect traffic and failures before changing limits. |
| 500/503 or health red | Check platform status, live logs, D1 binding, migrations, quota and recent deployment. Consider a compatible Worker rollback. |
| 404 / TLS error | Check Worker custom domain, proxied DNS and certificate status. Restart a rebuilt local preview when asset hashes change. |
| Backup missing | Check private repo flags, token, quota and Actions status. Take a manual encrypted backup and verify restoration. |
| Restore fails | Verify checksum, private key, target UUID and empty target. Preserve the source and archive. Replace only the incomplete staging target before retrying. |
| Migration fails | Inspect staged schema and migration, keep writes paused as needed and prepare a reviewed corrective migration. Do not edit D1 migration tracking rows. |
| Tracking missing | Check owner toggle, ID, consent and published GTM triggers. Use Tag Assistant and the confirmed order transaction ID. |
| Images missing | Check D1 media through the active binding and external image hosting separately. Restore original vendor assets if needed. |

The outgoing developer should watch a second operator clone and run the app, publish a synthetic product, edit a banner/delivery fee, verify an encrypted backup, restore it to staging, identify production targets and explain write-freeze and rollback. Record the successful rehearsal and give the business ownership of the accounts, code, domains, keys and archives. Retain the [source map](docs/architecture.md), [release runbook](docs/release.md), [launch audit](docs/launch-audit.md) and merchant guides with this handover.

## Cloudflare branch previews

Cloudflare Workers Builds reads `previews.d1_databases` from `wrangler.jsonc` for branch previews. The top-level `DB` binding serves the production configuration. The preview's `<REPLACE_ME>` value deliberately stops deployment until the account has a separate staging database.

1. In Cloudflare open **Storage & databases → D1 SQL Database → Create database**. Create `sanji-libas-staging` in the same account as the Worker, or select the existing, dedicated staging database. Copy its **Database ID** from the database overview. The UUID is a resource identifier. Keep tokens and customer records private.
2. Verify the ID differs from the live database. Update only `previews.d1_databases[0].database_id` in `wrangler.jsonc`, and update its `database_name` if the existing staging database uses a different name.
3. From the repo root, use an authenticated staging operator account and generate a migration config containing only the staging database. Move any previous generated file aside first. Check the target before applying migrations. Use synthetic data in branch previews.

```bash
node scripts/preview-migrations-config.mjs
npx wrangler d1 info PREVIEW_DB --config .wrangler-preview-migrations.json
npx wrangler d1 migrations apply PREVIEW_DB --config .wrangler-preview-migrations.json --remote
```

4. Push the staging binding to the PR branch and review the Cloudflare Workers Builds result. Keep the branch command on `wrangler preview`. It uses the `previews` bindings. Any preview admin credentials belong in Preview secrets.
