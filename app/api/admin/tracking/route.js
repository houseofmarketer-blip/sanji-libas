import { authorize, problem } from '../../../../lib/admin';
import {
  readTracking,
  validContainer,
} from '../../../../lib/tracking-settings';

async function owner(req) {
  const auth = await authorize(req);
  return (
    auth.error ||
    (auth.identity.role !== 'owner' ? problem('Access denied', 403) : auth.db)
  );
}

function response(settings) {
  return Response.json(settings, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req) {
  const db = await owner(req);
  return db instanceof Response ? db : response(await readTracking(db));
}

export async function POST(req) {
  const db = await owner(req);
  if (db instanceof Response) return db;
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === 'string' ? body.id.trim().toUpperCase() : null;
  if (
    typeof body?.enabled !== 'boolean' ||
    id === null ||
    ((id || body.enabled) && !validContainer(id))
  ) {
    return problem('Enter a valid GTM container ID, such as GTM-ABC1234.');
  }
  const save = db.prepare(
    'INSERT INTO store_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
  );
  await db.batch([
    save.bind('gtm_id', id),
    save.bind('gtm_enabled', body.enabled ? '1' : '0'),
  ]);
  return response({ id, enabled: body.enabled });
}
