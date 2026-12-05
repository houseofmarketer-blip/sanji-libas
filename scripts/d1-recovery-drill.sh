#!/usr/bin/env bash
# Exercise the production backup and restore scripts against synthetic local D1 databases.
set -euo pipefail
umask 077
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
export WRANGLER_LOG_PATH="$scratch/wrangler.log"
for db in source target; do
  mkdir "$scratch/$db"
  printf '%s\n' '{"name":"recovery-drill","d1_databases":[{"binding":"DB","database_id":"00000000-0000-4000-8000-000000000001","migrations_dir":"migrations"}]}' >"$scratch/$db/wrangler.json"
done
source_config="$scratch/source/wrangler.json"
target_config="$scratch/target/wrangler.json"
cp -R migrations "$scratch/source/"
cp -R migrations "$scratch/target/"
npx --no-install wrangler d1 migrations apply DB --local --config "$source_config" >/dev/null
npx --no-install wrangler d1 execute DB --local --config "$source_config" --command "
INSERT INTO products(id,name,\"group\",category,price,stock,active) VALUES(731,'Recovery drill product','Women','Three Piece',1500,4,1);
INSERT INTO orders(id,customer_name,phone,address,total) VALUES('DRILL-ORDER','Synthetic buyer','01000000000','Synthetic address',1500);
INSERT INTO order_items(order_id,product_id,size,quantity,unit_price) VALUES('DRILL-ORDER',731,'M',1,1500);
INSERT INTO store_settings(key,value) VALUES('gtm_id','GTM-DRILL123');
" >/dev/null
age-keygen -o "$scratch/drill.agekey" 2>/dev/null
export D1_BACKUP_RECIPIENT
D1_BACKUP_RECIPIENT=$(age-keygen -y "$scratch/drill.agekey")
scripts/d1-backup.sh --local "$source_config" DB "$scratch/drill.sql.gz.age"
grep -q '^age-encryption.org/v1$' "$scratch/drill.sql.gz.age"
# The remote guard must reject the live UUID before contacting Cloudflare.
if ALLOW_EMPTY_REMOTE_RESTORE=yes \
    CF_D1_DATABASE_ID=00000000-0000-4000-8000-000000000001 \
    RESTORE_TARGET_D1_ID=00000000-0000-4000-8000-000000000001 \
    scripts/d1-restore.sh --remote "$target_config" "$scratch/drill.sql.gz.age" "$scratch/drill.agekey" >"$scratch/negative.log" 2>&1; then
  echo 'Restore unexpectedly accepted the live UUID.' >&2
  exit 1
fi
grep -q 'Check the staging and production D1 UUIDs' "$scratch/negative.log"

age-keygen -o "$scratch/wrong.agekey" 2>/dev/null
if scripts/d1-restore.sh --local "$target_config" "$scratch/drill.sql.gz.age" "$scratch/wrong.agekey" >"$scratch/negative.log" 2>&1; then
  echo 'Restore unexpectedly accepted the wrong key.' >&2
  exit 1
fi
cp "$scratch/drill.sql.gz.age" "$scratch/corrupt.sql.gz.age"
truncate -s -1 "$scratch/corrupt.sql.gz.age"
if scripts/d1-restore.sh --local "$target_config" "$scratch/corrupt.sql.gz.age" "$scratch/drill.agekey" >"$scratch/negative.log" 2>&1; then
  echo 'Restore unexpectedly accepted a corrupt archive.' >&2
  exit 1
fi
scripts/d1-restore.sh --local "$target_config" "$scratch/drill.sql.gz.age" "$scratch/drill.agekey"
scripts/d1-check.sh --local "$target_config"
if scripts/d1-restore.sh --local "$target_config" "$scratch/drill.sql.gz.age" "$scratch/drill.agekey" >"$scratch/negative.log" 2>&1; then
  echo 'Restore unexpectedly accepted a populated database.' >&2
  exit 1
fi
grep -q 'Target must be an empty D1 database' "$scratch/negative.log"
query="SELECT (SELECT COUNT(*) FROM d1_migrations) AS migrations,(SELECT COUNT(*) FROM orders) AS orders,(SELECT SUM(total) FROM orders) AS order_total,(SELECT stock FROM products WHERE id=731) AS stock,(SELECT value FROM store_settings WHERE key='gtm_id') AS storefront_setting"
for db in source target; do
  npx --no-install wrangler d1 execute DB --local --config "$scratch/$db/wrangler.json" \
    --command "$query" --json >"$scratch/$db/results.json" 2>"$scratch/diagnostics"
done
node --input-type=module - "$scratch" <<'JS'
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
const root = process.argv[2];
const result = (db) => JSON.parse(readFileSync(root + '/' + db + '/results.json', 'utf8'))[0].results;
assert.deepEqual(result('source'), result('target'));
assert.deepEqual(result('target'), [{
  migrations: readdirSync('migrations').filter((name) => name.endsWith('.sql')).length,
  orders: 1, order_total: 1500, stock: 4, storefront_setting: 'GTM-DRILL123',
}]);
JS
echo 'Recovery drill passed, including wrong key, corrupt archive, populated target refusal, migration history and synthetic record reconciliation.'
