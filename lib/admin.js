import { getCloudflareContext } from '@opennextjs/cloudflare';

export async function digest(value) {
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

function equal(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function problem(error, status = 400) {
  return Response.json(
    { error },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function authorize(req, roles = []) {
  const { env } = await getCloudflareContext({ async: true });
  const ownerEmail = env.OWNER_EMAIL?.trim().toLowerCase();
  const stagingPreview =
    env.SANJI_STAGING_PREVIEW === '1' &&
    new URL(req.url).hostname.endsWith('-sanji-libas.houseofmarketer.workers.dev') &&
    typeof env.ADMIN_LIMIT?.limit === 'function';
  const minimumKeyLength = stagingPreview ? 6 : 24;
  if (
    !env.DB ||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ownerEmail || '') ||
    typeof env.ADMIN_ACCESS_KEY !== 'string' ||
    env.ADMIN_ACCESS_KEY.trim().length < minimumKeyLength
  ) {
    return { error: problem('Admin setup incomplete', 503) };
  }
  const header = req.headers.get('authorization') || '';
  const token = adminToken(req);
  let email, hash, key;
  if (header) {
    try {
      if (!header.startsWith('Basic ') || header.length > 1024) throw Error();
      const decoded = atob(header.slice(6));
      const separator = decoded.indexOf(':');
      if (separator < 1) throw Error();
      email = decoded.slice(0, separator).toLowerCase();
      key = decoded.slice(separator + 1);
      hash = await digest(key);
    } catch {}
  } else if (token) {
    const origin = req.headers.get('origin');
    if (origin && origin !== new URL(req.url).origin)
      return { error: problem('Invalid request origin', 403) };
    const session = await env.DB.prepare(
      'SELECT email,credential_hash FROM admin_sessions WHERE token_hash=? AND expires>?',
    )
      .bind(await digest(token), Math.floor(Date.now() / 1000))
      .first();
    email = session?.email;
    hash = session?.credential_hash;
  } else {
    return { error: problem('Unauthorized', 401) };
  }
  let identity;
  if (hash && email === ownerEmail) {
    if (equal(hash, await digest(env.ADMIN_ACCESS_KEY)))
      identity = {
        email,
        name: env.OWNER_NAME || 'Company owner',
        role: 'owner',
      };
  } else if (hash && (!header || /^[a-f0-9]{64}$/.test(key))) {
    const staff = await env.DB.prepare(
      'SELECT * FROM staff WHERE email=? AND revoked_at IS NULL',
    )
      .bind(email)
      .first();
    if (staff && equal(hash, staff.key_hash))
      identity = { email, name: staff.name, role: staff.role };
  }
  if (!identity) {
    const ip = req.headers.get('CF-Connecting-IP');
    if (
      ip &&
      env.ADMIN_LIMIT &&
      !(await env.ADMIN_LIMIT.limit({ key: ip })).success
    ) {
      return { error: problem('Too many sign-in attempts', 429) };
    }
    return { error: problem('Unauthorized', 401) };
  }
  if (
    identity.role !== 'owner' &&
    roles.length &&
    !roles.includes(identity.role)
  ) {
    return { error: problem('Access denied', 403) };
  }
  return { db: env.DB, env, identity, credentialHash: hash };
}

export function adminToken(req) {
  const cookie = (req.headers.get('cookie') || '')
    .split(';')
    .map((value) => value.trim())
    .find((value) => value.startsWith('sl_admin='))
    ?.slice(9);
  return /^[a-f0-9]{64}$/.test(cookie || '') ? cookie : null;
}

export function activity(db, identity, action, resource) {
  return db
    .prepare('INSERT INTO activity_log(actor,action,resource) VALUES(?,?,?)')
    .bind(identity.email, action, resource);
}
