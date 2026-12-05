import { readFileSync, writeFileSync } from 'node:fs';

const name = process.env.CF_WORKER_NAME;
const databaseId = process.env.CF_D1_DATABASE_ID;
const domain = 'www.sanjilibas.com';
if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(name ?? '') ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(databaseId ?? '')) {
  throw new Error('Set the verified production Worker name and D1 database UUID.');
}
const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
const bindings = config.d1_databases.filter(({ binding }) => binding === 'DB');
if (bindings.length !== 1) throw new Error('Expected one DB binding.');
bindings[0].database_id = databaseId;
Object.assign(config, {
  name,
  workers_dev: false,
  preview_urls: false,
  routes: [{ pattern: domain, custom_domain: true }],
  keep_vars: true,
});
writeFileSync('.wrangler-production.json', JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
