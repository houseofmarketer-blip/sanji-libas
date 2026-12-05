import { getCloudflareContext } from '@opennextjs/cloudflare';
import {
  activity,
  adminToken,
  authorize,
  digest,
  problem,
} from '../../../../lib/admin';
import { randomHex } from '../../../../lib/customer';

export const dynamic = 'force-dynamic';
const ttl = 8 * 60 * 60;
const noCache = { 'Cache-Control': 'private, no-store' };

function cookie(req, value, age) {
  const url = new URL(req.url);
  const secure =
    url.protocol === 'https:' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  return (
    'sl_admin=' +
    value +
    '; Path=/api/admin; Max-Age=' +
    age +
    '; HttpOnly; SameSite=Strict' +
    (secure ? '; Secure' : '')
  );
}

export async function GET(req) {
  const { error, identity } = await authorize(req);
  return error || Response.json(identity, { headers: noCache });
}

export async function POST(req) {
  try {
    const origin = req.headers.get('origin');
    if (origin && origin !== new URL(req.url).origin)
      return problem('Invalid request origin', 403);
    if (!req.headers.get('authorization')?.startsWith('Basic '))
      return problem('Enter your email and access key', 401);
    const { db, error, identity, credentialHash } = await authorize(req);
    if (error) return error;
    const token = randomHex(32);
    const previous = adminToken(req);
    const now = Math.floor(Date.now() / 1000);
    const statements = [
      db.prepare('DELETE FROM admin_sessions WHERE expires<=?').bind(now),
    ];
    if (previous)
      statements.push(
        db
          .prepare('DELETE FROM admin_sessions WHERE token_hash=?')
          .bind(await digest(previous)),
      );
    statements.push(
      db
        .prepare('INSERT INTO admin_sessions VALUES(?,?,?,?)')
        .bind(await digest(token), identity.email, credentialHash, now + ttl),
    );
    statements.push(activity(db, identity, 'signed in', 'admin'));
    await db.batch(statements);
    return Response.json(identity, {
      headers: { ...noCache, 'Set-Cookie': cookie(req, token, ttl) },
    });
  } catch {
    return problem('Admin session unavailable', 503);
  }
}

export async function DELETE(req) {
  try {
    const origin = req.headers.get('origin');
    if (origin && origin !== new URL(req.url).origin)
      return problem('Invalid request origin', 403);
    const token = adminToken(req);
    if (token) {
      const { env } = await getCloudflareContext({ async: true });
      await env.DB.prepare('DELETE FROM admin_sessions WHERE token_hash=?')
        .bind(await digest(token))
        .run();
    }
    return Response.json(
      { ok: true },
      { headers: { ...noCache, 'Set-Cookie': cookie(req, '', 0) } },
    );
  } catch {
    return problem('Could not end the admin session', 503);
  }
}
