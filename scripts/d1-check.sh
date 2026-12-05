#!/usr/bin/env bash
set -euo pipefail
if [[ $# != 2 || ( $1 != --local && $1 != --remote ) ]]; then
  echo 'Usage: scripts/d1-check.sh --local|--remote CONFIG' >&2
  exit 2
fi

# Capture diagnostics and foreign-key rows without sending customer data to CI logs.
umask 077
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
if ! WRANGLER_LOG_PATH="$scratch/wrangler.log" npx --no-install wrangler d1 execute DB "$1" \
    --config "$2" --file scripts/check-d1-release.sql --json >"$scratch/results" 2>"$scratch/errors"; then
  echo 'D1 integrity queries failed. Verify the target and migrations.' >&2
  exit 1
fi
node --input-type=module - "$scratch/results" <<'JS'
import { readFileSync } from 'node:fs';
const result = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const checks = [
  'missing_order_line_key',
  'variant_stock_mismatch',
  'order_variant_mismatch',
  'item_return_quantity_mismatch',
  'item_refund_ledger_mismatch',
];
const rows = result.flatMap((query) => query.results ?? []);
if (
  result.some((query) => query.success !== true) ||
  rows.length !== checks.length ||
  checks.some((name) => !rows.some((row) => row.check_name === name && row.violations === 0))
) {
  console.error('D1 integrity check failed. Inspect the results privately.');
  process.exitCode = 1;
} else {
  console.log('D1 foreign keys and all five commerce integrity checks passed.');
}
JS
