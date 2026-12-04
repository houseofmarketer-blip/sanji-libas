import { getCloudflareContext } from '@opennextjs/cloudflare';
import { digest, problem } from '../../../lib/admin';
import {
  customerCookie,
  customerSession,
  passwordDigest,
  randomHex,
  sameHash,
  sessionSeconds,
  sessionToken,
} from '../../../lib/customer';

export const dynamic = 'force-dynamic';

const noCache = { 'Cache-Control': 'private, no-store' };

function cookie(req, value, age) {
  const url = new URL(req.url);
  const secure =
    url.protocol === 'https:' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  return (
    customerCookie +
    '=' +
    value +
    '; Path=/; Max-Age=' +
    age +
    '; HttpOnly; SameSite=Lax' +
    (secure ? '; Secure' : '')
  );
}

export async function GET(req) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const customer = await customerSession(env.DB, req);
    if (!customer)
      return Response.json({ account: null }, { headers: noCache });
    const { results } = await env.DB.prepare(
      `SELECT o.id,o.total,o.status,o.created_at
      FROM customer_orders co JOIN orders o ON o.id=co.order_id
      WHERE co.customer_id=? ORDER BY o.created_at DESC,o.id DESC LIMIT 100`,
    )
      .bind(customer.id)
      .all();
    return Response.json(
      {
        account: { name: customer.name, email: customer.email },
        orders: results,
      },
      { headers: noCache },
    );
  } catch {
    return problem('Account service unavailable', 503);
  }
}

export async function POST(req) {
  try {
    const origin = req.headers.get('origin');
    if (origin && origin !== new URL(req.url).origin)
      return problem('Invalid request origin', 403);
    if (!req.headers.get('content-type')?.startsWith('application/json'))
      return problem('Expected JSON', 415);
    const { env } = await getCloudflareContext({ async: true });
    const { action, email, password, name } = await req.json();
    const db = env.DB;
    const previous = sessionToken(req);
    if (action === 'logout') {
      if (previous)
        await db
          .prepare('DELETE FROM customer_sessions WHERE token_hash=?')
          .bind(await digest(previous))
          .run();
      return Response.json(
        { ok: true },
        { headers: { ...noCache, 'Set-Cookie': cookie(req, '', 0) } },
      );
    }
    const ip = req.headers.get('CF-Connecting-IP');
    if (
      ip &&
      env.ACCOUNT_LIMIT &&
      !(await env.ACCOUNT_LIMIT.limit({ key: ip })).success
    ) {
      return problem('Too many account attempts. Try again in a minute.', 429);
    }
    const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (
      !['login', 'register'].includes(action) ||
      address.length > 254 ||
      !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address) ||
      typeof password !== 'string' ||
      password.length < 12 ||
      password.length > 128
    ) {
      return problem(
        'Enter a valid email and a password of 12 to 128 characters',
      );
    }
    let id;
    let create;
    if (action === 'register') {
      const fullName = typeof name === 'string' ? name.trim() : '';
      if (!fullName || fullName.length > 120)
        return problem('Enter your full name');
      id = crypto.randomUUID();
      const salt = randomHex(16);
      const hash = await passwordDigest(password, salt);
      create = db
        .prepare(
          'INSERT INTO customer_accounts(id,email,name,salt,password_hash) VALUES(?,?,?,?,?)',
        )
        .bind(id, address, fullName, salt, hash);
    } else {
      const account = await db
        .prepare(
          'SELECT id,salt,password_hash FROM customer_accounts WHERE email=?',
        )
        .bind(address)
        .first();
      const hash = await passwordDigest(
        password,
        account?.salt || 'unknown-customer',
      );
      if (!account || !sameHash(hash, account.password_hash))
        return problem('Email or password is incorrect', 401);
      id = account.id;
    }
    const token = randomHex(32);
    const now = Math.floor(Date.now() / 1000);
    const statements = [
      db.prepare('DELETE FROM customer_sessions WHERE expires<=?').bind(now),
    ];
    if (previous)
      statements.push(
        db
          .prepare('DELETE FROM customer_sessions WHERE token_hash=?')
          .bind(await digest(previous)),
      );
    if (create) statements.push(create);
    statements.push(
      db
        .prepare('INSERT INTO customer_sessions VALUES(?,?,?)')
        .bind(await digest(token), id, now + sessionSeconds),
    );
    try {
      await db.batch(statements);
    } catch (error) {
      if (
        action === 'register' &&
        String(error).includes(
          'UNIQUE constraint failed: customer_accounts.email',
        )
      ) {
        return problem('Unable to create this account. Try signing in.', 409);
      }
      throw error;
    }
    return Response.json(
      { ok: true },
      {
        headers: {
          ...noCache,
          'Set-Cookie': cookie(req, token, sessionSeconds),
        },
      },
    );
  } catch (error) {
    if (error instanceof SyntaxError) return problem('Invalid account request');
    return problem('Account service unavailable', 503);
  }
}
