#!/usr/bin/env bash
# Import into an empty, separately provisioned D1 database.
set -euo pipefail
umask 077
if [[ $# != 4 || ( $1 != --local && $1 != --remote ) ]]; then
  echo 'Usage: scripts/d1-restore.sh --local|--remote EMPTY_TARGET_CONFIG BACKUP.sql.gz.age AGE_IDENTITY' >&2
  exit 2
fi
scope=$1 config=$2 archive=$3 identity=$4
if [[ $scope == --remote ]]; then
  if [[ ${ALLOW_EMPTY_REMOTE_RESTORE:-} != yes ]]; then
    echo 'Verify the empty staging target, then set ALLOW_EMPTY_REMOTE_RESTORE=yes.' >&2
    exit 2
  fi
  if ! node --input-type=module - "$config" <<'JS'
import { readFileSync } from 'node:fs';
const config = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const live = process.env.CF_D1_DATABASE_ID?.toLowerCase();
const target = process.env.RESTORE_TARGET_D1_ID?.toLowerCase();
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const db = config.d1_databases?.filter(({ binding }) => binding === 'DB');
if (
  !uuid.test(live ?? '') || !uuid.test(target ?? '') || live === target ||
  db?.length !== 1 || db[0].database_id?.toLowerCase() !== target ||
  config.account_id || config.env
) process.exit(1);
JS
  then
    echo 'Restore refused. Check the staging and production D1 UUIDs against the target JSON config.' >&2
    exit 2
  fi
fi
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
export WRANGLER_LOG_PATH="$scratch/wrangler.log"
wrangler() {
  npx --no-install wrangler "$@" 2>>"$scratch/diagnostics"
}
if ! wrangler d1 execute DB "$scope" --config "$config" --json --command \
    "SELECT COUNT(*) AS count FROM sqlite_schema WHERE type IN ('table','view','trigger') AND name NOT GLOB 'sqlite_*' AND name NOT IN ('_cf_KV','_cf_METADATA','_cf_REPLICATION')" \
    >"$scratch/target.json"; then
  echo 'Could not verify the target database. Restore did not start.' >&2
  exit 1
fi
if ! node --input-type=module -e '
  import { readFileSync } from "node:fs";
  const queries = JSON.parse(readFileSync(process.argv[1], "utf8"));
  if (queries.length !== 1 || queries[0].success !== true || queries[0].results?.[0]?.count !== 0) process.exit(1);
' "$scratch/target.json"; then
  echo 'Restore refused. Target must be an empty D1 database.' >&2
  exit 1
fi
age --decrypt -i "$identity" "$archive" | gzip -dc >"$scratch/restore.sql"
if ! python3 scripts/order-d1-export.py "$scratch/restore.sql" "$scratch/ordered.sql" >>"$scratch/diagnostics" 2>&1; then
  echo 'Backup could not be prepared. Restore did not start.' >&2
  exit 1
fi
if ! wrangler d1 execute DB "$scope" --config "$config" --file "$scratch/ordered.sql" >"$scratch/import.log"; then
  echo 'Import failed. Keep the source intact and replace the incomplete target before retrying.' >&2
  exit 1
fi
echo 'D1 import finished. Verify migration history, counts and integrity before routing traffic.'
