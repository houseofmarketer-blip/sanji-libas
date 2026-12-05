#!/usr/bin/env bash
set -euo pipefail
site=${1:-https://www.sanjilibas.com}
site=${site%/}
body=$(curl --silent --show-error --fail --max-time 15 --retry 2 --retry-max-time 40 "$site/api/health")
node --input-type=module - "$body" <<'JS'
const health = JSON.parse(process.argv[2]);
if (health.status !== 'ok') process.exit(1);
JS
curl --silent --show-error --fail --max-time 15 --retry 2 --retry-max-time 40 "$site/" >/dev/null
echo 'Storefront and D1 health checks passed.'
