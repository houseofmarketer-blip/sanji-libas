import { digest } from './admin';

export const customerCookie = 'sl_customer';
export const sessionSeconds = 60 * 60 * 24 * 14;

export function sessionToken(req) {
  const cookie = (req.headers.get('cookie') || '')
    .split(';')
    .map((value) => value.trim())
    .find((value) => value.startsWith(customerCookie + '='))
    ?.slice(customerCookie.length + 1);
  return /^[a-f0-9]{64}$/.test(cookie || '') ? cookie : null;
}

export async function customerSession(db, req) {
  const token = sessionToken(req);
  if (!token) return null;
  return db
    .prepare(
      `SELECT c.id,c.name,c.email FROM customer_sessions s
    JOIN customer_accounts c ON c.id=s.customer_id WHERE s.token_hash=? AND s.expires>?`,
    )
    .bind(await digest(token), Math.floor(Date.now() / 1000))
    .first();
}

export function randomHex(size) {
  return Array.from(crypto.getRandomValues(new Uint8Array(size)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export async function passwordDigest(password, salt) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const hash = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-512',
      salt: encoder.encode(salt),
      iterations: 100000,
    },
    key,
    512,
  );
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export function sameHash(a, b) {
  let difference = a.length ^ b.length;
  for (let i = 0; i < a.length; i++)
    difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
