import { readFileSync, writeFileSync } from 'node:fs';

const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
const preview = config.previews?.d1_databases?.find(({ binding }) => binding === 'DB');
const previewId = preview?.database_id?.toLowerCase();
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

if (!uuid.test(previewId ?? '') ||
    config.d1_databases.some(({ database_id }) => database_id?.toLowerCase() === previewId)) {
  throw new Error('Set a separate staging D1 UUID in wrangler.jsonc previews.d1_databases before applying preview migrations.');
}

writeFileSync('.wrangler-preview-migrations.json', JSON.stringify({
  d1_databases: [{
    binding: 'PREVIEW_DB',
    database_name: preview.database_name,
    database_id: previewId,
    migrations_dir: 'migrations',
  }],
}, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
