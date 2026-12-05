#!/usr/bin/env bash
# Export a D1 database and write only encrypted output to the destination.
set -euo pipefail
umask 077
unset WRANGLER_LOG_PATH
export WRANGLER_SEND_METRICS=false

if [[ $# != 4 || ( $1 != --local && $1 != --remote ) ]]; then
  echo 'Usage: scripts/d1-backup.sh --local|--remote CONFIG DB OUTPUT.sql.gz.age' >&2
  exit 2
fi

scope=$1 config=$2 database=$3 output=$4
: "${D1_BACKUP_RECIPIENT:?Set the public age recipient}"
[[ $D1_BACKUP_RECIPIENT =~ ^age1[0-9a-z]+$ ]]
[[ $output == *.sql.gz.age && ! -e $output && -f $config ]]
command -v age >/dev/null

scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
# Keep the export and Wrangler's diagnostics on the private scratch volume.
export WRANGLER_LOG_PATH="$scratch/wrangler.log"
if ! npx --no-install wrangler d1 export "$database" "$scope" --config "$config" \
    --output "$scratch/export.sql" --skip-confirmation >"$scratch/diagnostics" 2>&1; then
  echo 'D1 export failed. Check the account, token permissions, target and platform status.' >&2
  exit 1
fi
test -s "$scratch/export.sql"
gzip -c "$scratch/export.sql" | age --encrypt -r "$D1_BACKUP_RECIPIENT" -o "$scratch/encrypted.age"
# An interrupted copy must not leave a final file that looks like a valid backup.
pending=$(mktemp "${output}.partial.XXXXXX")
trap 'rm -rf -- "$scratch"; rm -f -- "$pending"' EXIT
cp "$scratch/encrypted.age" "$pending"
ln -- "$pending" "$output"
